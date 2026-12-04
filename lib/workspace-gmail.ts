import 'server-only'

import { google } from 'googleapis'

export const GMAIL_SETTINGS_SCOPE = 'https://www.googleapis.com/auth/gmail.settings.basic'

export class WorkspaceGmailError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
  ) {
    super(message)
    this.name = 'WorkspaceGmailError'
  }
}

interface AuthenticatedUser {
  email?: string | null
  emailVerified?: boolean
}

interface WorkspaceConfig {
  domain: string
  serviceAccountEmail: string
  privateKey: string
  serviceAccountClientId: string
}

function readWorkspaceConfig(): WorkspaceConfig {
  const domain = process.env.GOOGLE_WORKSPACE_DOMAIN?.trim().toLowerCase().replace(/^@/, '')
  const serviceAccountEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim()
  const privateKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.trim()
  const serviceAccountClientId = process.env.GOOGLE_SERVICE_ACCOUNT_CLIENT_ID?.trim()

  const missing = [
    ['GOOGLE_WORKSPACE_DOMAIN', domain],
    ['GOOGLE_SERVICE_ACCOUNT_EMAIL', serviceAccountEmail],
    ['GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY', privateKey],
    ['GOOGLE_SERVICE_ACCOUNT_CLIENT_ID', serviceAccountClientId],
  ].filter((entry): entry is [string, string | undefined] => !entry[1]).map(([name]) => name)

  if (missing.length) {
    throw new WorkspaceGmailError(
      'dwd_env_missing',
      `Domain-wide delegation is not configured. Set these Vercel environment variables and redeploy: ${missing.join(', ')}.`,
      503,
    )
  }

  if (!serviceAccountEmail || !/^[^\s@]+@[^\s@]+\.iam\.gserviceaccount\.com$/i.test(serviceAccountEmail) || !privateKey?.includes('PRIVATE KEY')) {
    throw new WorkspaceGmailError(
      'dwd_credentials_invalid',
      'The service-account email or private-key format is invalid. Use the service account email and private key from its Google Cloud JSON key.',
      503,
    )
  }

  if (!/^\d+$/.test(serviceAccountClientId ?? '')) {
    throw new WorkspaceGmailError(
      'dwd_client_id_invalid',
      'GOOGLE_SERVICE_ACCOUNT_CLIENT_ID must be the numeric OAuth client ID shown for this service account in Google Cloud. Authorize that same ID in Google Admin Console.',
      503,
    )
  }

  if (!domain || domain.includes('@') || domain.includes('/') || domain.includes(' ')) {
    throw new WorkspaceGmailError(
      'workspace_domain_invalid',
      'GOOGLE_WORKSPACE_DOMAIN must contain only your Workspace domain, for example example.com.',
      503,
    )
  }

  return {
    domain,
    serviceAccountEmail,
    privateKey: privateKey.replace(/\\n/g, '\n'),
    serviceAccountClientId: serviceAccountClientId!,
  }
}

function getVerifiedEmployeeEmail(user: AuthenticatedUser, domain: string) {
  const email = user.email?.trim().toLowerCase()
  if (!email || user.emailVerified !== true) {
    throw new WorkspaceGmailError(
      'workspace_email_unverified',
      'Your app sign-in email is not verified. Signature updates are disabled until you sign in with a verified Workspace identity.',
      403,
    )
  }

  const atIndex = email.lastIndexOf('@')
  if (atIndex < 1 || email.slice(atIndex + 1) !== domain) {
    throw new WorkspaceGmailError(
      'workspace_domain_not_allowed',
      `This account is not in the configured Google Workspace domain (${domain}). Sign in with your own verified Workspace account.`,
      403,
    )
  }

  return email
}

export function createWorkspaceGmailClient(user: AuthenticatedUser) {
  const config = readWorkspaceConfig()
  const employeeEmail = getVerifiedEmployeeEmail(user, config.domain)
  const auth = new google.auth.JWT({
    email: config.serviceAccountEmail,
    key: config.privateKey,
    scopes: [GMAIL_SETTINGS_SCOPE],
    subject: employeeEmail,
  })

  return {
    employeeEmail,
    gmail: google.gmail({ version: 'v1', auth }),
  }
}

export async function getPrimarySendAsEmail(gmail: ReturnType<typeof google.gmail>) {
  const response = await gmail.users.settings.sendAs.list({ userId: 'me' })
  const primary = response.data.sendAs?.find(alias => alias.isPrimary && alias.sendAsEmail)
  if (!primary?.sendAsEmail) {
    throw new WorkspaceGmailError(
      'gmail_primary_address_missing',
      'Google did not return a primary Gmail send-as address for your Workspace account. Confirm that Gmail is enabled for this user.',
      404,
    )
  }
  return primary.sendAsEmail
}

export function toWorkspaceGmailError(error: unknown): WorkspaceGmailError {
  if (error instanceof WorkspaceGmailError) return error

  const providerError = error as {
    code?: string | number
    response?: {
      status?: number
      data?: {
        error?: string | { message?: string; errors?: Array<{ reason?: string }> }
        error_description?: string
        errors?: Array<{ reason?: string }>
      }
    }
  }
  const status = providerError.response?.status ?? 0
  const payload = providerError.response?.data
  const googleError = payload?.error
  const reason = typeof googleError === 'object'
    ? googleError.errors?.[0]?.reason
    : payload?.errors?.[0]?.reason
  const description = typeof googleError === 'object'
    ? googleError.message
    : payload?.error_description ?? googleError
  const details = [providerError.code, reason, description].filter(Boolean).join(' ')

  if (/accessNotConfigured|serviceDisabled|Gmail API has not been used|API has not been used/i.test(details)) {
    return new WorkspaceGmailError(
      'gmail_api_not_enabled',
      'The Gmail API is not enabled in the Google Cloud project for this service account. Enable Gmail API and retry.',
      502,
    )
  }

  if (/unauthorized_client|invalid_grant|invalid_scope|insufficient.*permission|insufficient.?scope|not authorized to access this resource|domain.?wide|client.?id/i.test(details)) {
    return new WorkspaceGmailError(
      'dwd_configuration_error',
      'Google rejected domain-wide delegation. Confirm Domain-wide Delegation is enabled on this service account and that the exact numeric service-account client ID is authorized in Google Admin Console for the single required Gmail scope.',
      502,
    )
  }

  if (status === 403 || status === 401) {
    return new WorkspaceGmailError(
      'gmail_api_access_denied',
      'Google denied Gmail API access for this Workspace user. Confirm the user has an active Gmail mailbox and that the Workspace administrator authorized the service account for the required scope.',
      403,
    )
  }

  if (status === 429) {
    return new WorkspaceGmailError(
      'gmail_rate_limited',
      'Google temporarily limited Gmail API requests. Wait briefly, then retry.',
      429,
    )
  }

  return new WorkspaceGmailError(
    'gmail_api_error',
    'The Gmail API request failed. Check the Workspace user mailbox and the Google Cloud/Admin Console DWD configuration.',
    502,
  )
}
