import { put } from '@vercel/blob'
import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'

const MAX_FILE_SIZE = 5 * 1024 * 1024
const MAX_REQUEST_SIZE = MAX_FILE_SIZE + 64 * 1024
const IMAGE_FORMATS = [
  {
    type: 'image/png',
    extension: 'png',
    matches: (bytes: Uint8Array) => [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte),
  },
  {
    type: 'image/jpeg',
    extension: 'jpg',
    matches: (bytes: Uint8Array) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  },
  {
    type: 'image/gif',
    extension: 'gif',
    matches: (bytes: Uint8Array) => ['GIF87a', 'GIF89a'].includes(String.fromCharCode(...bytes.slice(0, 6))),
  },
  {
    type: 'image/webp',
    extension: 'webp',
    matches: (bytes: Uint8Array) =>
      String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' &&
      String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP',
  },
] as const

function isSameOriginRequest(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin) return false

  try {
    return new URL(origin).origin === new URL(request.url).origin
  } catch {
    return false
  }
}

async function readBoundedBody(request: Request) {
  if (!request.body) return null

  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let totalBytes = 0

  while (true) {
    const { done, value } = await reader.read()
    if (done) break

    totalBytes += value.byteLength
    if (totalBytes > MAX_REQUEST_SIZE) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }

  const contentType = request.headers.get('content-type')
  if (!contentType?.toLowerCase().startsWith('multipart/form-data;')) return null

  return new Request(request.url, {
    method: 'POST',
    headers: { 'content-type': contentType },
    body: new Blob(chunks),
  })
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json({ code: 'unauthorized', error: 'Sign in before uploading an image.' }, { status: 401 })
  }

  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const contentLength = Number(request.headers.get('content-length'))
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_SIZE) {
    return NextResponse.json({ error: 'The image request is too large.' }, { status: 413 })
  }

  try {
    const boundedRequest = await readBoundedBody(request)
    if (!boundedRequest) {
      return NextResponse.json({ error: 'The image request is invalid or too large.' }, { status: 413 })
    }

    const formData = await boundedRequest.formData()
    const file = formData.get('file')

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: 'No image file provided.' }, { status: 400 })
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: 'File size must be less than 5MB.' }, { status: 413 })
    }

    const header = new Uint8Array(await file.slice(0, 12).arrayBuffer())
    const format = IMAGE_FORMATS.find(candidate => candidate.type === file.type && candidate.matches(header))
    if (!format) {
      return NextResponse.json({ error: 'Upload a valid PNG, JPG, GIF, or WebP image.' }, { status: 415 })
    }

    const blob = await put(`signature-logos/${crypto.randomUUID()}.${format.extension}`, file, {
      access: 'public',
      addRandomSuffix: false,
      contentType: format.type,
    })

    return NextResponse.json({ url: blob.url }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('Logo upload failed:', error instanceof Error ? error.name : 'unknown')
    return NextResponse.json({ error: 'Logo upload failed. Please try again.' }, { status: 500 })
  }
}
