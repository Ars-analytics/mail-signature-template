'use client'

import { useState } from 'react'
import Link from 'next/link'
import type { SignatureData } from '@/lib/signature-data'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { FieldGroup, Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { LoaderCircle, Trash2 } from 'lucide-react'

const themes = [
  { name: 'Ocean', primary: '#0f172a', secondary: '#64748b', accent: '#2563eb' },
  { name: 'Forest', primary: '#14532d', secondary: '#4d7c0f', accent: '#16a34a' },
  { name: 'Plum', primary: '#581c87', secondary: '#7e22ce', accent: '#db2777' },
  { name: 'Gold', primary: '#422006', secondary: '#92400e', accent: '#d97706' },
]

type ImageField = 'employeePhoto' | 'companyLogo' | 'promotionalBanner'
type Change = (field: keyof SignatureData, value: string | number | boolean) => void

const SIGN_IN_REQUIRED = 'Uploads require an account. Hosted HTTPS image URLs work without one.'

function UploadError({ message }: { message: string }) {
  if (!message) return null

  const signInRequired = message === SIGN_IN_REQUIRED
  return (
    <p className="text-sm text-destructive" role="alert">
      {message}{signInRequired && <> <Link href="/sign-in" className="underline underline-offset-4">Sign in</Link></>}
    </p>
  )
}

function externalImageUrl(value: string) {
  try {
    const url = new URL(value)
    const hostname = url.hostname.toLowerCase()
    const privateIpv4 = /^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(hostname)
    return url.protocol === 'https:' && hostname.includes('.') && !url.username && !url.password && !privateIpv4 && hostname !== 'localhost' && !hostname.endsWith('.localhost') && !hostname.endsWith('.local') ? url.href : ''
  } catch {
    return ''
  }
}

export function BrandingControls({ data, onChange }: { data: SignatureData; onChange: Change }) {
  const [uploading, setUploading] = useState<ImageField | null>(null)
  const [uploadErrors, setUploadErrors] = useState<Record<ImageField, string>>({ employeePhoto: '', companyLogo: '', promotionalBanner: '' })

  async function uploadImage(field: ImageField, file?: File) {
    if (!file) return
    setUploading(field)
    setUploadErrors(current => ({ ...current, [field]: '' }))

    try {
      const formData = new FormData()
      formData.append('file', file)
      const response = await fetch('/api/upload-logo', { method: 'POST', body: formData })
      const payload = await response.json().catch(() => ({})) as { url?: string; error?: string }
      if (response.status === 401) throw new Error(SIGN_IN_REQUIRED)
      if (!response.ok || !payload.url || !externalImageUrl(payload.url)) {
        throw new Error(payload.error || 'The image could not be uploaded. Please try again.')
      }

      if (field === 'employeePhoto') {
        onChange('employeePhoto', payload.url)
      } else if (field === 'companyLogo') {
        onChange('companyLogo', payload.url)
        onChange('logoUrl', '')
      } else {
        onChange('promotionalBanner', payload.url)
      }
    } catch (error) {
      setUploadErrors(current => ({
        ...current,
        [field]: error instanceof Error ? error.message : 'The image could not be uploaded. Please try again.',
      }))
    } finally {
      setUploading(null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Employee Profile</CardTitle>
          <CardDescription>Use a hosted photo URL or upload an image for your signature.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <label className="flex min-h-28 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-primary/40 bg-primary/5 p-4 text-center" aria-busy={uploading === 'employeePhoto'}>
            <input
              className="sr-only"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={uploading === 'employeePhoto'}
              onChange={event => {
                const file = event.target.files?.[0]
                event.target.value = ''
                void uploadImage('employeePhoto', file)
              }}
            />
            {externalImageUrl(data.employeePhoto) ? (
              <img src={externalImageUrl(data.employeePhoto)} alt={`${data.fullName || 'Employee'} photo preview`} className="size-16 rounded-full object-cover" />
            ) : uploading === 'employeePhoto' ? (
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
            ) : (
              <>
                <span className="font-medium">Upload Employee Photo</span>
                <span className="text-xs text-muted-foreground">PNG, JPG, JPEG or WebP · up to 5 MB</span>
              </>
            )}
          </label>
          <UploadError message={uploadErrors.employeePhoto} />
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="employeePhotoUrl">Employee image URL</FieldLabel>
              <Input
                id="employeePhotoUrl"
                type="url"
                inputMode="url"
                value={data.employeePhoto.startsWith('data:') || data.employeePhoto.startsWith('blob:') ? '' : data.employeePhoto}
                onChange={event => onChange('employeePhoto', event.target.value)}
                placeholder="https://company.com/employee.jpg"
              />
              <FieldDescription>Use a public HTTPS image URL. Data and blob URLs are not exported.</FieldDescription>
            </Field>
          </FieldGroup>
          {data.employeePhoto && (
            <Button variant="outline" size="sm" className="w-fit" onClick={() => onChange('employeePhoto', '')}>
              <Trash2 data-icon="inline-start" />Remove Employee Photo
            </Button>
          )}
          <div className="flex items-center justify-between">
            <Label htmlFor="show-photo">Show Employee Photo</Label>
            <Switch id="show-photo" checked={data.showEmployeePhoto} onCheckedChange={value => onChange('showEmployeePhoto', value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="photoShape">Photo Shape</FieldLabel>
                <select id="photoShape" className="h-9 rounded-md border bg-background px-3 text-sm" value={data.photoShape} onChange={event => onChange('photoShape', event.target.value)}>
                  <option value="circle">Circular</option>
                  <option value="rounded">Rounded</option>
                  <option value="square">Square</option>
                </select>
              </Field>
            </FieldGroup>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="avatarSize">Photo Size: {data.avatarSize || 60}px</FieldLabel>
                <Input id="avatarSize" type="range" min="60" max="100" value={data.avatarSize} onChange={event => onChange('avatarSize', Number(event.target.value))} />
              </Field>
            </FieldGroup>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Company Branding</CardTitle>
          <CardDescription>Keep company logos contained and proportional in preview and export.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <label className="flex min-h-32 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-primary/40 bg-primary/5 p-4 text-center" aria-busy={uploading === 'companyLogo'}>
            <input
              className="sr-only"
              type="file"
              accept="image/png,image/jpeg,image/gif,image/webp"
              disabled={uploading === 'companyLogo'}
              onChange={event => {
                const file = event.target.files?.[0]
                event.target.value = ''
                void uploadImage('companyLogo', file)
              }}
            />
            {externalImageUrl(data.companyLogo) ? (
              <img src={externalImageUrl(data.companyLogo)} alt="Company logo preview" className="max-h-20 max-w-40 object-contain" />
            ) : uploading === 'companyLogo' ? (
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
            ) : (
              <>
                <span className="font-medium">Upload Company Logo</span>
                <span className="text-xs text-muted-foreground">PNG, JPG or WebP · up to 5 MB</span>
              </>
            )}
          </label>
          <UploadError message={uploadErrors.companyLogo} />
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="logoUrl">Use logo from URL</FieldLabel>
              <Input
                id="logoUrl"
                type="url"
                inputMode="url"
                value={data.logoUrl}
                onChange={event => {
                  onChange('companyLogo', '')
                  onChange('logoUrl', event.target.value)
                }}
                placeholder="https://company.com/logo.png"
              />
              <FieldDescription>Use a public HTTPS image URL. Data and blob URLs are not exported.</FieldDescription>
            </Field>
          </FieldGroup>
          <FieldGroup>
            <Field><FieldLabel htmlFor="logoSize">Logo Width: {data.logoSize}px</FieldLabel><Input id="logoSize" type="range" min="72" max="240" value={data.logoSize} onChange={event => onChange('logoSize', Number(event.target.value))} /></Field>
          </FieldGroup>
          <FieldGroup>
            <Field><FieldLabel htmlFor="logoHeight">Logo Height: {data.logoHeight}px</FieldLabel><Input id="logoHeight" type="range" min="48" max="160" value={data.logoHeight} onChange={event => onChange('logoHeight', Number(event.target.value))} /></Field>
          </FieldGroup>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="logoAlignment">Logo Alignment</FieldLabel>
              <select id="logoAlignment" className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={data.logoAlignment} onChange={event => onChange('logoAlignment', event.target.value)}>
                <option value="left">Left</option>
                <option value="center">Center</option>
                <option value="right">Right</option>
              </select>
            </Field>
          </FieldGroup>
          <div className="flex items-center justify-between">
            <Label htmlFor="show-logo">Show Company Logo</Label>
            <Switch id="show-logo" checked={data.showCompanyLogo} onCheckedChange={value => onChange('showCompanyLogo', value)} />
          </div>
          {(data.companyLogo || data.logoUrl) && (
            <Button variant="outline" onClick={() => { onChange('companyLogo', ''); onChange('logoUrl', '') }}>
              <Trash2 data-icon="inline-start" />Remove Logo
            </Button>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Promotional Banner</CardTitle>
          <CardDescription>Add a wide campaign image beneath your contact details in the Brand Banner template.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <label className="flex min-h-28 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-primary/40 bg-primary/5 p-4 text-center" aria-busy={uploading === 'promotionalBanner'}>
            <input
              className="sr-only"
              type="file"
              accept="image/png,image/jpeg,image/gif,image/webp"
              disabled={uploading === 'promotionalBanner'}
              onChange={event => {
                const file = event.target.files?.[0]
                event.target.value = ''
                void uploadImage('promotionalBanner', file)
              }}
            />
            {externalImageUrl(data.promotionalBanner) ? (
              <img src={externalImageUrl(data.promotionalBanner)} alt="Promotional banner preview" className="max-h-24 max-w-full rounded-md object-contain" />
            ) : uploading === 'promotionalBanner' ? (
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
            ) : (
              <>
                <span className="font-medium">Upload Promotional Banner</span>
                <span className="text-xs text-muted-foreground">PNG, JPG or WebP · up to 5 MB</span>
              </>
            )}
          </label>
          <UploadError message={uploadErrors.promotionalBanner} />
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="promotionalBanner">Banner image URL</FieldLabel>
              <Input
                id="promotionalBanner"
                type="url"
                inputMode="url"
                value={data.promotionalBanner.startsWith('data:') || data.promotionalBanner.startsWith('blob:') ? '' : data.promotionalBanner}
                onChange={event => onChange('promotionalBanner', event.target.value)}
                placeholder="https://company.com/campaign-banner.jpg"
              />
              <FieldDescription>Use a public HTTPS image. A wide landscape image works best in email signatures.</FieldDescription>
            </Field>
          </FieldGroup>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="bannerWidth">Banner max width: {data.bannerWidth}px</FieldLabel>
              <Input id="bannerWidth" type="range" min="320" max="720" step="10" value={data.bannerWidth} onChange={event => onChange('bannerWidth', Number(event.target.value))} />
            </Field>
          </FieldGroup>
          {data.promotionalBanner && (
            <Button variant="outline" size="sm" className="w-fit" onClick={() => onChange('promotionalBanner', '')}>
              <Trash2 data-icon="inline-start" />Remove Banner
            </Button>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-lg">Tech Professional Settings</CardTitle><CardDescription>Control the hierarchy and icon treatment.</CardDescription></CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex items-center justify-between"><Label htmlFor="show-address">Show Address</Label><Switch id="show-address" checked={data.showAddress} onCheckedChange={value => onChange('showAddress', value)} /></div>
          <div className="flex items-center justify-between"><Label htmlFor="show-socials">Show Social Media</Label><Switch id="show-socials" checked={data.showSocials} onCheckedChange={value => onChange('showSocials', value)} /></div>
          <div className="flex items-center justify-between"><Label htmlFor="show-icons">Show Contact Icons</Label><Switch id="show-icons" checked={data.showContactIcons} onCheckedChange={value => onChange('showContactIcons', value)} /></div>
          <div className="flex items-center justify-between"><Label htmlFor="show-tagline">Show Company Tagline</Label><Switch id="show-tagline" checked={data.showTagline} onCheckedChange={value => onChange('showTagline', value)} /></div>
          <FieldGroup><Field><FieldLabel htmlFor="contactLayout">Contact Layout</FieldLabel><select id="contactLayout" className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={data.contactLayout} onChange={event => onChange('contactLayout', event.target.value)}><option value="vertical">Vertical</option><option value="compact">Compact</option></select></Field></FieldGroup>
          <FieldGroup><Field><FieldLabel htmlFor="socialIconStyle">Social Icon Style</FieldLabel><select id="socialIconStyle" className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={data.socialIconStyle} onChange={event => onChange('socialIconStyle', event.target.value)}><option value="monochrome">Monochrome</option><option value="brand">Brand Color</option></select></Field></FieldGroup>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-lg">Brand Colors</CardTitle><CardDescription>Apply a preset or tune each color.</CardDescription></CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-2">
            {themes.map(theme => (
              <Button key={theme.name} variant="outline" onClick={() => {
                onChange('primaryColor', theme.primary)
                onChange('secondaryColor', theme.secondary)
                onChange('accentColor', theme.accent)
              }}>
                <span className="size-3 rounded-full" style={{ backgroundColor: theme.accent }} aria-hidden="true" />{theme.name}
              </Button>
            ))}
          </div>
          {(['primaryColor', 'secondaryColor', 'accentColor', 'textColor'] as const).map(field => (
            <FieldGroup key={field}>
              <Field>
                <FieldLabel htmlFor={field}>{field.replace('Color', ' Color')}</FieldLabel>
                <div className="flex gap-2">
                  <Input id={field} type="color" value={data[field]} onChange={event => onChange(field, event.target.value)} className="size-9 cursor-pointer p-1" />
                  <Input aria-label={`${field.replace('Color', ' color')} hex value`} value={data[field]} onChange={event => onChange(field, event.target.value)} />
                </div>
              </Field>
            </FieldGroup>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
