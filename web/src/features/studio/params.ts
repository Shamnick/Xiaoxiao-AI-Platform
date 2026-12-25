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

export const LOCAL_PARAMETER_LABELS: Record<string, string> = {
  n: '图片数量',
  size: '输出尺寸',
  quality: '图像质量',
  response_format: '返回格式',
  seconds: '视频时长（秒）',
  duration: '视频时长',
  resolution: '视频分辨率',
  aspect_ratio: '画面比例',
  ratio: '画面比例',
  negative_prompt: '反向提示词',
  seed: '随机种子',
  steps: '采样步数',
  guidance_scale: '引导强度',
  cfg_scale: '引导强度',
  style: '风格',
  watermark: '添加水印',
  prompt_extend: '提示词增强',
  enhance_prompt: '提示词增强',
  camera_fixed: '固定镜头',
  fps: '帧率',
  motion_strength: '运动幅度',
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

export function parameterLabel(field: MediaParameter): string {
  const custom = field.label?.trim()
  if (custom) return custom
  return LOCAL_PARAMETER_LABELS[field.name] ?? field.name
}

export function optionDisplayText(field: MediaParameter, value: string) {
  const label = field.labels?.[value]
  return label && label !== value ? `${label}（${value}）` : value
}

export function validateParameterValue(
  field: MediaParameter,
  raw: string | undefined
): string | undefined {
  if (raw === undefined || !raw.trim()) return undefined
  const label = parameterLabel(field)
  if (field.type === 'number' || field.type === 'integer') {
    const num = Number(raw)
    if (!Number.isFinite(num)) return `${label}需为有效数字`
    if (field.type === 'integer' && !Number.isInteger(num)) {
      return `${label}需为整数`
    }
    const min = field.minimum
    const max = field.maximum
    if (min !== undefined && max !== undefined && (num < min || num > max)) {
      return `${label}需在 ${min}–${max} 之间`
    }
    if (min !== undefined && num < min) return `${label}不能小于 ${min}`
    if (max !== undefined && num > max) return `${label}不能大于 ${max}`
    return undefined
  }
  if (field.type === 'enum') {
    const values = field.values ?? []
    if (values.length > 0 && !values.includes(raw) && !field.allow_custom) {
      return `请选择有效的${label}`
    }
    return undefined
  }
  if (field.type === 'boolean' && raw !== 'true' && raw !== 'false') {
    return `${label}取值无效`
  }
  return undefined
}

export function buildParameterPayload(
  model: MediaModel,
  params: Record<string, string>
): {
  values: Record<string, string | number | boolean>
  errors: Record<string, string>
} {
  const values: Record<string, string | number | boolean> = {}
  const errors: Record<string, string> = {}
  for (const field of model.parameters ?? []) {
    const raw = params[field.name]
    const error = validateParameterValue(field, raw)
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

export function validateCustomParamsJson(raw: string): {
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
      error: '自定义参数 JSON 格式不正确，请检查括号、引号和逗号后重试',
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { error: '自定义参数必须是 JSON 对象（键值对），不能是数组或基本值' }
  }
  const keys = Object.keys(parsed)
  const reserved = keys.filter((key) => RESERVED_CUSTOM_KEYS.has(key))
  if (reserved.length) {
    return {
      error: `自定义参数不能包含保留字段：${reserved.join('、')}`,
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
