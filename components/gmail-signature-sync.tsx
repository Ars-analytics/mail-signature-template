'use client'

import { useState } from 'react'
import useSWR from 'swr'
import Link from 'next/link'
import { Check, LoaderCircle, Mail, RefreshCw } from 'lucide-react'
import { authClient } from '@/lib/auth-client'
import type { SignatureData } from '@/lib/signature-data'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldGroup } from '@/components/ui/field'

interface SendAsResponse {
  primaryEmail: string
}

interface ApiError extends Error {
  status: number
  code?: string
}

async function fetcher(url: string): Promise<SendAsResponse> {
  const response = await fetch(url, { cache: 'no-store' })
  const body = await response.json().catch(() => ({})) as { primaryEmail?: string; error?: string; code?: string }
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
  const [isUpdating, setIsUpdating] = useState(false)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const { data, error, isLoading, mutate } = useSWR<SendAsResponse, ApiError>(
    session?.user ? '/api/gmail/send-as' : null,
    fetcher,
    { revalidateOnFocus: true, shouldRetryOnError: false },
  )

  const address = data?.primaryEmail ?? ''

  async function updateGmailSignature() {
    if (!address) return
    setIsUpdating(true)
    setActionError('')
    setNotice('')
    try {
      const response = await fetch('/api/gmail/send-as', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ signatureData }),
      })
      const body = await response.json().catch(() => ({})) as { email?: string; error?: string }
      if (!response.ok) throw new Error(body.error || 'Gmail could not be updated.')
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
        <CardDescription>Update the primary Gmail signature for your verified Workspace account. The server identifies your mailbox from your sign-in and never accepts another target address.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {sessionPending ? (
          <p className="text-sm text-muted-foreground" role="status">Checking sign-in status…</p>
        ) : !session?.user ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/30 p-4">
            <p className="text-sm text-muted-foreground">Sign in with your verified Workspace account to update its signature.</p>
            <Link href="/sign-in" className={buttonVariants({ variant: 'outline' })}>Sign in</Link>
          </div>
        ) : error ? (
          <div className="flex flex-col gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
            <p className="text-sm text-destructive" role="alert">{error.message || 'Workspace Gmail could not be loaded. Please try again.'}</p>
            {error.code === 'workspace_email_unverified' && (
              <Link href="/sign-in" className={buttonVariants({ variant: 'outline', className: 'w-fit' })}>Sign in with a verified Workspace account</Link>
            )}
            <Button variant="outline" className="w-fit" onClick={() => void mutate()} disabled={isLoading}>
              <RefreshCw data-icon="inline-start" />Retry
            </Button>
          </div>
        ) : isLoading || !data ? (
          <p className="text-sm text-muted-foreground" role="status">Checking your Workspace Gmail account…</p>
        ) : (
          <>
            <FieldGroup>
              <Field>
                <p id="workspace-primary-email-label" className="text-sm font-medium leading-none">Primary Workspace Gmail address</p>
                <p className="min-h-9 rounded-md border bg-muted/30 px-3 py-2 text-sm text-foreground" aria-labelledby="workspace-primary-email-label" aria-live="polite">
                  {address}
                </p>
              </Field>
            </FieldGroup>
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={updateGmailSignature} disabled={isUpdating || !address}>
                {isUpdating ? <LoaderCircle className="animate-spin" data-icon="inline-start" /> : <Check data-icon="inline-start" />}
                {isUpdating ? 'Updating…' : 'Update Gmail signature'}
              </Button>
              <Button variant="outline" onClick={() => void mutate()} disabled={isLoading}>
                <RefreshCw data-icon="inline-start" />Refresh address
              </Button>
            </div>
          </>
        )}

        {notice && <p className="text-sm text-emerald-700 dark:text-emerald-400" role="status">{notice}</p>}
        {actionError && <p className="text-sm text-destructive" role="alert">{actionError}</p>}
        <p className="text-xs text-muted-foreground">The update always targets the primary Gmail address returned for your verified, signed-in Workspace account.</p>
        <details className="rounded-lg border bg-muted/20 p-4 text-sm">
          <summary className="cursor-pointer font-medium text-foreground">Setup guide: Workspace domain-wide delegation</summary>
          <div className="mt-4 flex flex-col gap-4 text-muted-foreground">
            <section aria-labelledby="workspace-employee-steps">
              <h3 id="workspace-employee-steps" className="font-medium text-foreground">For each employee</h3>
              <ol className="mt-2 list-decimal space-y-2 pl-5">
                <li>Sign in to this app with a verified account whose email exactly matches your configured Workspace domain.</li>
                <li>The app reads the signed-in account&apos;s primary Gmail send-as address from Gmail. You cannot select or submit another employee&apos;s mailbox.</li>
                <li>Review the signature in the editor, then choose <strong className="text-foreground">Update Gmail signature</strong>.</li>
              </ol>
            </section>
            <section aria-labelledby="workspace-admin-steps">
              <h3 id="workspace-admin-steps" className="font-medium text-foreground">Workspace administrator setup</h3>
              <ol className="mt-2 list-decimal space-y-2 pl-5">
                <li>In Google Cloud, enable the Gmail API and create a service account. Enable Google Workspace Domain-wide Delegation for that service account.</li>
                <li>In Google Admin Console, authorize the service account&apos;s numeric client ID for exactly <code className="break-all text-foreground">https://www.googleapis.com/auth/gmail.settings.basic</code>.</li>
                <li>Set <code className="text-foreground">GOOGLE_WORKSPACE_DOMAIN</code>, <code className="text-foreground">GOOGLE_SERVICE_ACCOUNT_EMAIL</code>, <code className="text-foreground">GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY</code>, and <code className="text-foreground">GOOGLE_SERVICE_ACCOUNT_CLIENT_ID</code> in the Vercel environment used by this deployment. Never put the private key in browser code or share it in chat.</li>
                <li>After the Google Admin authorization and Vercel variables are in place, redeploy that environment. Domain-wide delegation will not work until those external settings are complete.</li>
              </ol>
            </section>
            <p className="text-xs">This app uses its existing server-authenticated sign-in only to identify the employee. The per-user Gmail OAuth connector is not used for signature access and is not required for sign-in.</p>
          </div>
        </details>
      </CardContent>
    </Card>
  )
}
