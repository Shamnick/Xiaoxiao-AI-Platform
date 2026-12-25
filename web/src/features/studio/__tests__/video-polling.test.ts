import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import { generateVideo } from '../api'

vi.mock('@/lib/api', () => ({ api: { post: vi.fn(), get: vi.fn() } }))
const input = { model: 'motion', prompt: 'waves' }
beforeEach(() => {
  vi.useFakeTimers()
  vi.mocked(api.post).mockResolvedValue({ data: { task_id: 'task/1' } })
})
afterEach(() => {
  vi.useRealTimers()
})

it('polls a queued task until the completed video is available', async () => {
  vi.mocked(api.get)
    .mockResolvedValueOnce({ data: { status: 'in_progress', progress: '48%' } })
    .mockResolvedValueOnce({
      data: { data: { status: 'completed', metadata: { url: '/output.mp4' } } },
    })
  const signal = new AbortController().signal
  const progress = vi.fn()
  const result = generateVideo(input, signal, vi.fn(), progress)
  await vi.runAllTimersAsync()
  await expect(result).resolves.toEqual(['/output.mp4'])
  expect(progress).toHaveBeenCalledWith(48)
  expect(api.get).toHaveBeenCalledWith('/pg/videos/task%2F1', { signal })
  expect(api.get).toHaveBeenCalledTimes(2)
})

it('stops polling on a terminal failure and preserves the reason', async () => {
  vi.mocked(api.get).mockResolvedValue({
    data: { status: 'failed', error: { message: 'Rejected prompt' } },
  })
  const assertion = expect(
    generateVideo(input, new AbortController().signal, vi.fn())
  ).rejects.toThrow('Rejected prompt')
  await vi.runAllTimersAsync()
  await assertion
  expect(api.get).toHaveBeenCalledTimes(1)
})

it('cancels the pending timer when the page leaves', async () => {
  const controller = new AbortController()
  const job = generateVideo(input, controller.signal, vi.fn())
  await vi.advanceTimersByTimeAsync(0)
  controller.abort()
  await expect(job).rejects.toMatchObject({ name: 'AbortError' })
  await vi.runAllTimersAsync()
  expect(api.get).not.toHaveBeenCalled()
})
