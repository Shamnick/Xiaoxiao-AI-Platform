import i18next, { type TFunction } from 'i18next'

import type { AssetItem } from './params'

export const DEFAULT_MAX_IMAGE_MB = 15
export const DEFAULT_MAX_VIDEO_MB = 25
export const IMAGE_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif'
export const VIDEO_ACCEPT = 'video/mp4,video/webm,video/quicktime'

const IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
])
const VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/quicktime'])

let assetSeq = 0

export function createId(prefix = 'asset'): string {
  assetSeq += 1
  return `${prefix}-${Date.now().toString(36)}-${assetSeq}`
}

export function safeCreateObjectUrl(file: File): string {
  try {
    if (typeof URL.createObjectURL === 'function') {
      return URL.createObjectURL(file)
    }
  } catch {
    return ''
  }
  return ''
}

export function safeRevokeObjectUrl(url: string): void {
  if (!url) return
  try {
    if (typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url)
    }
  } catch {
    return
  }
}

export function validateImageFile(
  file: File,
  maxMb: number,
  t: TFunction
): string | undefined {
  const mime = (file.type || '').toLowerCase()
  if (!IMAGE_MIMES.has(mime)) {
    return t(
      'Unsupported image format: {{name}}. Use PNG, JPEG, WebP or GIF.',
      { name: file.name }
    )
  }
  if (file.size > maxMb * 1024 * 1024) {
    return t('Image is larger than {{size}} MB: {{name}}.', {
      size: maxMb,
      name: file.name,
    })
  }
  return undefined
}

export function validateVideoFile(
  file: File,
  maxMb: number,
  t: TFunction
): string | undefined {
  const mime = (file.type || '').toLowerCase()
  if (!VIDEO_MIMES.has(mime)) {
    return t('Unsupported video format: {{name}}. Use MP4, WebM or MOV.', {
      name: file.name,
    })
  }
  if (file.size > maxMb * 1024 * 1024) {
    return t(
      'Video is larger than {{size}} MB: {{name}}. Use a video link instead.',
      { size: maxMb, name: file.name }
    )
  }
  return undefined
}

export function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

export function splitUrlInput(raw: string): string[] {
  return raw
    .split(/[\s,，;；]+/)
    .map((part) => part.trim())
    .filter(Boolean)
}

export function nameFromUrl(url: string): string {
  try {
    const pathname = new URL(url).pathname
    const segment = pathname.split('/').filter(Boolean).at(-1)
    return segment ? decodeURIComponent(segment) : url
  } catch {
    return url
  }
}

export function assetFromUrl(url: string, kindLabel = 'asset'): AssetItem {
  const trimmed = url.trim()
  return {
    id: createId(kindLabel),
    kind: 'url',
    url: trimmed,
    name: nameFromUrl(trimmed),
  }
}

export function assetFromFile(file: File, objectUrl: string): AssetItem {
  return {
    id: createId('file'),
    kind: 'file',
    file,
    url: objectUrl,
    name: file.name,
    size: file.size,
  }
}

export function formatFileSize(
  bytes: number | undefined,
  t: TFunction
): string {
  if (bytes === undefined) return t('Remote link')
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export async function fileToDataUrl(file: File): Promise<string> {
  const mime = (file.type || 'application/octet-stream').toLowerCase()
  if (typeof FileReader === 'function') {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      const readError = () =>
        new Error(
          i18next.t('Could not read the file. Upload it again: {{name}}', {
            name: file.name,
          })
        )
      reader.onerror = () => reject(readError())
      reader.onabort = () => reject(readError())
      reader.onload = () => {
        const result = reader.result
        if (typeof result !== 'string') {
          reject(readError())
          return
        }
        const comma = result.indexOf(',')
        const base64 = comma >= 0 ? result.slice(comma + 1) : result
        resolve(`data:${mime};base64,${base64}`)
      }
      reader.readAsDataURL(file)
    })
  }
  const buffer = await file.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunkSize = 0x8000
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize))
  }
  return `data:${mime};base64,${btoa(binary)}`
}

export async function assetToPayload(item: AssetItem): Promise<string> {
  if (item.kind === 'url') return item.url
  if (!item.file) {
    throw new Error(
      i18next.t('Could not read the file. Upload it again: {{name}}', {
        name: item.name,
      })
    )
  }
  return fileToDataUrl(item.file)
}
