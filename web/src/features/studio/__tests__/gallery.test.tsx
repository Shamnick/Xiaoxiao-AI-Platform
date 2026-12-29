import { fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { Gallery } from '../components/gallery'
import { NO_FILTER } from '../gallery-view'
import type { WorkActions } from '../hooks/use-work-actions'
import { useWorkStore, type Work } from '../work-store'
import { resetStudio } from './render-studio'

vi.mock('@/lib/api', () => ({ api: { get: vi.fn(), post: vi.fn() } }))

const actions: WorkActions = {
  reuse: vi.fn(),
  canEditImage: true,
  canAnimate: true,
  editImage: vi.fn(),
  animate: vi.fn(),
}

const HOUR = 60 * 60 * 1000
const NOON = new Date(2026, 5, 15, 12).getTime()

function work(id: string, change: Partial<Work> = {}): Work {
  return {
    id,
    userId: 1,
    batch: id,
    medium: 'image',
    status: 'done',
    createdAt: NOON,
    model: 'canvas',
    prompt: id,
    params: {},
    ratio: 1,
    url: `/${id}.png`,
    ...change,
  }
}

function TestGallery() {
  const [filter, setFilter] = useState(NO_FILTER)
  return <Gallery filter={filter} onFilter={setFilter} actions={actions} />
}

function show(works: Work[]) {
  useWorkStore.setState({ userId: 1, loaded: true, works })
  render(<TestGallery />)
}

const tileNames = () =>
  screen
    .queryAllByRole('button', { name: /^Open: /, hidden: true })
    .map((tile) => tile.getAttribute('aria-label')?.slice('Open: '.length))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOON + HOUR })
})

afterEach(async () => {
  await resetStudio()
  vi.useRealTimers()
  vi.clearAllMocks()
})

it('tells a new viewer where results will appear', () => {
  show([])
  expect(screen.getByText('No works yet')).toBeVisible()
  expect(screen.queryByRole('searchbox')).toBeNull()
})

it('groups works by day and folds a day away', () => {
  show([work('new'), work('old', { createdAt: NOON - 24 * HOUR })])
  const today = screen.getByRole('button', { name: /^Today/ })
  expect(screen.getByRole('button', { name: /^Yesterday/ })).toBeVisible()
  fireEvent.click(today)
  expect(today).toHaveAttribute('aria-expanded', 'false')
  expect(tileNames()).toEqual(['old'])
})

it('shows a long gallery in portions', () => {
  show(Array.from({ length: 70 }, (_, index) => work(`w${index}`)))
  expect(tileNames()).toHaveLength(60)
  fireEvent.click(screen.getByRole('button', { name: 'Show 10 more' }))
  expect(tileNames()).toHaveLength(70)
})

it('filters by type, favourites and text, and can clear the filters', () => {
  show([
    work('lake'),
    work('storm', { medium: 'video', favorite: true, url: '/storm.mp4' }),
  ])
  fireEvent.click(screen.getByRole('button', { name: 'Video' }))
  expect(tileNames()).toEqual(['storm'])
  fireEvent.click(screen.getByRole('button', { name: 'All' }))
  fireEvent.click(screen.getByRole('button', { name: 'Favorites' }))
  expect(tileNames()).toEqual(['storm'])
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'LAKE' } })
  expect(screen.getByText('No works match these filters')).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
  expect(tileNames()).toEqual(['lake', 'storm'])
})

it('deletes the selected works only after confirmation', () => {
  show([work('a'), work('b'), work('c')])
  const tiles = screen.getAllByRole('listitem')
  fireEvent.click(within(tiles[0]).getByRole('button', { name: 'Select' }))
  // While selecting, a click on a tile selects it as well.
  fireEvent.click(screen.getByRole('button', { name: 'Open: b' }))
  const bar = screen.getByRole('toolbar', { name: 'Selected works' })
  expect(within(bar).getByRole('status')).toHaveTextContent('2 selected')
  fireEvent.click(within(bar).getByRole('button', { name: 'Delete' }))
  expect(tileNames()).toHaveLength(3)
  const dialog = screen.getByRole('alertdialog')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
  expect(tileNames()).toEqual(['c'])
  expect(screen.queryByRole('toolbar')).toBeNull()
})

it('selects a range with the shift key', () => {
  show(['a', 'b', 'c', 'd'].map((id) => work(id)))
  const boxes = screen.getAllByRole('button', { name: 'Select' })
  fireEvent.click(boxes[1])
  fireEvent.click(boxes[3], { shiftKey: true })
  expect(boxes.map((box) => box.getAttribute('aria-pressed'))).toEqual([
    'false',
    'true',
    'true',
    'true',
  ])
})

it('walks through the works in the viewer and passes one on', async () => {
  show([work('first'), work('second')])
  fireEvent.click(screen.getByRole('button', { name: 'Open: first' }))
  const dialog = await screen.findByRole('dialog')
  expect(within(dialog).queryByRole('button', { name: 'Previous' })).toBeNull()
  fireEvent.keyDown(within(dialog).getByRole('img'), { key: 'ArrowRight' })
  expect(within(dialog).getByRole('img', { name: 'second' })).toBeVisible()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Edit image' }))
  expect(actions.editImage).toHaveBeenCalledWith(
    expect.objectContaining({ id: 'second' })
  )
})

it('says that a file is gone when its link no longer works', () => {
  show([work('lost')])
  fireEvent.error(screen.getByRole('img', { name: 'lost' }))
  expect(screen.getByText('This file is no longer available.')).toBeVisible()
})

it('remembers how the viewer arranged the gallery', async () => {
  show([work('a', { model: 'one' }), work('b', { model: 'two' })])
  fireEvent.click(screen.getByRole('button', { name: 'View settings' }))
  const groups = await screen.findByRole('group', { name: 'Group by' })
  fireEvent.click(within(groups).getByRole('button', { name: 'Model' }))
  expect(screen.getByRole('button', { name: /one ?\(1\)$/ })).toBeInTheDocument()
  expect(JSON.parse(localStorage.getItem('studio.view') ?? '{}')).toMatchObject(
    { group: 'model' }
  )
})
