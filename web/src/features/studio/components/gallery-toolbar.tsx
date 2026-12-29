import {
  Download,
  LayoutGrid,
  Rows3,
  Search,
  Settings2,
  Star,
  Trash2,
  X,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'

import type { GalleryFilter, GalleryView } from '../gallery-view'
import { ChoiceGroup } from './choice-group'

export function GalleryToolbar(props: {
  models: string[]
  filter: GalleryFilter
  view: GalleryView
  onFilter: (filter: GalleryFilter) => void
  onView: (view: GalleryView) => void
}) {
  const { t } = useTranslation()
  const { filter, view } = props
  const change = (next: Partial<GalleryFilter>) =>
    props.onFilter({ ...filter, ...next })
  const show = (next: Partial<GalleryView>) =>
    props.onView({ ...view, ...next })
  return (
    <div className='flex flex-wrap items-center gap-2'>
      <ChoiceGroup
        className='w-auto'
        label={t('Type of work')}
        value={filter.medium}
        choices={[
          { value: 'all', label: t('All') },
          { value: 'image', label: t('Image') },
          { value: 'video', label: t('Video') },
          { value: 'audio', label: t('Voice') },
        ]}
        onChange={(medium) =>
          change({ medium: medium as GalleryFilter['medium'] })
        }
      />
      <Button
        type='button'
        size='sm'
        variant={filter.favorites ? 'default' : 'outline'}
        aria-pressed={filter.favorites}
        onClick={() => change({ favorites: !filter.favorites })}
      >
        <Star aria-hidden='true' /> {t('Favorites')}
      </Button>
      <div className='ms-auto flex min-w-0 flex-1 basis-60 items-center justify-end gap-2'>
        <div className='relative min-w-0 flex-1 sm:max-w-56'>
          <Search
            aria-hidden='true'
            className='text-muted-foreground absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2'
          />
          <Input
            type='search'
            className='h-8 pl-8'
            aria-label={t('Search works')}
            placeholder={t('Search works')}
            value={filter.query}
            onChange={(event) => change({ query: event.target.value })}
          />
        </div>
        {props.models.length > 1 && (
          <NativeSelect
            size='sm'
            className='max-w-40'
            aria-label={t('Filter by model')}
            value={filter.model}
            onChange={(event) => change({ model: event.target.value })}
          >
            <NativeSelectOption value=''>{t('All models')}</NativeSelectOption>
            {props.models.map((name) => (
              <NativeSelectOption key={name} value={name}>
                {name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
        <Popover>
          <PopoverTrigger
            render={
              <Button
                type='button'
                size='icon-sm'
                variant='outline'
                aria-label={t('View settings')}
              />
            }
          >
            <Settings2 aria-hidden='true' />
          </PopoverTrigger>
          <PopoverContent
            align='end'
            aria-label={t('View settings')}
            className='grid w-72 gap-4'
          >
            <div className='grid gap-2'>
              <span className='text-sm font-medium'>{t('Layout')}</span>
              <ChoiceGroup
                label={t('Layout')}
                value={view.layout}
                choices={[
                  {
                    value: 'rows',
                    name: t('Original shape'),
                    label: (
                      <>
                        <Rows3 aria-hidden='true' /> {t('Original shape')}
                      </>
                    ),
                  },
                  {
                    value: 'grid',
                    name: t('Even grid'),
                    label: (
                      <>
                        <LayoutGrid aria-hidden='true' /> {t('Even grid')}
                      </>
                    ),
                  },
                ]}
                onChange={(layout) =>
                  show({ layout: layout as GalleryView['layout'] })
                }
              />
            </div>
            <div className='grid gap-2'>
              <span className='text-sm font-medium'>{t('Preview size')}</span>
              <ChoiceGroup
                label={t('Preview size')}
                value={view.size}
                choices={[
                  { value: 's', label: t('Small') },
                  { value: 'm', label: t('Medium') },
                  { value: 'l', label: t('Large') },
                ]}
                onChange={(size) => show({ size: size as GalleryView['size'] })}
              />
            </div>
            <div className='grid gap-2'>
              <span className='text-sm font-medium'>{t('Group by')}</span>
              <ChoiceGroup
                label={t('Group by')}
                value={view.group}
                choices={[
                  { value: 'date', label: t('Date') },
                  { value: 'model', label: t('Model') },
                  { value: 'batch', label: t('Generation') },
                ]}
                onChange={(group) =>
                  show({ group: group as GalleryView['group'] })
                }
              />
            </div>
          </PopoverContent>
        </Popover>
      </div>
    </div>
  )
}

/** Appears while works are selected and acts on all of them. */
export function SelectionBar(props: {
  count: number
  allSelected: boolean
  allFavorite: boolean
  downloadable: number
  onSelectAll: () => void
  onClear: () => void
  onFavorite: () => void
  onDownload: () => void
  onDelete: () => void
}) {
  const { t } = useTranslation()
  return (
    <div
      role='toolbar'
      aria-label={t('Selected works')}
      className='bg-popover sticky bottom-4 z-20 mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-1.5 rounded-2xl border p-2 shadow-lg'
    >
      <span role='status' className='px-2 text-sm tabular-nums'>
        {t('{{count}} selected', { count: props.count })}
      </span>
      {!props.allSelected && (
        <Button
          type='button'
          size='sm'
          variant='ghost'
          onClick={props.onSelectAll}
        >
          {t('Select all')}
        </Button>
      )}
      <Button
        type='button'
        size='sm'
        variant='ghost'
        onClick={props.onFavorite}
      >
        <Star aria-hidden='true' />
        {props.allFavorite ? t('Remove from favorites') : t('Favorite')}
      </Button>
      <Button
        type='button'
        size='sm'
        variant='ghost'
        disabled={props.downloadable === 0}
        onClick={props.onDownload}
      >
        <Download aria-hidden='true' /> {t('Download')}
      </Button>
      <Button
        type='button'
        size='sm'
        variant='destructive'
        onClick={props.onDelete}
      >
        <Trash2 aria-hidden='true' /> {t('Delete')}
      </Button>
      <Button
        type='button'
        size='icon-sm'
        variant='ghost'
        aria-label={t('Clear selection')}
        onClick={props.onClear}
      >
        <X aria-hidden='true' />
      </Button>
    </div>
  )
}
