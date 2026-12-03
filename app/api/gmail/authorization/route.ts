import { startAuthorization } from '@vercel/connect'
import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { GMAIL_CONNECTOR_UID, gmailTokenParams } from '@/lib/gmail-connect'

export const runtime = 'nodejs'

async function getOrigin() {
  if (process.env.NODE_ENV !== 'production' && process.env.V0_RUNTIME_URL) {
    return process.env.V0_RUNTIME_URL.replace(/\/$/, '')
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  }
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`

  const requestHeaders = await headers()
  const host = requestHeaders.get('x-forwarded-host') ?? requestHeaders.get('host')
  if (!host) throw new Error('Request host is unavailable.')
  const protocol = requestHeaders.get('x-forwarded-proto') ?? 'https'
  return `${protocol}://${host}`
}

export async function POST() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json({ code: 'unauthorized' }, { status: 401 })
  }

  try {
    const callback = new URL('/', await getOrigin())
    callback.searchParams.set('gmail', 'connected')
    const authorization = await startAuthorization(
      GMAIL_CONNECTOR_UID,
      gmailTokenParams(session.user.id),
      { callbackUrl: callback.toString(), prompt: 'select_account' },
    )

    return NextResponse.json({ url: authorization.url })
  } catch {
    return NextResponse.json(
      { code: 'gmail_authorization_unavailable', error: 'Gmail authorization could not be started.' },
      { status: 502 },
    )
  }
}
