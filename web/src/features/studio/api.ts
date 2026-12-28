import i18next from 'i18next'
import { z } from 'zod'

import { api } from '@/lib/api'
import { requireServerSuccess } from '@/lib/server-error-message'

import { assetToPayload } from './assets'
import type { AssetItem } from './params'

export type Medium = 'image' | 'video'
export type MediaParameterType =
  | 'enum'
  | 'number'
  | 'integer'
  | 'boolean'
  | 'text'

export type MediaParameter = {
  name: string
  label?: string
  type: MediaParameterType
  minimum?: number
  maximum?: number
  step?: number
  values?: string[]
  labels?: Record<string, string>
  default?: string | number | boolean
  allow_custom?: boolean
  help?: string
  advanced?: boolean
}

export type MediaModel = {
  name: string
  provider?: string
  protocol?: string
  allow_custom_params?: boolean
  prompt_required?: boolean
  parameters: MediaParameter[]
  reference?: MediaReference
}

export type MediaInput = {
  model: string
  prompt: string
  reference_images?: string[]
  mask?: string
  last_frame?: string
  reference_video?: string
  image?: string | string[]
  input_reference?: string
  images?: string[]
  last_frame_image?: string
  mask_image?: string
  metadata?: Record<string, unknown>
  custom_params?: Record<string, unknown>
} & Record<string, unknown>

export const GENERATION_TIMEOUT_MS = 10 * 60 * 1000

const parameterTypeSchema = z
  .string()
  .transform((value): MediaParameterType => {
    if (
      value === 'enum' ||
      value === 'number' ||
      value === 'integer' ||
      value === 'boolean' ||
      value === 'text'
    ) {
      return value
    }
    return 'text'
  })

const mediaParameter = z.object({
  name: z.string(),
  label: z.string().optional().catch(undefined),
  type: parameterTypeSchema,
  minimum: z.number().optional().catch(undefined),
  maximum: z.number().optional().catch(undefined),
  step: z.number().optional().catch(undefined),
  values: z
    .array(z.union([z.string(), z.number()]))
    .transform((items) => items.map((item) => String(item)))
    .optional()
    .catch(undefined),
  labels: z.record(z.string(), z.string()).optional().catch(undefined),
  default: z
    .union([z.string(), z.number(), z.boolean()])
    .optional()
    .catch(undefined),
  allow_custom: z.boolean().optional().catch(undefined),
  help: z.string().optional().catch(undefined),
  advanced: z.boolean().optional().catch(undefined),
})

const mediaReference = z.object({
  max_images: z.number().optional().catch(undefined),
  max_videos: z.number().optional().catch(undefined),
  mask: z.boolean().optional().catch(undefined),
  last_frame: z.boolean().optional().catch(undefined),
  max_image_mb: z.number().optional().catch(undefined),
  max_video_mb: z.number().optional().catch(undefined),
  hint: z.string().optional().catch(undefined),
})

const modelObject = z.object({
  name: z.string(),
  provider: z.string().optional().catch(undefined),
  protocol: z.string().optional().catch(undefined),
  allow_custom_params: z.boolean().optional().catch(undefined),
  prompt_required: z.boolean().optional().catch(undefined),
  parameters: z.array(mediaParameter).optional().catch(undefined),
  reference: mediaReference.optional().catch(undefined),
})

const modelNames = z
  .array(z.union([z.string(), modelObject]))
  .transform((items) => {
    const seen = new Set<string>()
    return items.flatMap((item): MediaModel[] => {
      const model: MediaModel =
        typeof item === 'string'
          ? { name: item, parameters: [] }
          : { ...item, parameters: item.parameters ?? [] }
      if (!model.name.trim() || seen.has(model.name)) return []
      seen.add(model.name)
      return [model]
    })
  })
  .optional()
  .transform((items) => items ?? [])

const modelCatalog = z.object({ image: modelNames, video: modelNames })

export async function fetchMediaModels(signal: AbortSignal) {
  const { data } = await api.get('/pg/media/models?parameters=1', { signal })
  const parsed = modelCatalog.safeParse(requireServerSuccess(data)?.data)
  if (!parsed.success) {
    throw new Error(i18next.t('Invalid media model catalog.'))
  }
  return parsed.data
}

