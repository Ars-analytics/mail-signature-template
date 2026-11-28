'use client'

import { authClient } from '@/lib/auth-client'
import { Button, buttonVariants } from '@/components/ui/button'
import Link from 'next/link'
import { LogOut } from 'lucide-react'

export function AccountMenu() {
  const { data: session, isPending } = authClient.useSession()

  if (isPending) {
    return <span className="sr-only" role="status">Checking account</span>
  }

  if (!session?.user) {
    return (
      <Link className={buttonVariants({ variant: 'outline', size: 'sm' })} href="/sign-in">
        Sign in
      </Link>
    )
  }

  return (
    <div className="flex items-center gap-2">
      <span className="hidden max-w-48 truncate text-xs text-muted-foreground sm:inline" title={session.user.email}>
        {session.user.email}
      </span>
      <Button
        variant="outline"
        size="sm"
        onClick={() => void authClient.signOut()}
        aria-label="Sign out"
      >
        <LogOut data-icon="inline-start" />Sign out
      </Button>
    </div>
  )
}
