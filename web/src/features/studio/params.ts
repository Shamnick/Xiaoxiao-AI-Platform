import type { TFunction } from 'i18next'

import type { MediaModel, MediaParameter } from './api'

export type AssetItem = {
  id: string
  kind: 'file' | 'url'
  file?: File
  url: string
  name: string
  size?: number
}

export type ModelDraft = {
  params: Record<string, string>
  customJson: string
  refImages: AssetItem[]
  lastFrame: AssetItem | null
  mask: AssetItem | null
  refVideo: AssetItem | null
  videoUrlText: string
}

export function createEmptyDraft(): ModelDraft {
  return {
    params: {},
    customJson: '',
    refImages: [],
    lastFrame: null,
    mask: null,
    refVideo: null,
    videoUrlText: '',
  }
}

// Translation keys, also registered in src/i18n/static-keys.ts.
const PARAMETER_LABEL_KEYS: Record<string, string> = {
  n: 'Number of images',
  size: 'Output size',
  quality: 'Image quality',
  response_format: 'Response format',
  seconds: 'Video duration (seconds)',
  duration: 'Video duration (seconds)',
  resolution: 'Video resolution',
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

export const CUSTOM_SELECT_VALUE = '__custom__'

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

export function optionDisplayText(field: MediaParameter, value: string) {
  const label = field.labels?.[value]
  return label && label !== value ? `${label} (${value})` : value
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
  model: MediaModel,
  params: Record<string, string>,
  t: TFunction
): {
  values: Record<string, string | number | boolean>
  errors: Record<string, string>
} {
  const values: Record<string, string | number | boolean> = {}
  const errors: Record<string, string> = {}
  for (const field of model.parameters ?? []) {
    const raw = params[field.name]
    const error = validateParameterValue(field, raw, t)
    if (error) {
      errors[field.name] = error
      continue
    }
    if (raw === undefined || !raw.trim()) continue
    if (field.type === 'number' || field.type === 'integer') {
      values[field.name] = Number(raw)
    } else if (field.type === 'boolean') {
      values[field.name] = raw === 'true'
    } else {
      values[field.name] = raw
    }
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

export function countFilledParameters(
  fields: MediaParameter[],
  params: Record<string, string>
): number {
  return fields.filter((field) => {
    const value = params[field.name]
    return value !== undefined && value.trim() !== ''
  }).length
}
