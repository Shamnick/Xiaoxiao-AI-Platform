import type { TFunction } from 'i18next'
import { z } from 'zod'

import type { Medium } from './api'
import type { Work } from './work-store'

const viewSchema = z.object({
  layout: z.enum(['rows', 'grid']).catch('rows'),
  size: z.enum(['s', 'm', 'l']).catch('m'),
  group: z.enum(['date', 'model', 'batch']).catch('date'),
})

/** How the viewer likes the gallery; kept for the next visit. */
export type GalleryView = z.infer<typeof viewSchema>

export type GalleryFilter = {
  medium: Medium | 'all'
  favorites: boolean
  model: string
  query: string
}

export const NO_FILTER: GalleryFilter = {
  medium: 'all',
  favorites: false,
  model: '',
  query: '',
}

export type WorkGroup = { key: string; works: Work[] }

const VIEW_KEY = 'studio.view'

export function readGalleryView(): GalleryView {
  try {
    return viewSchema.parse(JSON.parse(localStorage.getItem(VIEW_KEY) ?? '{}'))
  } catch {
    return viewSchema.parse({})
  }
}

export function saveGalleryView(view: GalleryView) {
  try {
    localStorage.setItem(VIEW_KEY, JSON.stringify(view))
  } catch {
    return
  }
}

export function filterWorks(works: Work[], filter: GalleryFilter): Work[] {
  const query = filter.query.trim().toLowerCase()
  return works.filter(
    (work) =>
      (filter.medium === 'all' || work.medium === filter.medium) &&
      (!filter.favorites || work.favorite) &&
      (!filter.model || work.model === filter.model) &&
      (!query ||
        [work.prompt, work.model, work.text ?? ''].some((text) =>
          text.toLowerCase().includes(query)
        ))
  )
}

/** The day of a moment in the viewer's own time zone. */
export function dayKey(time: number): string {
  const date = new Date(time)
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}

/** Groups in the order of their newest work. */
export function groupWorks(
  works: Work[],
  by: GalleryView['group']
): WorkGroup[] {
  const groups = new Map<string, Work[]>()
  for (const work of works) {
    let key = work.batch
    if (by === 'date') key = dayKey(work.createdAt)
    if (by === 'model') key = work.model
    const group = groups.get(key)
    if (group) group.push(work)
    else groups.set(key, [work])
  }
  return [...groups].map(([key, items]) => ({ key, works: items }))
}

/** A length of time as minutes and seconds, such as 1:05. */
export function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds))
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

export function dayLabel(
  time: number,
  locale: string | undefined,
  t: TFunction
): string {
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  const key = dayKey(time)
  if (key === dayKey(Date.now())) return t('Today')
  if (key === dayKey(yesterday.getTime())) return t('Yesterday')
  return new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(time)
}
