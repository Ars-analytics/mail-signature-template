import 'server-only'

import {
  deleteTokenCacheEntry,
  getToken,
  NoValidTokenError,
  UserAuthorizationRequiredError,
  type ConnectTokenParams,
} from '@vercel/connect'

export const GMAIL_CONNECTOR_UID = 'google/signature-gmail-oauth'
export const GMAIL_SETTINGS_SCOPE = 'https://www.googleapis.com/auth/gmail.settings.basic'

export function gmailTokenParams(userId: string): ConnectTokenParams {
  return {
    subject: { type: 'user', id: userId },
    scopes: [GMAIL_SETTINGS_SCOPE],
  }
}

export function getGmailAccessToken(userId: string) {
  return getToken(GMAIL_CONNECTOR_UID, gmailTokenParams(userId))
}

export function clearGmailTokenCache(userId: string) {
  deleteTokenCacheEntry(GMAIL_CONNECTOR_UID, gmailTokenParams(userId))
}

export function isGmailAuthorizationRequired(error: unknown) {
  return error instanceof UserAuthorizationRequiredError || error instanceof NoValidTokenError
}