export type MediaReference = {
  max_images?: number
  max_videos?: number
  mask?: boolean
  last_frame?: boolean
  max_image_mb?: number
  max_video_mb?: number
}

const mediaUrl = z
  .string()
  .trim()
  .regex(/^(https?:\/\/|\/(?![/\\])|blob:|data:)/i)
const imageItem = z.object({
  url: mediaUrl.optional(),
  b64_json: z.string().min(1).optional(),
})
const videoTask = z.object({
  id: z.string().optional(),
  task_id: z.string().optional(),
  status: z.string().optional(),
  progress: z.union([z.number(), z.string()]).optional(),
  metadata: z.object({ url: mediaUrl.optional() }).nullish(),
  content: z.object({ video_url: mediaUrl.optional() }).nullish(),
  url: mediaUrl.optional(),
  video_url: mediaUrl.optional(),
  error: z.unknown().optional(),
})

function invalidResult() {
  return new Error(i18next.t('No usable generation result was returned.'))
}

export async function generateImages(input: MediaInput, signal: AbortSignal) {
  const { data } = await api.post('/pg/images/generations', input, {
    signal,
    timeout: GENERATION_TIMEOUT_MS,
  })
  const payload = requireServerSuccess(data)
  const items = Array.isArray(payload) ? payload : payload?.data
  if (!Array.isArray(items)) throw invalidResult()
  const urls = items.flatMap((item) => {
    const parsed = imageItem.safeParse(item)
    if (!parsed.success) return []
    const { url, b64_json } = parsed.data
    if (url) return [url]
    return b64_json ? [`data:image/png;base64,${b64_json}`] : []
  })
  if (!urls.length) throw invalidResult()
  return [...new Set(urls)]
}

export async function generationPayload(
  model: MediaModel,
  input: MediaInput,
  assets: {
    images?: AssetItem[]
    lastFrame?: AssetItem | null
    mask?: AssetItem | null
    video?: AssetItem | null
  }
): Promise<MediaInput> {
  const payload: MediaInput = { ...input }
  const imageUrls = await Promise.all((assets.images ?? []).map(assetToPayload))
  const lastFrame = assets.lastFrame
    ? await assetToPayload(assets.lastFrame)
    : undefined
  const referenceVideo = assets.video
    ? await assetToPayload(assets.video)
    : undefined

  const urlOnlyProvider = ['alibaba', 'doubao'].includes(model.provider ?? '')
  if (
    urlOnlyProvider &&
    [
      ...(assets.images ?? []),
      ...(assets.lastFrame ? [assets.lastFrame] : []),
      ...(assets.video ? [assets.video] : []),
      ...(assets.mask ? [assets.mask] : []),
    ].some((asset) => asset.kind === 'file')
  ) {
    throw new Error(
      i18next.t(
        'This model only accepts publicly accessible media links. Use an HTTPS link instead.'
      )
    )
  }

  switch (model.provider) {
    case 'google':
      if (imageUrls[0]) payload.input_reference = imageUrls[0]
      break
    case 'sora':
      if (imageUrls[0]) payload.input_reference = imageUrls[0]
      if (lastFrame) payload.last_frame = lastFrame
      break
    case 'doubao': {
      const content: Record<string, unknown>[] = []
      if (referenceVideo) {
        content.push({ type: 'video_url', video_url: { url: referenceVideo } })
      }
      content.push(
        ...imageUrls.map((url) => ({
          type: 'image_url',
          image_url: { url },
        }))
      )
      if (content.length) {
        payload.metadata = { ...payload.metadata, content }
      }
      break
    }
    case 'alibaba':
      if (imageUrls.length) payload.images = imageUrls
      if (lastFrame) payload.last_frame_url = lastFrame
      break
    case 'kling':
      if (imageUrls[0]) payload.input_reference = imageUrls[0]
      if (lastFrame) {
        payload.metadata = {
          ...payload.metadata,
          image_tail: lastFrame,
        }
      }
      break
    case 'hailuo':
      if (imageUrls[0]) payload.input_reference = imageUrls[0]
      if (lastFrame) {
        payload.metadata = {
          ...payload.metadata,
          last_frame_image: lastFrame,
        }
      }
      break
    case 'jimeng':
      if (imageUrls.length) payload.images = imageUrls
      break
    default:
      if (imageUrls.length) payload.images = imageUrls
      if (lastFrame) payload.last_frame = lastFrame
      if (referenceVideo) payload.reference_video = referenceVideo
  }

  if (model.provider === 'sora' || model.provider === 'google') {
    if (
      typeof payload.duration === 'number' ||
      typeof payload.duration === 'string'
    ) {
      payload.seconds = payload.duration
      delete payload.duration
    }
  }
  if (assets.mask) payload.mask = await assetToPayload(assets.mask)
  return payload
}

