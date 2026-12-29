import { isAxiosError } from 'axios'
import i18next from 'i18next'
import { z } from 'zod'

import { api } from '@/lib/api'
import {
  getServerErrorMessage,
  requireServerSuccess,
  safeServerErrorMessage,
} from '@/lib/server-error-message'

import { assetToPayload } from './assets'
import type { AssetItem } from './params'

export type Medium = 'image' | 'video' | 'audio'
export type AudioTask = 'speech' | 'transcription'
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

/** One way to start a generation, declared by the model's plugin. */
export type MediaMode = {
  name: string
  min_images?: number
  max_images?: number
  max_video_seconds?: number
  /** Parameters that replace the model's own of the same name. */
  parameters?: MediaParameter[]
  /** Parameters the mode does not take. */
  omit?: string[]
}

export type MediaModel = {
  name: string
  provider?: string
  protocol?: string
  allow_custom_params?: boolean
  prompt_required?: boolean
  parameters: MediaParameter[]
  reference?: MediaReference
  modes?: MediaMode[]
  /** References must be links; local files are stored upstream first. */
  upload?: boolean
  task?: AudioTask
}

export type MediaInput = {
  model: string
  prompt?: string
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

const mediaMode = z.object({
  name: z.string(),
  min_images: z.number().optional().catch(undefined),
  max_images: z.number().optional().catch(undefined),
  max_video_seconds: z.number().optional().catch(undefined),
  parameters: z.array(mediaParameter).optional().catch(undefined),
  omit: z.array(z.string()).optional().catch(undefined),
})

const modelObject = z.object({
  name: z.string(),
  provider: z.string().optional().catch(undefined),
  protocol: z.string().optional().catch(undefined),
  allow_custom_params: z.boolean().optional().catch(undefined),
  prompt_required: z.boolean().optional().catch(undefined),
  parameters: z.array(mediaParameter).optional().catch(undefined),
  reference: mediaReference.optional().catch(undefined),
  modes: z.array(mediaMode).optional().catch(undefined),
  upload: z.boolean().optional().catch(undefined),
  task: z.enum(['speech', 'transcription']).optional().catch(undefined),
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

const modelCatalog = z.object({
  image: modelNames,
  video: modelNames,
  audio: modelNames,
})

export type MediaCatalogue = z.infer<typeof modelCatalog>

export async function fetchMediaModels(
  signal: AbortSignal
): Promise<MediaCatalogue> {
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

const uploadedLinks = new WeakMap<File, Map<string, Promise<string>>>()

/** Stores a local reference at the model's upstream, once per file and model. */
async function uploadReference(model: string, file: File): Promise<string> {
  const links = uploadedLinks.get(file) ?? new Map<string, Promise<string>>()
  uploadedLinks.set(file, links)
  const known = links.get(model)
  if (known) return known
  const form = new FormData()
  form.append('model', model)
  form.append('file', file)
  const upload = api
    .post('/pg/media/uploads', form, { timeout: GENERATION_TIMEOUT_MS })
    .then(({ data }) => z.object({ url: z.string().url() }).parse(data).url)
    .catch((error: unknown) => {
      links.delete(model)
      if (!isAxiosError(error) || error.response?.status !== 502) throw error
      const explained = new Error(
        i18next.t(
          "The provider's file storage could not be reached. Try again later, or enter a public link to the file instead."
        ),
        { cause: error }
      )
      // Shown instead of the reply's own short message.
      throw Object.assign(explained, { [safeServerErrorMessage]: true })
    })
  links.set(model, upload)
  return upload
}

export type GenerationAssets = {
  images?: AssetItem[]
  firstFrame?: AssetItem | null
  lastFrame?: AssetItem | null
  mask?: AssetItem | null
  video?: AssetItem | null
}

// Plugins that declare modes all read this one request; the plugin turns it
// into the vendor's own.
async function modePayload(
  model: MediaModel,
  input: MediaInput,
  assets: GenerationAssets,
  medium: Medium,
  edit: boolean
): Promise<MediaInput> {
  const resolve = (asset: AssetItem) =>
    model.upload && asset.file
      ? uploadReference(model.name, asset.file)
      : assetToPayload(asset)
  const payload: MediaInput = { ...input }
  if (assets.firstFrame) payload.image = await resolve(assets.firstFrame)
  if (assets.lastFrame) payload.last_frame = await resolve(assets.lastFrame)
  if (assets.images?.length) {
    const links = await Promise.all(assets.images.map(resolve))
    payload[medium === 'video' ? 'reference_images' : 'images'] = links
  }
  if (assets.video) payload.reference_video = await resolve(assets.video)
  if (edit) payload.video_mode = 'edit'
  return payload
}

// These providers read their own settings from metadata.
const METADATA_PARAMETERS: Record<string, readonly string[]> = {
  doubao: ['ratio', 'generate_audio'],
  hailuo: ['ratio'],
}

export async function generationPayload(
  model: MediaModel,
  input: MediaInput,
  chosen: GenerationAssets,
  medium: Medium = 'image',
  edit = false
): Promise<MediaInput> {
  if (model.modes?.length) {
    return modePayload(model, input, chosen, medium, edit)
  }
  const assets = {
    ...chosen,
    images: [
      ...(chosen.firstFrame ? [chosen.firstFrame] : []),
      ...(chosen.images ?? []),
    ],
  }
  const payload: MediaInput = { ...input }
  if (medium === 'video') {
    for (const name of METADATA_PARAMETERS[model.provider ?? ''] ?? []) {
      if (payload[name] === undefined) continue
      payload.metadata = { ...payload.metadata, [name]: payload[name] }
      delete payload[name]
    }
  }
  const imageUrls = await Promise.all(assets.images.map(assetToPayload))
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
      ...assets.images,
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

/** What went wrong, in the words of the provider when it sent any. */
export function failureText(error: unknown): string {
  const text = getServerErrorMessage(error)
  const json = /\{.*\}/s.exec(text)
  if (!json) return text
  try {
    const reply = JSON.parse(json[0])
    return extractTaskError(reply.error) ?? extractTaskError(reply) ?? text
  } catch {
    return text
  }
}

/** The task may still finish: the page only stopped hearing about it. */
class TaskPendingError extends Error {}

export function isTaskPending(error: unknown): boolean {
  return error instanceof TaskPendingError
}

function waitForPoll(signal: AbortSignal, delay: number) {
  signal.throwIfAborted()
  return new Promise<void>((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort)
      resolve()
    }, delay)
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

type VideoState = { id?: string; url?: string; progress?: number }

/** Reads one task reply; throws when the task ended without a video. */
function readVideoTask(data: unknown): VideoState {
  requireServerSuccess(data as never)
  const body = data as { data?: unknown } | null
  const parsed = videoTask.safeParse(body?.data ?? data)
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
  const url =
    task.url ??
    task.video_url ??
    task.metadata?.url ??
    task.content?.video_url
  const finished = (status && SUCCESS_STATUSES.has(status)) || (!status && url)
  if (finished && !url) {
    throw new Error(
      i18next.t('The task finished without returning a playable video.'),
      { cause: task }
    )
  }
  const percent = String(task.progress ?? '')
    .trim()
    .replace(/%$/, '')
  const progress =
    percent && Number.isFinite(Number(percent))
      ? Math.max(0, Math.min(100, Number(percent)))
      : undefined
  return {
    id: task.task_id || task.id,
    url: finished ? url : undefined,
    progress: finished ? 100 : progress,
  }
}

// Long, high-resolution videos can take most of an hour.
const FAST_POLLS = 100
const FAST_POLL_MS = 3000
const SLOW_POLL_MS = 10_000
const MAX_POLLS = 400
const MAX_MISSED_POLLS = 5

/** Waits for a video task and returns its link. */
export async function pollVideo(
  taskId: string,
  signal: AbortSignal,
  onProgress?: (value: number) => void
): Promise<string[]> {
  let missed = 0
  for (let poll = 0; poll < MAX_POLLS; poll++) {
    await waitForPoll(signal, poll < FAST_POLLS ? FAST_POLL_MS : SLOW_POLL_MS)
    let data: unknown
    try {
      ;({ data } = await api.get(`/pg/videos/${encodeURIComponent(taskId)}`, {
        signal,
      }))
      missed = 0
    } catch (error) {
      signal.throwIfAborted()
      const status = (error as { response?: { status?: number } }).response
        ?.status
      // The task is gone or not the viewer's: asking again cannot help.
      if (status && status >= 400 && status < 500 && status !== 429) throw error
      missed += 1
      if (missed < MAX_MISSED_POLLS) continue
      throw new TaskPendingError(
        i18next.t('The connection was lost while waiting for the video.'),
        { cause: error }
      )
    }
    const state = readVideoTask(data)
    if (state.progress !== undefined) onProgress?.(state.progress)
    if (state.url) return [state.url]
  }
  throw new TaskPendingError(i18next.t('Video status check timed out.'))
}

export async function generateVideo(
  input: MediaInput,
  signal: AbortSignal,
  onTask: (id: string) => void,
  onProgress?: (value: number) => void
): Promise<string[]> {
  const { data } = await api.post('/pg/videos', input, {
    signal,
    timeout: GENERATION_TIMEOUT_MS,
  })
  const state = readVideoTask(data)
  if (state.url) return [state.url]
  if (!state.id) throw invalidResult()
  if (state.progress !== undefined) onProgress?.(state.progress)
  onTask(state.id)
  return pollVideo(state.id, signal, onProgress)
}

/** Signed content links expire; the task hands out a fresh one. */
export async function refreshVideoLink(
  taskId: string
): Promise<string | undefined> {
  const { data } = await api.get(`/pg/videos/${encodeURIComponent(taskId)}`)
  return readVideoTask(data).url
}

export async function generateSpeech(
  input: MediaInput,
  signal: AbortSignal
): Promise<Blob> {
  const { data } = await api
    .post<Blob>('/pg/audio/speech', input, {
      signal,
      responseType: 'blob',
      timeout: GENERATION_TIMEOUT_MS,
    })
    .catch(async (error) => {
      // A blob request also receives its error message as a blob.
      const reply = error?.response?.data
      if (reply instanceof Blob) {
        const text = await reply.text()
        try {
          error.response.data = JSON.parse(text)
        } catch {
          error.response.data = undefined
        }
      }
      throw error
    })
  if (!(data instanceof Blob) || data.size === 0) throw invalidResult()
  return data
}

export async function transcribeAudio(
  input: MediaInput,
  file: File,
  signal: AbortSignal
): Promise<string> {
  const form = new FormData()
  for (const [name, value] of Object.entries(input)) {
    if (value !== undefined && value !== '') form.append(name, String(value))
  }
  form.append('file', file)
  const { data } = await api.post('/pg/audio/transcriptions', form, {
    signal,
    timeout: GENERATION_TIMEOUT_MS,
  })
  const text =
    typeof data === 'string' ? data : requireServerSuccess(data)?.text
  if (typeof text !== 'string' || !text.trim()) throw invalidResult()
  return text.trim()
}
