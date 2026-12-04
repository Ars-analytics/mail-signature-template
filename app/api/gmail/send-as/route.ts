import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import {
  createWorkspaceGmailClient,
  getPrimarySendAsEmail,
  getVerifiedWorkspaceIdentity,
  toWorkspaceGmailError,
  WorkspaceGmailError,
} from '@/lib/workspace-gmail'
import { generateSignatureHTML } from '@/lib/email-html-generator'
import { parseSignatureData } from '@/lib/signature-validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function errorResponse(error: unknown) {
  const workspaceError = toWorkspaceGmailError(error)
  if (!(error instanceof WorkspaceGmailError)) {
    console.error('[gmail] Workspace DWD request failed', {
      name: error instanceof Error ? error.name : 'unknown',
      code: workspaceError.code,
    })
  }
  return NextResponse.json(
    { code: workspaceError.code, error: workspaceError.message },
    { status: workspaceError.status, headers: { 'Cache-Control': 'no-store' } },
  )
}

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json(
      { code: 'unauthorized', error: 'Sign in to continue.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } },
    )
  }

  try {
    const identity = await getVerifiedWorkspaceIdentity(session.user.id, session.user.email)
    const { gmail } = createWorkspaceGmailClient(identity)
    const primaryEmail = await getPrimarySendAsEmail(gmail)
    return NextResponse.json({ primaryEmail }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json(
      { code: 'unauthorized', error: 'Sign in to continue.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } },
    )
  }

  let body: unknown
  try {
    const rawBody = await request.text()
    if (rawBody.length > 100_000) {
      return NextResponse.json({ code: 'request_too_large', error: 'The signature request is too large.' }, { status: 413 })
    }
    body = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ code: 'invalid_request', error: 'Invalid request body.' }, { status: 400 })
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ code: 'invalid_request', error: 'Invalid request body.' }, { status: 400 })
  }

  const input = body as Record<string, unknown>
  if (Object.hasOwn(input, 'sendAsEmail') || Object.hasOwn(input, 'email') || Object.hasOwn(input, 'userId')) {
    return NextResponse.json(
      { code: 'target_mailbox_not_accepted', error: 'A target mailbox cannot be supplied. The update always uses your own signed-in Workspace account.' },
      { status: 400 },
    )
  }

  const signatureData = parseSignatureData(input.signatureData)
  if (!signatureData) {
    return NextResponse.json({ code: 'invalid_signature', error: 'Choose a valid signature.' }, { status: 400 })
  }

  const signature = generateSignatureHTML(signatureData, signatureData.template)
  if (signature.length > 10_000) {
    return NextResponse.json(
      { code: 'signature_too_large', error: 'This signature is too large for Gmail. Reduce the amount of text or the number of links.' },
      { status: 413 },
    )
  }

  try {
    const identity = await getVerifiedWorkspaceIdentity(session.user.id, session.user.email)
    const { gmail } = createWorkspaceGmailClient(identity)
    const primaryEmail = await getPrimarySendAsEmail(gmail)
    await gmail.users.settings.sendAs.update({
      userId: 'me',
      sendAsEmail: primaryEmail,
      requestBody: { signature },
    })

    return NextResponse.json(
      { updated: true, email: primaryEmail },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    return errorResponse(error)
  }
}
