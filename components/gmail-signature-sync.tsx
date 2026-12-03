'use client'

import { useState } from 'react'
import useSWR from 'swr'
import Link from 'next/link'
import { Check, ExternalLink, LoaderCircle, Mail, RefreshCw } from 'lucide-react'
import { authClient } from '@/lib/auth-client'
import type { SignatureData } from '@/lib/signature-data'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'

interface SendAsAddress {
  email: string
  isPrimary: boolean
}

interface SendAsResponse {
  addresses: SendAsAddress[]
}

interface ApiError extends Error {
  status: number
  code?: string
}

async function fetcher(url: string): Promise<SendAsResponse> {
  const response = await fetch(url, { cache: 'no-store' })
  const body = await response.json().catch(() => ({})) as { addresses?: SendAsAddress[]; error?: string; code?: string }
  if (!response.ok) {
    const error = new Error(body.error || 'Request failed.') as ApiError
    error.status = response.status
    error.code = body.code
    throw error
  }
  return body as SendAsResponse
}

export function GmailSignatureSync({ signatureData }: { signatureData: SignatureData }) {
  const { data: session, isPending: sessionPending } = authClient.useSession()
  const [selectedAddress, setSelectedAddress] = useState('')
  const [isConnecting, setIsConnecting] = useState(false)
  const [isUpdating, setIsUpdating] = useState(false)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const { data, error, isLoading, mutate } = useSWR<SendAsResponse, ApiError>(
    session?.user ? '/api/gmail/send-as' : null,
    fetcher,
    { revalidateOnFocus: true, shouldRetryOnError: false },
  )

  const address = data?.addresses.find(item => item.email === selectedAddress)?.email ?? data?.addresses[0]?.email ?? ''
  const needsConnection = error?.status === 428 || error?.code === 'gmail_authorization_required'

  async function connectGmail() {
    setIsConnecting(true)
    setActionError('')
    setNotice('')
    try {
      const response = await fetch('/api/gmail/authorization', { method: 'POST' })
      const body = await response.json().catch(() => ({})) as { url?: string; error?: string }
      if (!response.ok || !body.url) throw new Error(body.error || 'Gmail authorization could not be started.')

      if (window.self !== window.top) {
        window.open(body.url, '_blank', 'noopener,noreferrer')
        setIsConnecting(false)
      } else {
        window.location.href = body.url
      }
    } catch {
      setActionError('Gmail authorization could not be started. Please try again.')
      setIsConnecting(false)
    }
  }

  async function updateGmailSignature() {
    if (!address) return
    setIsUpdating(true)
    setActionError('')
    setNotice('')
    try {
      const response = await fetch('/api/gmail/send-as', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sendAsEmail: address, signatureData }),
      })
      const body = await response.json().catch(() => ({})) as { email?: string; error?: string; code?: string }
      if (!response.ok) {
        if (body.code === 'gmail_authorization_required') void mutate().catch(() => undefined)
        throw new Error(body.error || 'Gmail could not be updated.')
      }
      setNotice(`Gmail signature updated for ${body.email ?? address}.`)
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Gmail could not be updated. Try again.')
    } finally {
      setIsUpdating(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Mail aria-hidden="true" />Update Gmail signature</CardTitle>
        <CardDescription>Connect your Gmail account and apply the current signature to its primary address. Secondary aliases require administrator-managed domain-wide delegation.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {sessionPending ? (
          <p className="text-sm text-muted-foreground" role="status">Checking sign-in status…</p>
        ) : !session?.user ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/30 p-4">
            <p className="text-sm text-muted-foreground">Sign in before connecting a personal Gmail account.</p>
            <Link href="/sign-in" className={buttonVariants({ variant: 'outline' })}>Sign in</Link>
          </div>
        ) : needsConnection ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/30 p-4">
            <p className="text-sm text-muted-foreground">Authorize access to your Gmail signature settings.</p>
            <Button onClick={connectGmail} disabled={isConnecting}>
              {isConnecting ? <LoaderCircle className="animate-spin" data-icon="inline-start" /> : <ExternalLink data-icon="inline-start" />}
              Connect Gmail
            </Button>
          </div>
        ) : error ? (
          <div className="flex flex-col gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
            <p className="text-sm text-destructive" role="alert">{error.message || 'Gmail addresses could not be loaded. Please try again.'}</p>
            {error.code === 'gmail_scope_missing' || error.code === 'gmail_token_unavailable' ? (
              <Button variant="outline" className="w-fit" onClick={connectGmail} disabled={isConnecting}>
                {isConnecting ? <LoaderCircle className="animate-spin" data-icon="inline-start" /> : <ExternalLink data-icon="inline-start" />}
                Reconnect Gmail
              </Button>
            ) : (
              <Button variant="outline" className="w-fit" onClick={() => void mutate()} disabled={isLoading}>
                <RefreshCw data-icon="inline-start" />Retry loading addresses
              </Button>
            )}
          </div>
        ) : isLoading || !data ? (
          <p className="text-sm text-muted-foreground" role="status">Loading Gmail send-as addresses…</p>
        ) : data.addresses.length === 0 ? (
          <div className="flex flex-col gap-3 rounded-xl border bg-muted/30 p-4">
            <p className="text-sm text-muted-foreground">No verified Gmail send-as addresses were found.</p>
            <Button variant="outline" className="w-fit" onClick={() => void mutate()}>
              <RefreshCw data-icon="inline-start" />Refresh addresses
            </Button>
          </div>
        ) : (
          <>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="gmail-send-as">Primary Gmail address</FieldLabel>
                <select
                  id="gmail-send-as"
                  className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                  value={address}
                  onChange={event => setSelectedAddress(event.target.value)}
                >
                  {data.addresses.map(item => (
                    <option key={item.email} value={item.email}>
                      {item.email}{item.isPrimary ? ' (primary)' : ''}
                    </option>
                  ))}
                </select>
              </Field>
            </FieldGroup>
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={updateGmailSignature} disabled={isUpdating || !address}>
                {isUpdating ? <LoaderCircle className="animate-spin" data-icon="inline-start" /> : <Check data-icon="inline-start" />}
                {isUpdating ? 'Updating…' : 'Update Gmail signature'}
              </Button>
              <Button variant="outline" onClick={connectGmail} disabled={isConnecting}>
                {isConnecting ? <LoaderCircle className="animate-spin" data-icon="inline-start" /> : <ExternalLink data-icon="inline-start" />}
                Switch Google account
              </Button>
              <Button variant="outline" onClick={() => void mutate()} disabled={isLoading}>
                <RefreshCw data-icon="inline-start" />Refresh addresses
              </Button>
            </div>
          </>
        )}

        {notice && <p className="text-sm text-emerald-700 dark:text-emerald-400" role="status">{notice}</p>}
        {actionError && <p className="text-sm text-destructive" role="alert">{actionError}</p>}
        <p className="text-xs text-muted-foreground">Gmail is updated only when you select an address and press the update button.</p>
        <details className="rounded-lg border bg-muted/20 p-4 text-sm">
          <summary className="cursor-pointer font-medium text-foreground">Setup guide: use another Gmail account</summary>
          <div className="mt-4 flex flex-col gap-4 text-muted-foreground">
            <section aria-labelledby="gmail-account-steps">
              <h3 id="gmail-account-steps" className="font-medium text-foreground">For each person or Gmail address</h3>
              <ol className="mt-2 list-decimal space-y-2 pl-5">
                <li>Open this app on the computer or browser you want to use and sign in with your app account. Create an app account first if you do not have one.</li>
                <li>In this panel, choose <strong className="text-foreground">Connect Gmail</strong>. Google will show an account chooser; select the Gmail account whose signature you want to change.</li>
                <li>Review the Google permission request and allow access to Gmail signature settings. This app does not ask you to share your Google password.</li>
                <li>Choose the correct primary Gmail address from the list, then select <strong className="text-foreground">Update Gmail signature</strong>.</li>
                <li>To use a different Gmail account later, choose <strong className="text-foreground">Switch Google account</strong> and authorize the other account. Each person should use their own app sign-in; their Gmail connection is kept separate.</li>
                <li>If you switch computers, open the app there and sign in again. Connect Gmail on that browser if prompted.</li>
              </ol>
            </section>
            <section aria-labelledby="gmail-app-owner-steps">
              <h3 id="gmail-app-owner-steps" className="font-medium text-foreground">If you deploy a separate copy of this app</h3>
              <ol className="mt-2 list-decimal space-y-2 pl-5">
                <li>Deploy the app to your Vercel project and make sure its database and authentication environment are configured.</li>
                <li>Set up or attach the Google Gmail connector for that Vercel project using Vercel Connect, then authorize each user through the app&apos;s <strong className="text-foreground">Connect Gmail</strong> button.</li>
                <li>If your organization requires its own Google OAuth client ID and secret, configure those in the connector/provider setup—not in this screen, source code, or a field shared with end users. Keep the client secret private and never send it to users.</li>
              </ol>
            </section>
            <p className="text-xs">Only a primary Gmail send-as address is supported here. Secondary aliases may require administrator-managed Google Workspace domain-wide delegation.</p>
          </div>
        </details>
      </CardContent>
    </Card>
  )
}
