import type { ReactNode } from 'react'

import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'

import type { MediaParameter } from './api'
import {
  CUSTOM_SELECT_VALUE,
  optionDisplayText,
  parameterLabel,
} from './params'

function enumSelectValue(
  field: MediaParameter,
  values: string[],
  value: string
): string {
  if (!field.allow_custom) return value
  if (value === '' || values.includes(value)) return value
  return CUSTOM_SELECT_VALUE
}

export function ParameterField({
  idPrefix,
  field,
  value,
  error,
  disabled,
  onChange,
}: {
  idPrefix: string
  field: MediaParameter
  value: string
  error?: string
  disabled?: boolean
  onChange: (value: string) => void
}) {
  const label = parameterLabel(field)
  const inputId = `${idPrefix}-${field.name}`
  const customId = `${inputId}-custom`
  const errorId = `${inputId}-error`
  const helpId = `${inputId}-help`
  const describedBy = error ? errorId : field.help ? helpId : undefined

  const values = field.values ?? []
  const hasPresets = field.type === 'enum' && values.length > 0
  const isPreset = hasPresets && values.includes(value)

  const defaultHint =
    field.type === 'boolean' && typeof field.default === 'boolean'
      ? `默认${field.default ? '开启' : '关闭'}`
      : undefined
  const helpText =
    [field.help?.trim(), defaultHint].filter(Boolean).join(' · ') || undefined

  let control: ReactNode
  if (hasPresets) {
    control = (
      <NativeSelect
        id={inputId}
        className='w-full'
        value={enumSelectValue(field, values, value)}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        onChange={(event) => {
          const next = event.target.value
          if (next === CUSTOM_SELECT_VALUE) {
            if (isPreset || value === '') onChange('')
            return
          }
          onChange(next)
        }}
      >
        <NativeSelectOption value=''>默认</NativeSelectOption>
        {values.map((item) => (
          <NativeSelectOption key={item} value={item}>
            {optionDisplayText(field, item)}
          </NativeSelectOption>
        ))}
        {field.allow_custom && (
          <NativeSelectOption value={CUSTOM_SELECT_VALUE}>
            自定义
          </NativeSelectOption>
        )}
      </NativeSelect>
    )
  } else if (field.type === 'boolean') {
    control = (
      <NativeSelect
        id={inputId}
        className='w-full'
        value={value}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value)}
      >
        <NativeSelectOption value=''>默认</NativeSelectOption>
        <NativeSelectOption value='true'>开启</NativeSelectOption>
        <NativeSelectOption value='false'>关闭</NativeSelectOption>
      </NativeSelect>
    )
  } else if (field.type === 'number' || field.type === 'integer') {
    control = (
      <Input
        id={inputId}
        type='number'
        min={field.minimum}
        max={field.maximum}
        step={field.step ?? (field.type === 'integer' ? 1 : 'any')}
        placeholder={
          field.default !== undefined ? String(field.default) : undefined
        }
        value={value}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value)}
      />
    )
  } else if (field.name === 'negative_prompt') {
    control = (
      <Textarea
        id={inputId}
        rows={3}
        value={value}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        placeholder='描述希望避免出现的内容'
        onChange={(event) => onChange(event.target.value)}
      />
    )
  } else {
    control = (
      <Input
        id={inputId}
        type='text'
        value={value}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value)}
      />
    )
  }

  return (
    <div className='grid min-w-0 gap-1.5'>
      <label htmlFor={inputId} className='text-sm font-medium'>
        {label}
      </label>
      {control}
      {hasPresets && field.allow_custom && (
        <div className='grid gap-1 pt-1'>
          <label
            htmlFor={customId}
            className='text-muted-foreground text-xs font-normal'
          >
            自定义{label}
          </label>
          <Input
            id={customId}
            type='text'
            value={isPreset ? '' : value}
            disabled={disabled}
            placeholder={
              field.name === 'size' ? '如 1536x1024' : `输入自定义${label}`
            }
            onChange={(event) => onChange(event.target.value)}
          />
        </div>
      )}
      {helpText && (
        <p id={helpId} className='text-muted-foreground text-xs'>
          {helpText}
        </p>
      )}
      {error && (
        <p id={errorId} className='text-destructive text-xs'>
          {error}
        </p>
      )}
    </div>
  )
}
