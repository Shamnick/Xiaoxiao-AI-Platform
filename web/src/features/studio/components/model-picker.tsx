import { ChevronsUpDown } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { getLobeIcon } from '@/lib/lobe-icon'
import { resolveModelProvider } from '@/lib/model-provider'

import type { MediaModel, Medium } from '../api'
import { studioModes } from '../modes'
import { ChoiceGroup } from './choice-group'

const EVERY_VENDOR = '__all__'

type Vendor = { name: string; icon: string; models: MediaModel[] }

function groupByVendor(models: MediaModel[], other: string): Vendor[] {
  const vendors = new Map<string, Vendor>()
  for (const model of models) {
    const provider = resolveModelProvider(model.name)
    const name = provider?.label ?? provider?.name ?? other
    const vendor = vendors.get(name) ?? {
      name,
      icon: provider?.icon ?? '',
      models: [],
    }
    vendor.models.push(model)
    vendors.set(name, vendor)
  }
  return [...vendors.values()].sort(
    (left, right) => right.models.length - left.models.length
  )
}

/** The facts that tell models apart: highest resolution, length, references. */
function useModelFacts() {
  const { t } = useTranslation()
  return (model: MediaModel, medium: Medium): string[] => {
    const facts: string[] = []
    const find = (...names: string[]) =>
      model.parameters.find((field) => names.includes(field.name))
    const resolution = find('resolution')?.values?.at(-1)
    if (resolution) facts.push(resolution.toUpperCase())
    const seconds = find('seconds', 'duration')
    const longest = seconds?.maximum ?? seconds?.values?.at(-1)
    if (longest !== undefined) {
      facts.push(t('up to {{count}} s', { count: Number(longest) }))
    }
    if (find('audio', 'generate_audio')) facts.push(t('Sound'))
    if (medium !== 'audio' && studioModes(model, medium).length > 1) {
      facts.push(
        medium === 'image' ? t('Edits images') : t('Image to video')
      )
    }
    return facts
  }
}

export function ModelPicker(props: {
  id: string
  medium: Medium
  models: MediaModel[]
  value?: MediaModel
  placeholder: string
  disabled?: boolean
  onChange: (model: MediaModel) => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [vendor, setVendor] = useState(EVERY_VENDOR)
  const factsOf = useModelFacts()
  const vendors = groupByVendor(props.models, t('Other'))
  const shown = vendors.filter(
    (item) => vendor === EVERY_VENDOR || item.name === vendor
  )
  const selected = props.value
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            id={props.id}
            type='button'
            variant='outline'
            role='combobox'
            aria-expanded={open}
            disabled={props.disabled}
            className='h-auto min-h-10 w-full justify-between gap-3 px-3 py-2 font-normal'
          />
        }
      >
        {selected ? (
          <span className='flex min-w-0 items-center gap-2.5'>
            {getLobeIcon(resolveModelProvider(selected.name)?.icon, 20)}
            <span className='truncate font-medium'>{selected.name}</span>
          </span>
        ) : (
          <span className='text-muted-foreground'>{props.placeholder}</span>
        )}
        <ChevronsUpDown aria-hidden='true' className='opacity-50' />
      </PopoverTrigger>
      <PopoverContent
        align='start'
        className='w-[min(30rem,calc(100vw-2rem))] p-0'
      >
        <Command>
          <CommandInput placeholder={t('Search models')} />
          {vendors.length > 1 && (
            <ChoiceGroup
              label={t('Vendor')}
              value={vendor}
              className='no-scrollbar flex-nowrap overflow-x-auto border-b px-1 py-2'
              choices={[
                { value: EVERY_VENDOR, label: t('All') },
                ...vendors.map((item) => ({
                  value: item.name,
                  name: item.name,
                  label: (
                    <>
                      {getLobeIcon(item.icon, 14)}
                      {item.name}
                    </>
                  ),
                })),
              ]}
              onChange={setVendor}
            />
          )}
          <CommandList className='max-h-[min(24rem,50vh)]'>
            <CommandEmpty>{t('No models found')}</CommandEmpty>
            {shown.map((item) => (
              <CommandGroup key={item.name} heading={item.name}>
                {item.models.map((model) => (
                  <CommandItem
                    key={model.name}
                    value={`${item.name} ${model.name}`}
                    data-checked={model.name === selected?.name}
                    onSelect={() => {
                      props.onChange(model)
                      setOpen(false)
                    }}
                  >
                    {getLobeIcon(item.icon, 18)}
                    <span className='grid min-w-0 gap-1'>
                      <span className='truncate'>{model.name}</span>
                      <span className='flex flex-wrap gap-1'>
                        {factsOf(model, props.medium).map((fact) => (
                          <Badge
                            key={fact}
                            variant='secondary'
                            className='h-4 px-1.5 text-[10px] font-normal'
                          >
                            {fact}
                          </Badge>
                        ))}
                      </span>
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
