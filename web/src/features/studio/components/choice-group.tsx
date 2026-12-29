import type { ReactNode } from 'react'

import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'

export type Choice = {
  value: string
  label: ReactNode
  /** Read out instead of a label that is not plain text. */
  name?: string
}

/** One choice out of a few, all visible: a click sets it. */
export function ChoiceGroup(props: {
  label: string
  value: string
  choices: Choice[]
  disabled?: boolean
  invalid?: boolean
  describedBy?: string
  className?: string
  itemClassName?: string
  onChange: (value: string) => void
}) {
  return (
    <ToggleGroup
      aria-label={props.label}
      aria-invalid={props.invalid || undefined}
      aria-describedby={props.describedBy}
      variant='outline'
      size='sm'
      spacing={1.5}
      disabled={props.disabled}
      value={[props.value]}
      className={cn('w-full flex-wrap', props.className)}
      onValueChange={(value) => {
        // Clicking the active choice again keeps it.
        const next = value.at(-1)
        if (next !== undefined) props.onChange(next)
      }}
    >
      {props.choices.map((choice) => (
        <ToggleGroupItem
          key={choice.value}
          value={choice.value}
          aria-label={choice.name}
          className={cn(
            'aria-pressed:border-primary aria-pressed:bg-primary/15 aria-pressed:text-foreground text-muted-foreground font-normal aria-pressed:font-medium',
            props.itemClassName
          )}
        >
          {choice.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
