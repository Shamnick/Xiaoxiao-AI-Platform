import type { TFunction } from 'i18next'

import type { MediaParameter } from './api'

export type AssetItem = {
  id: string
  kind: 'file' | 'url'
  file?: File
  url: string
  name: string
  size?: number
}

// Translation keys, also registered in src/i18n/static-keys.ts.
const PARAMETER_LABEL_KEYS: Record<string, string> = {
  n: 'Number of images',
  size: 'Output size',
  quality: 'Image quality',
  response_format: 'Response format',
  seconds: 'Video length',
  duration: 'Video length',
  resolution: 'Resolution',
  audio: 'Generate audio',
  generate_audio: 'Generate audio',
  background: 'Background',
  output_format: 'File format',
  mode: 'Generation quality',
  voice: 'Speaker',
  speed: 'Speaking speed',
  language: 'Language',
  instructions: 'Speaking style',
  aspect_ratio: 'Aspect ratio',
  ratio: 'Aspect ratio',
  negative_prompt: 'Negative prompt',
  seed: 'Random seed',
  steps: 'Sampling steps',
  guidance_scale: 'Guidance scale',
  cfg_scale: 'Guidance scale',
  style: 'Style',
  watermark: 'Add watermark',
  prompt_extend: 'Prompt enhancement',
  enhance_prompt: 'Prompt enhancement',
  camera_fixed: 'Fixed camera',
  fps: 'Frame rate',
  motion_strength: 'Motion strength',
}

const VALUE_LABEL_KEYS: Record<string, string> = {
  adaptive: 'Match the reference',
  auto: 'Auto',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'Extra high',
  max: 'Highest',
  standard: 'Standard',
  std: 'Standard',
  hd: 'HD',
  pro: 'Professional',
  opaque: 'Opaque',
  transparent: 'Transparent',
}

const RESERVED_CUSTOM_KEYS = new Set([
  'model',
  'prompt',
  'stream',
  'callback_url',
  'vendorBody',
  'native',
  'custom_params',
  'group',
  'image',
  'images',
  'input_reference',
  'reference_images',
  'reference_video',
  'last_frame',
  'mask',
])

export function parameterLabel(field: MediaParameter, t: TFunction): string {
  const custom = field.label?.trim()
  if (custom) return custom
  const key = PARAMETER_LABEL_KEYS[field.name]
  return key ? t(key) : field.name
}

/** What a choice is called on its button. */
export function optionLabel(
  field: MediaParameter,
  value: string,
  t: TFunction
): string {
  const label = field.labels?.[value]
  if (label) return label
  const key = VALUE_LABEL_KEYS[value.toLowerCase()]
  if (key) return t(key)
  // Vendors spell tiers their own way: 720P, 720p, 2k, 2K.
  if (/^\d+p$/i.test(value)) return value.toLowerCase()
  if (/^[\d.]+k$/i.test(value)) return value.toUpperCase()
  if (field.name === 'speed') return `${value}×`
  if (field.name === 'seconds' || field.name === 'duration') {
    return t('{{count}} s', { count: Number(value) })
  }
  return value
}

/** Width divided by height of "16:9", "1024x1536" or "1024*1536". */
export function parseRatio(value: string | undefined): number | undefined {
  const match = /^(\d+(?:\.\d+)?)\s*[:x*×]\s*(\d+(?:\.\d+)?)$/i.exec(value ?? '')
  if (!match) return undefined
  const ratio = Number(match[1]) / Number(match[2])
  return Number.isFinite(ratio) && ratio > 0 ? ratio : undefined
}

/** The shape a result will have, for the tile that waits for it. */
export function expectedRatio(
  values: Record<string, unknown>,
  fallback: number
): number {
  for (const name of ['aspect_ratio', 'ratio', 'size']) {
    const value = values[name]
    const ratio = typeof value === 'string' ? parseRatio(value) : undefined
    if (ratio) return ratio
  }
  return fallback
}

