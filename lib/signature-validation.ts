import {
  defaultSignatureData,
  templateIds,
  type SignatureData,
} from '@/lib/signature-data'

const enumValues = {
  photoShape: ['circle', 'rounded', 'square'],
  logoAlignment: ['left', 'center', 'right'],
  socialIconStyle: ['monochrome', 'brand'],
  contactLayout: ['vertical', 'compact'],
} as const

export function parseSignatureData(value: unknown): SignatureData | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null

  const input = value as Record<string, unknown>
  const result = { ...defaultSignatureData }
  const output = result as unknown as Record<string, unknown>

  for (const [key, fallback] of Object.entries(defaultSignatureData)) {
    const current = input[key]
    if (current === undefined) continue

    if (typeof fallback === 'string') {
      if (typeof current !== 'string' || current.length > 4096) return null
      output[key] = current
      continue
    }

    if (typeof fallback === 'number') {
      if (typeof current !== 'number' || !Number.isFinite(current)) return null
      output[key] = current
      continue
    }

    if (typeof fallback === 'boolean') {
      if (typeof current !== 'boolean') return null
      output[key] = current
    }
  }

  if (!templateIds.includes(result.template)) return null
  if (!enumValues.photoShape.includes(result.photoShape)) return null
  if (!enumValues.logoAlignment.includes(result.logoAlignment)) return null
  if (!enumValues.socialIconStyle.includes(result.socialIconStyle)) return null
  if (!enumValues.contactLayout.includes(result.contactLayout)) return null

  for (const key of ['primaryColor', 'secondaryColor', 'accentColor', 'textColor'] as const) {
    if (!/^#[\da-f]{3,8}$/i.test(result[key])) return null
  }

  return result
}
