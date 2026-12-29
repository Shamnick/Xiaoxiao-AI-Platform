import { dayKey } from './gallery-view'
import { readWorkFile, type Work } from './work-store'

const EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/opus': 'opus',
  'audio/aac': 'aac',
  'audio/flac': 'flac',
}
const FALLBACK_EXTENSION = { image: 'png', video: 'mp4', audio: 'mp3' }

export function workFileName(work: Work, type = ''): string {
  const time = new Date(work.createdAt).toTimeString().slice(0, 8)
  const extension =
    work.text === undefined
      ? (EXTENSIONS[type.split(';')[0]] ?? FALLBACK_EXTENSION[work.medium])
      : 'txt'
  const name = [
    work.model.replaceAll(/[^\w.-]+/g, '-'),
    dayKey(work.createdAt),
    time.replaceAll(':', ''),
    work.id.slice(-4),
  ].join('_')
  return `${name}.${extension}`
}

function clickLink(href: string, name: string, openTab: boolean) {
  const link = document.createElement('a')
  link.href = href
  link.download = name
  if (openTab) {
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
  }
  document.body.append(link)
  link.click()
  link.remove()
}

async function workBlob(work: Work): Promise<Blob | undefined> {
  if (work.text !== undefined) {
    return new Blob([work.text], { type: 'text/plain;charset=utf-8' })
  }
  return work.stored ? readWorkFile(work.id) : undefined
}

/** Saves a result under a telling name. Links of other sites open in a tab. */
export async function downloadWork(work: Work): Promise<void> {
  const blob = await workBlob(work)
  if (blob) {
    const url = URL.createObjectURL(blob)
    clickLink(url, workFileName(work, blob.type), false)
    // The browser reads the file after the click returns.
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
    return
  }
  if (work.url) clickLink(work.url, workFileName(work), true)
}
