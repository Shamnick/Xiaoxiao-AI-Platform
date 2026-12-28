import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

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
  const { t } = useTranslation()
  const label = parameterLabel(field, t)
  const inputId = `${idPrefix}-${field.name}`
  const customId = `${inputId}-custom`
  const errorId = `${inputId}-error`
  const helpId = `${inputId}-help`
  let describedBy: string | undefined
  if (error) describedBy = errorId
  else if (field.help) describedBy = helpId

  const values = field.values ?? []
  const hasPresets = field.type === 'enum' && values.length > 0
  const isPreset = hasPresets && values.includes(value)

  let defaultHint: string | undefined
  if (field.type === 'boolean' && typeof field.default === 'boolean') {
    defaultHint = field.default ? t('On by default') : t('Off by default')
  }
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
        <NativeSelectOption value=''>{t('Default')}</NativeSelectOption>
        {values.map((item) => (
          <NativeSelectOption key={item} value={item}>
            {optionDisplayText(field, item)}
          </NativeSelectOption>
        ))}
        {field.allow_custom && (
          <NativeSelectOption value={CUSTOM_SELECT_VALUE}>
            {t('Custom')}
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
        <NativeSelectOption value=''>{t('Default')}</NativeSelectOption>
        <NativeSelectOption value='true'>{t('On')}</NativeSelectOption>
        <NativeSelectOption value='false'>{t('Off')}</NativeSelectOption>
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
        placeholder={t('Describe what to avoid')}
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
            {t('Custom value for {{name}}', { name: label })}
          </label>
          <Input
            id={customId}
            type='text'
            value={isPreset ? '' : value}
            disabled={disabled}
            placeholder={
              field.name === 'size' ? t('e.g. 1536x1024') : undefined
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
