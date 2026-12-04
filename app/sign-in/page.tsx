import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { AuthForm } from '@/components/auth-form'
import { auth } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export default async function SignInPage() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (session?.user) redirect('/')

  const googleSignInConfigured = Boolean(
    process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() && process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim(),
  )

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-10">
      <AuthForm googleSignInConfigured={googleSignInConfigured} />
    </main>
  )
}