function nonEmptyText(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = value.trim()
  return text && text.toLowerCase() !== 'null' ? text : undefined
}

export function extractTaskError(error: unknown): string | undefined {
  const direct = nonEmptyText(error)
  if (direct) return direct
  if (!error || typeof error !== 'object' || Array.isArray(error)) {
    return undefined
  }
  const record = error as Record<string, unknown>
  const message =
    nonEmptyText(record.message) ??
    nonEmptyText(record.msg) ??
    nonEmptyText(record.detail)
  if (message) return message
  const codeText = nonEmptyText(record.code)
  const codeValue =
    codeText ??
    (typeof record.code === 'number' ? String(record.code) : undefined)
  if (
    codeValue &&
    Number(codeValue) !== 0 &&
    codeValue.toLowerCase() !== 'success'
  ) {
    return i18next.t('Error code: {{code}}', { code: codeValue })
  }
  return undefined
}

function waitForPoll(signal: AbortSignal) {
  signal.throwIfAborted()
  return new Promise<void>((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort)
      resolve()
    }, 3000)
    signal.addEventListener('abort', abort, { once: true })
  })
}

const SUCCESS_STATUSES = new Set(['completed', 'success', 'succeeded'])
const FAILURE_STATUSES = new Set([
  'failed',
  'failure',
  'cancelled',
  'canceled',
  'expired',
])

export async function generateVideo(
  input: MediaInput,
  signal: AbortSignal,
  onTask: (id: string) => void,
  onProgress?: (value: number) => void
) {
  let { data } = await api.post('/pg/videos', input, {
    signal,
    timeout: GENERATION_TIMEOUT_MS,
  })
  let taskId: string | undefined
  for (let poll = 0; poll <= 200; poll++) {
    signal.throwIfAborted()
    requireServerSuccess(data)
    const parsed = videoTask.safeParse(data?.data ?? data)
    if (!parsed.success) throw invalidResult()
    const task = parsed.data
    const status = task.status?.toLowerCase()
    const errorMessage = extractTaskError(task.error)
    if (errorMessage || (status && FAILURE_STATUSES.has(status))) {
      throw new Error(
        errorMessage ?? i18next.t('Generation failed. Try again later.'),
        { cause: task }
      )
    }
    const percent = String(task.progress ?? '')
      .trim()
      .replace(/%$/, '')
    if (percent && Number.isFinite(Number(percent))) {
      onProgress?.(Math.max(0, Math.min(100, Number(percent))))
    }
    const url =
      task.url ??
      task.video_url ??
      task.metadata?.url ??
      task.content?.video_url
    if ((status && SUCCESS_STATUSES.has(status)) || (!status && url)) {
      if (!url) {
        throw new Error(
          i18next.t('The task finished without returning a playable video.'),
          { cause: task }
        )
      }
      onProgress?.(100)
      return [url]
    }
    if (!taskId) {
      taskId = task.task_id || task.id
      if (!taskId) throw invalidResult()
      onTask(taskId)
    }
    if (poll === 200) break
    await waitForPoll(signal)
    ;({ data } = await api.get(`/pg/videos/${encodeURIComponent(taskId)}`, {
      signal,
    }))
  }
  throw new Error(i18next.t('Video status check timed out.'))
}
