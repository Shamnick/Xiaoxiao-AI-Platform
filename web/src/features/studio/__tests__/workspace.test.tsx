import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'

import { Studio } from '..'

vi.mock('@/lib/api', () => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))

afterEach(() => {
  cleanup()
  sessionStorage.clear()
  vi.clearAllMocks()
  useAuthStore.getState().auth.reset()
})

function renderStudio() {
  const root = createRootRoute()
  const route = createRoute({
    getParentRoute: () => root,
    path: '/studio',
    component: Studio,
  })
  const router = createRouter({
    routeTree: root.addChildren([route]),
    history: createMemoryHistory({ initialEntries: ['/studio'] }),
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}

it('allows guest drafts and links back to the studio without requesting media', async () => {
  renderStudio()
  const link = await screen.findByRole('link', { name: 'Sign in to generate' })
  expect(screen.getByRole('main')).toContainElement(link)
  const target = new URL(link.getAttribute('href') ?? '', 'https://example.com')
  expect(target.pathname).toBe('/sign-in')
  expect(target.searchParams.get('redirect')).toBe('/studio')
  expect(screen.getByRole('textbox')).not.toHaveAttribute('readonly')
  expect(screen.getByRole('combobox')).toBeDisabled()
  fireEvent.submit(screen.getByRole('form'))
  expect(api.post).not.toHaveBeenCalled()
  expect(api.get).not.toHaveBeenCalled()
})

it('restores the active medium and both edited examples after sign-in', async () => {
  renderStudio()
  fireEvent.click(
    await screen.findByRole('button', { name: 'Misty mountains' })
  )
  expect(screen.getByDisplayValue(/pine forest/)).toBe(
    screen.getByRole('textbox')
  )
  fireEvent.change(screen.getByRole('textbox'), {
    target: { value: '湖上晨雾' },
  })
  fireEvent.click(screen.getByRole('tab', { name: 'Video' }))
  fireEvent.click(screen.getByRole('button', { name: 'Rainy night street' }))
  expect(screen.getByDisplayValue(/raindrops/)).toBe(
    screen.getByRole('textbox')
  )
  fireEvent.change(screen.getByRole('textbox'), {
    target: { value: '雨后街角' },
  })
  cleanup()
  useAuthStore.getState().auth.setUser({ id: 1, username: 'artist', role: 1 })
  vi.mocked(api.get).mockResolvedValue({
    data: { data: { image: [], video: ['motion'] } },
  })
  renderStudio()
  await screen.findByRole('option', { name: 'motion' })
  expect(screen.getByRole('textbox')).toHaveValue('雨后街角')
  fireEvent.click(screen.getByRole('tab', { name: 'Image' }))
  expect(screen.getByRole('textbox')).toHaveValue('湖上晨雾')
  expect(api.post).not.toHaveBeenCalled()
})

it('loads the session catalog and sends the chosen image model', async () => {
  useAuthStore.getState().auth.setUser({ id: 1, username: 'artist', role: 1 })
  vi.mocked(api.get).mockResolvedValue({
    data: {
      data: {
        image: [
          { name: 'ink', parameters: [] },
          {
            name: 'canvas',
            parameters: [
              { name: 'n', type: 'number', minimum: 1, maximum: 128 },
            ],
          },
        ],
        video: [
          {
            name: 'sora-2',
            parameters: [
              { name: 'seconds', type: 'enum', values: ['4', '8'] },
              { name: 'size', type: 'enum', values: ['720x1280', '1280x720'] },
            ],
          },
        ],
      },
    },
  })
  vi.mocked(api.post).mockResolvedValue({
    data: { data: [{ url: '/image.png' }] },
  })
  renderStudio()
  await screen.findByRole('option', { name: 'canvas' })
  expect(api.get).toHaveBeenCalledWith(
    '/pg/media/models?parameters=1',
    expect.objectContaining({ signal: expect.anything() })
  )
  expect(screen.queryByRole('option', { name: 'motion' })).toBeNull()
  fireEvent.change(screen.getByRole('combobox'), {
    target: { value: 'canvas' },
  })
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'harbor' } })
  fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '129' } })
  fireEvent.submit(screen.getByRole('form'))
  expect(api.post).not.toHaveBeenCalled()
  fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '3' } })
  fireEvent.submit(screen.getByRole('form'))
  await screen.findByRole('img')
  expect(api.post).toHaveBeenCalledWith(
    '/pg/images/generations',
    { model: 'canvas', prompt: 'harbor', n: 3 },
    expect.anything()
  )
  fireEvent.click(screen.getByRole('tab', { name: 'Video' }))
  await screen.findByRole('option', { name: 'sora-2' })
  fireEvent.change(screen.getByLabelText('Video duration (seconds)'), {
    target: { value: '8' },
  })
  fireEvent.change(screen.getByLabelText('Output size'), {
    target: { value: '1280x720' },
  })
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'waves' } })
  vi.mocked(api.post).mockResolvedValueOnce({
    data: { status: 'completed', url: '/video.mp4' },
  })
  fireEvent.submit(screen.getByRole('form'))
  await screen.findByRole('link', { name: /Download/ })
  expect(api.post).toHaveBeenLastCalledWith(
    '/pg/videos',
    { model: 'sora-2', prompt: 'waves', seconds: '8', size: '1280x720' },
    expect.anything()
  )
})

it('shows advanced parameters for routed models without reference uploads', async () => {
  useAuthStore.getState().auth.setUser({ id: 1, username: 'artist', role: 1 })
  vi.mocked(api.get).mockResolvedValue({
    data: {
      data: {
        image: [],
        video: [
          {
            name: 'relay-video',
            protocol: 'openai_video',
            allow_custom_params: true,
            parameters: [],
          },
        ],
      },
    },
  })
  renderStudio()
  fireEvent.click(await screen.findByRole('tab', { name: 'Video' }))
  await screen.findByRole('option', { name: 'relay-video' })
  fireEvent.change(screen.getByRole('combobox'), {
    target: { value: 'relay-video' },
  })
  expect(screen.getByLabelText('Custom parameters (JSON)')).toBeInTheDocument()
})

it('shows no untranslated Chinese in the English interface', async () => {
  useAuthStore.getState().auth.setUser({ id: 1, username: 'artist', role: 1 })
  vi.mocked(api.get).mockResolvedValue({
    data: {
      data: {
        image: [],
        video: [
          {
            name: 'motion',
            allow_custom_params: true,
            parameters: [
              { name: 'seconds', type: 'integer', minimum: 1, maximum: 16 },
              { name: 'watermark', type: 'boolean', default: true },
              { name: 'negative_prompt', type: 'text' },
              {
                name: 'size',
                type: 'enum',
                values: ['1:1'],
                allow_custom: true,
              },
            ],
            reference: {
              max_images: 4,
              max_videos: 1,
              last_frame: true,
              mask: true,
            },
          },
        ],
      },
    },
  })
  renderStudio()
  fireEvent.click(await screen.findByRole('tab', { name: 'Video' }))
  await screen.findByRole('option', { name: 'motion' })
  const seconds = screen.getByLabelText('Video duration (seconds)')
  fireEvent.change(seconds, { target: { value: '17' } })
  fireEvent.change(screen.getByLabelText('Custom parameters (JSON)'), {
    target: { value: '{' },
  })

  expect(seconds).toHaveAttribute('aria-invalid', 'true')
  expect(document.body.innerHTML).not.toMatch(/\p{Script=Han}/u)
})
