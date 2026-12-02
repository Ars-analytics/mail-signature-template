import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import {
  clearGmailTokenCache,
  getGmailAccessToken,
  isGmailAuthorizationRequired,
} from '@/lib/gmail-connect'
import { generateSignatureHTML } from '@/lib/email-html-generator'
import { parseSignatureData } from '@/lib/signature-validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface SendAsAlias {
  email: string
  isPrimary?: boolean
  verificationStatus?: string
}

interface GmailApiErrorPayload {
  error?: {
    errors?: Array<{ reason?: string }>
    status?: string
  }
}

async function gmailApiFailure(response: Response, action: 'load_addresses' | 'update_signature') {
  const payload = await response.json().catch(() => ({})) as GmailApiErrorPayload
  const providerError = payload.error
  const reason = providerError?.errors?.find(item => typeof item.reason === 'string')?.reason ?? providerError?.status

  console.error('[gmail] Gmail API request failed', { status: response.status, reason })

  let code = 'gmail_api_error'
  let message: string
  if (reason === 'accessNotConfigured' || reason === 'serviceDisabled') {
    code = 'gmail_api_disabled'
    message = 'Gmail API is not enabled for the Google Cloud project used by this connector. Enable Gmail API in Google Cloud Console, then retry.'
  } else if (reason === 'insufficientPermissions' || reason === 'insufficient_scope') {
    code = 'gmail_scope_missing'
    message = 'The Google authorization is missing Gmail signature-settings access. Reconnect Gmail and approve the requested permission.'
  } else if (response.status === 429 || reason === 'userRateLimitExceeded' || reason === 'rateLimitExceeded') {
    code = 'gmail_rate_limited'
    message = 'Google temporarily limited Gmail API requests. Wait briefly, then retry.'
  } else {
    const requestName = action === 'load_addresses' ? 'address request' : 'signature update'
    message = `Google’s Gmail API rejected the ${requestName} (HTTP ${response.status}${reason ? `; ${reason}` : ''}). Check Gmail API enablement and your Google Workspace account restrictions.`
  }

  return NextResponse.json(
    { code, error: message },
    { status: 502, headers: { 'Cache-Control': 'no-store' } },
  )
}

async function listAliases(token: string) {
  const url = new URL('https://gmail.googleapis.com/gmail/v1/users/me/settings/sendAs')
  url.searchParams.set('fields', 'sendAs(email,isPrimary,verificationStatus)')

  return fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
}

function authorizationRequired() {
  return NextResponse.json(
    { code: 'gmail_authorization_required', error: 'Connect Gmail to continue.' },
    { status: 428 },
  )
}

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json({ code: 'unauthorized', error: 'Sign in to continue.' }, { status: 401 })
  }

  let token: string
  try {
    token = await getGmailAccessToken(session.user.id)
  } catch (error) {
    if (isGmailAuthorizationRequired(error)) return authorizationRequired()
    console.error('[gmail] Connect token retrieval failed', { name: error instanceof Error ? error.name : 'unknown' })
    return NextResponse.json(
      { code: 'gmail_token_unavailable', error: 'The Gmail connection is unavailable to the server. Reconnect Gmail and try again.' },
      { status: 502 },
    )
  }

  try {
    const response = await listAliases(token)
    if (response.status === 401) {
      clearGmailTokenCache(session.user.id)
      return authorizationRequired()
    }
    if (!response.ok) return gmailApiFailure(response, 'load_addresses')

    const payload = await response.json() as { sendAs?: SendAsAlias[] }
    const addresses = (payload.sendAs ?? [])
      .filter(alias => alias.isPrimary === true && typeof alias.email === 'string')
      .map(alias => ({ email: alias.email, isPrimary: Boolean(alias.isPrimary) }))

    return NextResponse.json({ addresses }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('[gmail] Gmail address request failed', { name: error instanceof Error ? error.name : 'unknown' })
    return NextResponse.json(
      { code: 'gmail_network_error', error: 'Could not reach Gmail. Check your connection and retry.' },
      { status: 502 },
    )
  }
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json({ code: 'unauthorized', error: 'Sign in to continue.' }, { status: 401 })
  }

  let body: unknown
  try {
    const rawBody = await request.text()
    if (rawBody.length > 100_000) {
      return NextResponse.json({ error: 'The signature request is too large.' }, { status: 413 })
    }
    body = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  const input = body as Record<string, unknown>
  const signatureData = parseSignatureData(input.signatureData)
  const sendAsEmail = typeof input.sendAsEmail === 'string' ? input.sendAsEmail.trim() : ''
  if (!signatureData || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sendAsEmail)) {
    return NextResponse.json({ error: 'Choose a valid Gmail address and signature.' }, { status: 400 })
  }

  const signature = generateSignatureHTML(signatureData, signatureData.template)
  if (signature.length > 10_000) {
    return NextResponse.json(
      { error: 'This signature is too large for Gmail. Reduce the amount of text or the number of links.' },
      { status: 413 },
    )
  }

  let token: string
  try {
    token = await getGmailAccessToken(session.user.id)
  } catch (error) {
    if (isGmailAuthorizationRequired(error)) return authorizationRequired()
    console.error('[gmail] Connect token retrieval failed', { name: error instanceof Error ? error.name : 'unknown' })
    return NextResponse.json(
      { code: 'gmail_token_unavailable', error: 'The Gmail connection is unavailable to the server. Reconnect Gmail and try again.' },
      { status: 502 },
    )
  }

  try {
    const aliasesResponse = await listAliases(token)
    if (aliasesResponse.status === 401) {
      clearGmailTokenCache(session.user.id)
      return authorizationRequired()
    }
    if (!aliasesResponse.ok) return gmailApiFailure(aliasesResponse, 'update_signature')

    const aliases = (await aliasesResponse.json() as { sendAs?: SendAsAlias[] }).sendAs ?? []
    const allowedAlias = aliases.find(alias =>
      typeof alias.email === 'string' &&
      alias.email.toLowerCase() === sendAsEmail.toLowerCase() &&
      alias.isPrimary === true,
    )
    if (!allowedAlias) {
      return NextResponse.json({ error: 'Only the primary Gmail address can be updated with this user authorization.' }, { status: 403 })
    }

    const updateUrl = new URL(
      `https://gmail.googleapis.com/gmail/v1/users/me/settings/sendAs/${encodeURIComponent(allowedAlias.email)}`,
    )
    const response = await fetch(updateUrl, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ signature }),
      cache: 'no-store',
    })

    if (response.status === 401) {
      clearGmailTokenCache(session.user.id)
      return authorizationRequired()
    }
    if (!response.ok) return gmailApiFailure(response, 'update_signature')

    return NextResponse.json({ updated: true, email: allowedAlias.email }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return NextResponse.json({ error: 'Gmail could not be updated. Try again.' }, { status: 502 })
  }
}
