import { ChevronDown, Images, SearchX } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmDialog } from '@/components/confirm-dialog'
import { EmptyState } from '@/components/empty-state'
import { LoadingState } from '@/components/loading-state'
import { Button } from '@/components/ui/button'
import { toIntlLocale } from '@/i18n/languages'
import { getLobeIcon } from '@/lib/lobe-icon'
import { resolveModelProvider } from '@/lib/model-provider'
import { cn } from '@/lib/utils'

import {
  dayLabel,
  filterWorks,
  groupWorks,
  NO_FILTER,
  readGalleryView,
  saveGalleryView,
  type GalleryFilter,
  type GalleryView,
  type WorkGroup,
} from '../gallery-view'
import type { WorkActions } from '../hooks/use-work-actions'
import { justifyRows } from '../layout'
import { downloadWork } from '../work-files'
import { useWorkStore, type Work } from '../work-store'
import { GalleryToolbar, SelectionBar } from './gallery-toolbar'
import { WorkTile } from './work-tile'
import { WorkViewer } from './work-viewer'

const TILE_SIZE = { s: 130, m: 210, l: 320 }
const GAP = 8
const PAGE = 60
// Used until the page is measured, and where it cannot be.
const FALLBACK_WIDTH = 960

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(FALLBACK_WIDTH)
  useEffect(() => {
    const element = ref.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver((entries) => {
      const next = Math.floor(entries.at(-1)?.contentRect.width ?? 0)
      if (next > 0) setWidth(next)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return { ref, width }
}

/** Rows of tiles: their true shapes side by side, or equal squares. */
function tileRows(works: Work[], width: number, view: GalleryView) {
  const target = Math.min(TILE_SIZE[view.size], width * 0.6)
  if (view.layout === 'rows') {
    return justifyRows(
      works.map((work) => work.ratio),
      width,
      target,
      GAP
    )
  }
  const columns = Math.max(2, Math.round((width + GAP) / (target + GAP)))
  const side = (width - GAP * (columns - 1)) / columns
  return Array.from({ length: Math.ceil(works.length / columns) }, (_, row) => ({
    height: side,
    widths: works
      .slice(row * columns, (row + 1) * columns)
      .map(() => side),
  }))
}

function GroupTitle(props: { group: WorkGroup; by: GalleryView['group'] }) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n?.resolvedLanguage || i18n?.language)
  const [first] = props.group.works
  if (props.by === 'model') {
    return (
      <>
        {getLobeIcon(resolveModelProvider(first.model)?.icon, 18)}
        <span className='truncate'>{first.model}</span>
      </>
    )
  }
  if (props.by === 'batch') return <span className='truncate'>{first.prompt}</span>
  return <span>{dayLabel(first.createdAt, locale, t)}</span>
}

export function Gallery(props: {
  filter: GalleryFilter
  onFilter: (filter: GalleryFilter) => void
  actions: WorkActions
}) {
  const { t } = useTranslation()
  const { filter } = props
  const works = useWorkStore((state) => state.works)
  const loaded = useWorkStore((state) => state.loaded)
  const remove = useWorkStore((state) => state.remove)
  const setFavorite = useWorkStore((state) => state.setFavorite)
  const [view, setView] = useState(readGalleryView)
  const [limit, setLimit] = useState(PAGE)
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set())
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [anchor, setAnchor] = useState<string>()
  const [openId, setOpenId] = useState<string>()
  const [deleting, setDeleting] = useState<string[]>([])
  const { ref, width } = useWidth()

  const matching = filterWorks(works, filter)
  const groups = groupWorks(matching, view.group)
  // Works in the order they are shown, closed groups left out.
  const listed = groups.flatMap((group) =>
    closed.has(group.key) ? [] : group.works
  )
  const shown = new Set(listed.slice(0, limit))
  const chosen = matching.filter((work) => selected.has(work.id))
  const openIndex = listed.findIndex((work) => work.id === openId)
  const opened = listed[openIndex]

  function select(id: string, range: boolean) {
    const next = new Set(selected)
    const from = listed.findIndex((work) => work.id === anchor)
    const to = listed.findIndex((work) => work.id === id)
    if (range && from >= 0) {
      for (const work of listed.slice(Math.min(from, to), Math.max(from, to) + 1)) {
        next.add(work.id)
      }
    } else if (!next.delete(id)) {
      next.add(id)
    }
    setAnchor(id)
    setSelected(next)
  }

  function toggleGroup(key: string) {
    const next = new Set(closed)
    if (!next.delete(key)) next.add(key)
    setClosed(next)
  }

  function confirmDelete() {
    if (opened && deleting.includes(opened.id)) {
      setOpenId((listed[openIndex + 1] ?? listed[openIndex - 1])?.id)
    }
    remove(deleting)
    setSelected(new Set())
    setDeleting([])
  }

  async function downloadChosen() {
    for (const work of chosen) {
      if (work.status === 'done') await downloadWork(work)
    }
  }

  const running = works.some(
    (work) => deleting.includes(work.id) && work.status === 'running'
  )
  const neighbour = (step: number) => {
    const work = listed[openIndex + step]
    return work ? () => setOpenId(work.id) : undefined
  }

  let empty: React.ReactNode
  if (!loaded) {
    empty = <LoadingState />
  } else if (works.length === 0) {
    empty = (
      <EmptyState
        bordered
        icon={Images}
        title={t('No works yet')}
        description={t('Finished work appears here for preview and download.')}
      />
    )
  } else if (matching.length === 0) {
    empty = (
      <EmptyState
        bordered
        icon={SearchX}
        title={t('No works match these filters')}
        action={
          <Button
            type='button'
            variant='outline'
            size='sm'
            onClick={() => props.onFilter(NO_FILTER)}
          >
            {t('Clear filters')}
          </Button>
        }
      />
    )
  }

  return (
    <div ref={ref} className='grid min-w-0 content-start gap-4'>
      {works.length > 0 && (
        <GalleryToolbar
          models={[...new Set(works.map((work) => work.model))].sort()}
          filter={filter}
          view={view}
          onFilter={(next) => {
            props.onFilter(next)
            setSelected(new Set())
            setLimit(PAGE)
          }}
          onView={(next) => {
            setView(next)
            saveGalleryView(next)
          }}
        />
      )}
      {empty}
      {groups.map((group) => {
        const open = !closed.has(group.key)
        const visible = group.works.filter((work) => shown.has(work))
        // The rest waits behind the button that shows more.
        if (open && visible.length === 0) return null
        const rows = open ? tileRows(visible, width, view) : []
        let index = 0
        return (
          <section key={group.key} className='grid min-w-0 gap-2'>
            <h3>
              <button
                type='button'
                aria-expanded={open}
                className='focus-visible:ring-ring flex max-w-full items-center gap-2 rounded-md py-1 text-sm font-medium outline-none focus-visible:ring-2'
                onClick={() => toggleGroup(group.key)}
              >
                <ChevronDown
                  aria-hidden='true'
                  className={cn(
                    'text-muted-foreground size-4 shrink-0 transition-transform',
                    !open && '-rotate-90'
                  )}
                />
                <GroupTitle group={group} by={view.group} />
                <span className='text-muted-foreground font-normal tabular-nums'>
                  ({group.works.length})
                </span>
              </button>
            </h3>
            {open && (
              <div role='list' className='grid gap-2'>
                {rows.map((row) => {
                  const start = index
                  index += row.widths.length
                  return (
                    <div
                      key={visible[start].id}
                      role='presentation'
                      className='flex gap-2'
                    >
                      {row.widths.map((tileWidth, column) => {
                        const work = visible[start + column]
                        return (
                          <div
                            key={work.id}
                            role='presentation'
                            className='shrink-0'
                            style={{ width: tileWidth, height: row.height }}
                          >
                            <WorkTile
                              work={work}
                              width={tileWidth}
                              crop={view.layout === 'grid'}
                              selecting={chosen.length > 0}
                              selected={selected.has(work.id)}
                              onOpen={() => setOpenId(work.id)}
                              onSelect={(range) => select(work.id, range)}
                            />
                          </div>
                        )
                      })}
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        )
      })}
      {listed.length > limit && (
        <Button
          type='button'
          variant='outline'
          className='mx-auto'
          onClick={() => setLimit(limit + PAGE)}
        >
          {t('Show {{count}} more', {
            count: Math.min(PAGE, listed.length - limit),
          })}
        </Button>
      )}
      {works.length > 0 && (
        <p className='text-muted-foreground text-center text-xs'>
          {t(
            'Works are kept in this browser only. Download the ones you need.'
          )}
        </p>
      )}
      {chosen.length > 0 && (
        <SelectionBar
          count={chosen.length}
          allSelected={chosen.length === matching.length}
          allFavorite={chosen.every((work) => work.favorite)}
          downloadable={chosen.filter((work) => work.status === 'done').length}
          onSelectAll={() =>
            setSelected(new Set(matching.map((work) => work.id)))
          }
          onClear={() => setSelected(new Set())}
          onFavorite={() =>
            setFavorite(
              chosen.map((work) => work.id),
              !chosen.every((work) => work.favorite)
            )
          }
          onDownload={() => void downloadChosen()}
          onDelete={() => setDeleting(chosen.map((work) => work.id))}
        />
      )}
      {opened && (
        <WorkViewer
          work={opened}
          previous={neighbour(-1)}
          next={neighbour(1)}
          actions={props.actions}
          onClose={() => setOpenId(undefined)}
          onDelete={() => setDeleting([opened.id])}
        />
      )}
      <ConfirmDialog
        open={deleting.length > 0}
        onOpenChange={(open) => {
          if (!open) setDeleting([])
        }}
        title={t('Delete {{count}} works?', { count: deleting.length })}
        desc={
          running
            ? t(
                'Work that is still being generated is dropped here, but may still be charged. This cannot be undone.'
              )
            : t('They are removed from this browser. This cannot be undone.')
        }
        destructive
        confirmText={t('Delete')}
        handleConfirm={confirmDelete}
      />
    </div>
  )
}
