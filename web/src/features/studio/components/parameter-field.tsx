import { Shuffle } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Slider } from '@/components/ui/slider'
import { Textarea } from '@/components/ui/textarea'

import type { MediaParameter } from '../api'
import { optionLabel, parameterLabel, parseRatio } from '../params'
import { ChoiceGroup, type Choice } from './choice-group'

const AUTO = '__auto__'
const CUSTOM = '__custom__'
const SHOWN_CHOICES = 12
const COMMON_SECONDS = [4, 5, 6, 8, 10, 15, 20, 30, 45, 60]
const RESULT_COUNTS = [1, 2, 3, 4, 6, 8, 10]
const LARGEST_SEED = 2147483647

/** A small picture of the shape next to its name. */
function RatioLabel(props: { ratio: number; children: ReactNode }) {
  const width = Math.min(16, 16 * props.ratio)
  return (
    <span className='flex items-center gap-1.5'>
      <span aria-hidden='true' className='grid size-4 place-items-center'>
        <span
          className='rounded-[2px] border-[1.5px] border-current'
          style={{ width, height: Math.max(4, width / props.ratio) }}
        />
      </span>
      {props.children}
    </span>
  )
}

function rangeOf(field: MediaParameter) {
  if (field.name === 'n') return undefined
  const { minimum = 0, maximum } = field
  return maximum !== undefined && maximum - minimum <= 200
    ? { minimum, maximum }
    : undefined
}

/** Values between whole numbers, such as a speaking speed of 0.9. */
function isFine(field: MediaParameter): boolean {
  return field.type === 'number' && (field.step ?? 1) < 1
}

function presetsOf(field: MediaParameter): number[] {
  if (field.name === 'n') {
    // Every result is charged, so large batches are not one click away.
    return RESULT_COUNTS.filter((count) => count <= (field.maximum ?? 1))
  }
  const range = rangeOf(field)
  if (!range) return []
  const { minimum, maximum } = range
  if (field.name === 'seconds' || field.name === 'duration') {
    const common = COMMON_SECONDS.filter(
      (value) => value > minimum && value < maximum
    )
    return [minimum, ...common, maximum]
  }
  if (maximum - minimum < 10 && !isFine(field)) {
    return Array.from({ length: maximum - minimum + 1 }, (_, i) => minimum + i)
  }
  return []
}

