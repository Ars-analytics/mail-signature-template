'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, LoaderCircle, Mail } from 'lucide-react'
import Link from 'next/link'
import { authClient } from '@/lib/auth-client'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldGroup, FieldLabel, FieldDescription } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

export function AuthForm() {
  const router = useRouter()
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)

    try {
      const result = mode === 'sign-up'
        ? await authClient.signUp.email({ name: name.trim(), email: email.trim(), password })
        : await authClient.signIn.email({ email: email.trim(), password })

      if (result.error) {
        setError('We could not complete sign-in. Check your details and try again.')
        return
      }

      router.replace('/')
      router.refresh()
    } catch {
      setError('We could not complete sign-in. Check your details and try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Card className="w-full max-w-md shadow-lg shadow-black/5">
      <CardHeader>
        <Link href="/" className={buttonVariants({ variant: 'ghost', size: 'sm', className: 'mb-2 w-fit px-0' })}>
          <ArrowLeft data-icon="inline-start" />Back to signature studio
        </Link>
        <div className="mb-3 flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Mail aria-hidden="true" />
        </div>
        <CardTitle>{mode === 'sign-in' ? 'Sign in to your account' : 'Create your account'}</CardTitle>
        <CardDescription>
          Sign in to securely connect and update your own Gmail signature.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
          <FieldGroup>
            {mode === 'sign-up' && (
              <Field>
                <FieldLabel htmlFor="auth-name">Name</FieldLabel>
                <Input
                  id="auth-name"
                  autoComplete="name"
                  value={name}
                  onChange={event => setName(event.target.value)}
                  required
                  maxLength={120}
                />
              </Field>
            )}
            <Field>
              <FieldLabel htmlFor="auth-email">Email</FieldLabel>
              <Input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={event => setEmail(event.target.value)}
                required
                maxLength={254}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="auth-password">Password</FieldLabel>
              <Input
                id="auth-password"
                type="password"
                autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
                value={password}
                onChange={event => setPassword(event.target.value)}
                required
                minLength={8}
                maxLength={128}
              />
              {mode === 'sign-up' && <FieldDescription>Use at least 8 characters.</FieldDescription>}
            </Field>
          </FieldGroup>

          {error && <p className="text-sm text-destructive" role="alert">{error}</p>}

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting && <LoaderCircle className="animate-spin" data-icon="inline-start" />}
            {mode === 'sign-in' ? 'Sign in' : 'Create account'}
          </Button>

          <p className="text-center text-sm text-muted-foreground">
            {mode === 'sign-in' ? 'New to the studio?' : 'Already have an account?'}{' '}
            <button
              type="button"
              className="font-medium text-foreground underline underline-offset-4"
              onClick={() => {
                setError('')
                setMode(current => current === 'sign-in' ? 'sign-up' : 'sign-in')
              }}
            >
              {mode === 'sign-in' ? 'Create an account' : 'Sign in'}
            </button>
          </p>
        </form>
      </CardContent>
    </Card>
  )
}