/** A choice the viewer made, or the one the model starts from. */
export function parameterValue(
  field: MediaParameter,
  params: Record<string, string>
): string {
  return (
    params[field.name] ??
    (field.default === undefined ? '' : String(field.default))
  )
}

export function validateParameterValue(
  field: MediaParameter,
  raw: string | undefined,
  t: TFunction
): string | undefined {
  if (raw === undefined || !raw.trim()) return undefined
  const label = parameterLabel(field, t)
  if (field.type === 'number' || field.type === 'integer') {
    const num = Number(raw)
    if (!Number.isFinite(num)) {
      return t('{{name}} must be a valid number', { name: label })
    }
    if (field.type === 'integer' && !Number.isInteger(num)) {
      return t('{{name}} must be a whole number', { name: label })
    }
    const min = field.minimum
    const max = field.maximum
    if (min !== undefined && max !== undefined && (num < min || num > max)) {
      return t('{{name}} must be between {{min}} and {{max}}', {
        name: label,
        min,
        max,
      })
    }
    if (min !== undefined && num < min) {
      return t('{{name}} must be at least {{min}}', { name: label, min })
    }
    if (max !== undefined && num > max) {
      return t('{{name}} must be at most {{max}}', { name: label, max })
    }
    return undefined
  }
  if (field.type === 'enum') {
    const values = field.values ?? []
    if (values.length > 0 && !values.includes(raw) && !field.allow_custom) {
      return t('Choose a valid value for {{name}}', { name: label })
    }
    return undefined
  }
  if (field.type === 'boolean' && raw !== 'true' && raw !== 'false') {
    return t('Choose a valid value for {{name}}', { name: label })
  }
  return undefined
}

export function buildParameterPayload(
  fields: MediaParameter[],
  params: Record<string, string>,
  t: TFunction
): {
  values: Record<string, string | number | boolean>
  errors: Record<string, string>
} {
  const values: Record<string, string | number | boolean> = {}
  const errors: Record<string, string> = {}
  for (const field of fields) {
    const raw = parameterValue(field, params)
    const error = validateParameterValue(field, raw, t)
    if (error) {
      errors[field.name] = error
      continue
    }
    if (!raw.trim()) continue
    if (field.type === 'number' || field.type === 'integer') {
      values[field.name] = Number(raw)
    } else if (field.type === 'boolean') {
      values[field.name] = raw === 'true'
    } else {
      values[field.name] = raw
    }
  }
  if (
    values.background === 'transparent' &&
    values.output_format === 'jpeg'
  ) {
    errors.output_format = t('A transparent background needs PNG or WebP.')
  }
  return { values, errors }
}

export function validateCustomParamsJson(
  raw: string,
  t: TFunction
): {
  value?: Record<string, unknown>
  error?: string
} {
  const text = raw.trim()
  if (!text) return {}
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return {
      error: t(
        'Custom parameters are not valid JSON. Check the brackets, quotes and commas.'
      ),
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      error: t('Custom parameters must be a JSON object of key-value pairs.'),
    }
  }
  const keys = Object.keys(parsed)
  const reserved = keys.filter((key) => RESERVED_CUSTOM_KEYS.has(key))
  if (reserved.length) {
    return {
      error: t('Custom parameters cannot contain reserved fields: {{fields}}', {
        fields: reserved.join(', '),
      }),
    }
  }
  return { value: parsed as Record<string, unknown> }
}

/** Drops choices another model does not offer, and keeps the rest. */
export function keepValidParams(
  fields: MediaParameter[],
  params: Record<string, string>,
  t: TFunction
): Record<string, string> {
  return Object.fromEntries(
    fields.flatMap((field) => {
      const value = params[field.name]
      return value !== undefined && !validateParameterValue(field, value, t)
        ? [[field.name, value]]
        : []
    })
  )
}
