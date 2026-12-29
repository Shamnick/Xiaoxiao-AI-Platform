import { waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import { useWorkStore, type StudioJob } from '../work-store'

vi.mock('@/lib/api', () => ({ api: { get: vi.fn(), post: vi.fn() } }))

const job: StudioJob = {
  userId: 1,
  medium: 'image',
  model: 'canvas',
  prompt: 'lake',
  params: {},
  ratio: 1,
  payload: { model: 'canvas', prompt: 'lake', n: 3 },
  perRequest: 3,
  requests: 1,
}

const works = () => useWorkStore.getState().works
const reply = (...urls: string[]) => ({
  data: { data: urls.map((url) => ({ url })) },
})

beforeEach(async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
  await useWorkStore.getState().open(1)
})

afterEach(async () => {
  await useWorkStore.getState().open(null)
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it('drops the tiles a provider returned no image for', async () => {
  vi.mocked(api.post).mockResolvedValue(reply('/1.png', '/2.png'))
  useWorkStore.getState().start(job)
  expect(works()).toHaveLength(3)
  await waitFor(() =>
    expect(works().map((work) => work.url)).toEqual(['/1.png', '/2.png'])
  )
})

it('adds tiles for images nobody asked for', async () => {
  vi.mocked(api.post).mockResolvedValue(reply('/1.png', '/2.png'))
  useWorkStore.getState().start({ ...job, perRequest: 1 })
  await waitFor(() =>
    expect(works().map((work) => work.url)).toEqual(['/1.png', '/2.png'])
  )
})

it('keeps the other results when a waiting tile was deleted', async () => {
  let answer: (value: unknown) => void = () => {}
  vi.mocked(api.post).mockReturnValue(
    new Promise((resolve) => {
      answer = resolve
    })
  )
  const [first] = useWorkStore.getState().start(job)
  useWorkStore.getState().remove([first])
  answer(reply('/1.png', '/2.png', '/3.png'))
  await waitFor(() =>
    expect(works().map((work) => work.url)).toEqual(['/2.png', '/3.png'])
  )
})

it('leaves one failed tile per request and restores all of them on retry', async () => {
  vi.mocked(api.post).mockRejectedValueOnce(new Error('Too busy'))
  const [first] = useWorkStore.getState().start(job)
  await waitFor(() => expect(works()).toHaveLength(1))
  expect(works()[0]).toMatchObject({ status: 'failed', error: 'Too busy' })
  vi.mocked(api.post).mockResolvedValue(reply('/1.png', '/2.png', '/3.png'))
  useWorkStore.getState().retry(first)
  expect(works()).toHaveLength(3)
  await waitFor(() =>
    expect(works().every((work) => work.status === 'done')).toBe(true)
  )
  expect(api.post).toHaveBeenLastCalledWith(
    '/pg/images/generations',
    job.payload,
    expect.anything()
  )
})

it('clears the gallery when another account signs in', async () => {
  vi.mocked(api.post).mockResolvedValue(reply('/1.png'))
  useWorkStore.getState().start(job)
  await useWorkStore.getState().open(2)
  expect(works()).toEqual([])
})