export function ParameterField(props: {
  idPrefix: string
  field: MediaParameter
  value: string
  error?: string
  disabled?: boolean
  onChange: (value: string) => void
}) {
  const { t } = useTranslation()
  const { field, value } = props
  const [expanded, setExpanded] = useState(false)
  const values = field.values ?? []
  const isChoice = field.type === 'enum' || (field.type === 'number' && values.length > 0)
  const [custom, setCustom] = useState(
    Boolean(field.allow_custom && value && !values.includes(value))
  )
  const label = parameterLabel(field, t)
  const inputId = `${props.idPrefix}-${field.name}`
  const errorId = `${inputId}-error`
  const helpId = `${inputId}-help`
  const describedBy =
    [props.error && errorId, field.help && helpId].filter(Boolean).join(' ') ||
    undefined
  const automatic: Choice[] =
    field.default === undefined ? [{ value: AUTO, label: t('Auto') }] : []
  const group = {
    label,
    disabled: props.disabled,
    invalid: Boolean(props.error),
    describedBy,
  }
  const input = {
    id: inputId,
    value,
    disabled: props.disabled,
    'aria-invalid': props.error ? true : undefined,
    'aria-describedby': describedBy,
  }

  // Choices and sliders carry the name themselves.
  const labelsInput =
    !isChoice &&
    field.type !== 'boolean' &&
    field.name !== 'n' &&
    (field.type === 'text' || !rangeOf(field))

  let control: ReactNode
  let summary: ReactNode
  if (isChoice) {
    const collapsed = !expanded && values.length > SHOWN_CHOICES + 2
    const shown = collapsed ? values.slice(0, SHOWN_CHOICES) : values
    if (collapsed && value && values.includes(value) && !shown.includes(value)) {
      shown.push(value)
    }
    const choices = shown.map((item): Choice => {
      const text = optionLabel(field, item, t)
      const ratio = parseRatio(item)
      if (!ratio) return { value: item, label: text }
      const name = text.replaceAll('*', '×').replace(/(\d)x(\d)/i, '$1×$2')
      return {
        value: item,
        name,
        label: <RatioLabel ratio={ratio}>{name}</RatioLabel>,
      }
    })
    let current = value || AUTO
    if (custom) current = CUSTOM
    control = (
      <>
        <ChoiceGroup
          {...group}
          value={current}
          choices={[
            ...automatic,
            ...choices,
            ...(field.allow_custom
              ? [{ value: CUSTOM, label: t('Custom') }]
              : []),
          ]}
          onChange={(next) => {
            setCustom(next === CUSTOM)
            props.onChange(next === AUTO || next === CUSTOM ? '' : next)
          }}
        />
        {values.length > shown.length && (
          <Button
            type='button'
            variant='link'
            size='xs'
            className='w-fit px-0'
            onClick={() => setExpanded(true)}
          >
            {t('Show all {{count}}', { count: values.length })}
          </Button>
        )}
        {custom && (
          <Input
            {...input}
            type='text'
            aria-label={t('Custom value for {{name}}', { name: label })}
            placeholder={t('Custom value for {{name}}', { name: label })}
            onChange={(event) => props.onChange(event.target.value)}
          />
        )}
      </>
    )
  } else if (field.type === 'boolean') {
    control = (
      <ChoiceGroup
        {...group}
        value={value || AUTO}
        choices={[
          ...automatic,
          { value: 'true', label: t('On') },
          { value: 'false', label: t('Off') },
        ]}
        onChange={(next) => props.onChange(next === AUTO ? '' : next)}
      />
    )
  } else if (field.type === 'number' || field.type === 'integer') {
    const range = rangeOf(field)
    const presets = presetsOf(field)
    const isSeconds = field.name === 'seconds' || field.name === 'duration'
    if (range && value) {
      summary = isSeconds
        ? t('{{count}} s', { count: Number(value) })
        : value
    }
    control = (
      <>
        {range && (range.maximum - range.minimum >= 10 || isFine(field)) && (
          <Slider
            aria-label={label}
            className='py-1.5'
            min={range.minimum}
            max={range.maximum}
            step={field.step ?? 1}
            disabled={props.disabled}
            value={[value ? Number(value) : range.minimum]}
            onValueChange={(next) =>
              props.onChange(String(Array.isArray(next) ? next[0] : next))
            }
          />
        )}
        {presets.length > 0 && (
          <ChoiceGroup
            {...group}
            value={value || (field.name === 'n' ? '1' : AUTO)}
            choices={[
              ...(field.name === 'n' ? [] : automatic),
              ...presets.map((preset) => ({
                value: String(preset),
                label: isSeconds
                  ? t('{{count}} s', { count: preset })
                  : String(preset),
              })),
            ]}
            onChange={(next) => props.onChange(next === AUTO ? '' : next)}
          />
        )}
        {!range && field.name !== 'n' && (
          <div className='flex gap-2'>
            <Input
              {...input}
              type='number'
              min={field.minimum}
              max={field.maximum}
              step={field.step ?? (field.type === 'integer' ? 1 : 'any')}
              placeholder={t('Auto')}
              onChange={(event) => props.onChange(event.target.value)}
            />
            {field.name === 'seed' && (
              <Button
                type='button'
                variant='outline'
                size='icon'
                aria-label={t('Random seed')}
                disabled={props.disabled}
                onClick={() => {
                  const limit = Math.min(
                    field.maximum ?? LARGEST_SEED,
                    LARGEST_SEED
                  )
                  props.onChange(String(Math.floor(Math.random() * limit)))
                }}
              >
                <Shuffle aria-hidden='true' />
              </Button>
            )}
          </div>
        )}
      </>
    )
  } else {
    control = (
      <Textarea
        {...input}
        rows={2}
        placeholder={
          field.name === 'negative_prompt'
            ? t('Describe what to avoid')
            : undefined
        }
        onChange={(event) => props.onChange(event.target.value)}
      />
    )
  }

  return (
    <div className='grid min-w-0 gap-2'>
      <div className='flex items-baseline justify-between gap-2 text-sm'>
        {labelsInput ? (
          <label htmlFor={inputId} className='font-medium'>
            {label}
          </label>
        ) : (
          <span className='font-medium'>{label}</span>
        )}
        {summary && (
          <output className='text-muted-foreground tabular-nums'>
            {summary}
          </output>
        )}
      </div>
      {control}
      {field.help && (
        <p id={helpId} className='text-muted-foreground text-xs'>
          {field.help}
        </p>
      )}
      {props.error && (
        <p id={errorId} className='text-destructive text-xs'>
          {props.error}
        </p>
      )}
    </div>
  )
}
