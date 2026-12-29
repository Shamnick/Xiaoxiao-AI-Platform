import { useTranslation } from 'react-i18next'

import type { Medium } from '../api'
import { MODES, useModeLabel } from '../hooks/use-mode-label'
import type { ModeName, StudioMode } from '../modes'
import { ChoiceGroup } from './choice-group'

export function ModePicker(props: {
  medium: Medium
  modes: StudioMode[]
  value: ModeName
  onChange: (mode: ModeName) => void
}) {
  const { t } = useTranslation()
  const labelOf = useModeLabel()
  if (props.modes.length < 2) return null
  const hintKey =
    props.medium === 'video' ? MODES[props.value].hintKey : undefined
  return (
    <div className='grid gap-2'>
      <span className='text-sm font-medium'>{t('Generation mode')}</span>
      <ChoiceGroup
        label={t('Generation mode')}
        value={props.value}
        choices={props.modes.map((mode) => {
          const Icon = MODES[mode.name].icon
          const label = labelOf(mode.name, props.medium)
          return {
            value: mode.name,
            name: label,
            label: (
              <>
                <Icon aria-hidden='true' />
                {label}
              </>
            ),
          }
        })}
        onChange={(value) => {
          const mode = props.modes.find((item) => item.name === value)
          if (mode) props.onChange(mode.name)
        }}
      />
      {hintKey && <p className='text-muted-foreground text-xs'>{t(hintKey)}</p>}
    </div>
  )
}
