import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import { useDraftStore } from '../draft-store'
import {
  catalogue,
  pickModel,
  renderStudio,
  resetStudio,
  signIn,
} from './render-studio'

vi.mock('@/lib/api', () => ({ api: { get: vi.fn(), post: vi.fn() } }))

afterEach(async () => {
  await resetStudio()
  vi.clearAllMocks()
})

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
  expect(screen.getByRole('textbox')).toHaveDisplayValue(/pine forest/)
  fireEvent.change(screen.getByRole('textbox'), {
    target: { value: '湖上晨雾' },
  })
  fireEvent.click(screen.getByRole('tab', { name: 'Video' }))
  fireEvent.click(screen.getByRole('button', { name: 'Rainy night street' }))
  expect(screen.getByRole('textbox')).toHaveDisplayValue(/raindrops/)
  fireEvent.change(screen.getByRole('textbox'), {
    target: { value: '雨后街角' },
  })
  cleanup()
  useDraftStore.getState().reset()
  signIn()
  vi.mocked(api.get).mockResolvedValue(catalogue({ video: ['motion'] }))
  renderStudio()
  await screen.findByText('motion')
  expect(screen.getByRole('textbox')).toHaveValue('雨后街角')
  fireEvent.click(screen.getByRole('tab', { name: 'Image' }))
  expect(screen.getByRole('textbox')).toHaveValue('湖上晨雾')
  expect(api.post).not.toHaveBeenCalled()
})

it('finds a model by name and by vendor', async () => {
  signIn()
  vi.mocked(api.get).mockResolvedValue(
    catalogue({ image: ['gpt-image-2', 'qwen-image-3.0', 'qwen-image-3.0-pro'] })
  )
  renderStudio()
  await screen.findByText('gpt-image-2')
  fireEvent.click(screen.getByRole('combobox', { name: 'Model' }))
  const vendors = await screen.findByRole('group', { name: 'Vendor' })
  fireEvent.click(within(vendors).getByRole('button', { name: /Qwen/ }))
  expect(screen.getAllByRole('option')).toHaveLength(2)
  fireEvent.click(within(vendors).getByRole('button', { name: 'All' }))
  fireEvent.change(screen.getByPlaceholderText('Search models'), {
    target: { value: 'gpt' },
  })
  expect(screen.getAllByRole('option')).toHaveLength(1)
})

it('shows only what the chosen model supports and keeps choices both share', async () => {
  signIn()
  const seconds = { name: 'seconds', type: 'integer', minimum: 4, default: 5 }
  const resolution = { name: 'resolution', type: 'enum', default: '720p' }
  vi.mocked(api.get).mockResolvedValue(
    catalogue({
      video: [
        {
          name: 'long',
          parameters: [
            { ...seconds, maximum: 30 },
            { ...resolution, values: ['720p', '1080p', '4k'] },
          ],
          modes: [{ name: 'text' }, { name: 'first_frame' }],
        },
        {
          name: 'short',
          parameters: [
            { ...seconds, maximum: 10 },
            { ...resolution, values: ['720p', '1080p'] },
          ],
        },
      ],
    })
  )
  renderStudio()
  fireEvent.click(await screen.findByRole('tab', { name: 'Video' }))
  const lengths = () => screen.getAllByRole('button', { name: /^\d+ s$/ })
  const tier = () => screen.getByRole('group', { name: 'Resolution' })
  expect(within(tier()).getByRole('button', { name: '4K' })).toBeVisible()
  fireEvent.click(within(tier()).getByRole('button', { name: '1080p' }))
  expect(lengths()).toHaveLength(8)
  expect(screen.getByRole('group', { name: 'Generation mode' })).toBeVisible()

  await pickModel('short')

  expect(within(tier()).queryByRole('button', { name: '4K' })).toBeNull()
  expect(within(tier()).getByRole('button', { name: '1080p' })).toHaveAttribute(
    'aria-pressed',
    'true'
  )
  expect(lengths()).toHaveLength(5)
  expect(screen.queryByRole('group', { name: 'Generation mode' })).toBeNull()
})

it('asks for the pictures a mode needs before it can generate', async () => {
  signIn()
  vi.mocked(api.get).mockResolvedValue(
    catalogue({
      video: [
        {
          name: 'motion',
          modes: [{ name: 'text' }, { name: 'first_last_frame' }],
        },
      ],
    })
  )
  renderStudio()
  fireEvent.click(await screen.findByRole('tab', { name: 'Video' }))
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'waves' } })
  expect(screen.getByRole('button', { name: 'Generate' })).toBeEnabled()
  fireEvent.click(screen.getByRole('button', { name: 'First and last frame' }))
  expect(screen.getByText('Add the first frame.')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Generate' })).toBeDisabled()
})

it('shows no untranslated Chinese in the English interface', async () => {
  signIn()
  vi.mocked(api.get).mockResolvedValue(
    catalogue({
      video: [
        {
          name: 'motion',
          allow_custom_params: true,
          parameters: [
            { name: 'seconds', type: 'integer', minimum: 1, maximum: 16 },
            { name: 'watermark', type: 'boolean', default: true },
            { name: 'negative_prompt', type: 'text' },
            { name: 'size', type: 'enum', values: ['1:1'], allow_custom: true },
          ],
          reference: {
            max_images: 4,
            max_videos: 1,
            last_frame: true,
            mask: true,
          },
        },
      ],
    })
  )
  renderStudio()
  fireEvent.click(await screen.findByRole('tab', { name: 'Video' }))
  const modes = screen.getByRole('group', { name: 'Generation mode' })
  fireEvent.click(within(modes).getByRole('button', { name: 'Reference video' }))
  fireEvent.click(screen.getByRole('button', { name: 'Advanced parameters' }))
  fireEvent.change(await screen.findByLabelText('Custom parameters (JSON)'), {
    target: { value: '{' },
  })
  expect(screen.getByRole('alert')).toBeVisible()
  expect(document.body.innerHTML).not.toMatch(/\p{Script=Han}/u)
})
