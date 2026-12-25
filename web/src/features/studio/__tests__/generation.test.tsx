import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import { GenerationPanel } from '..'

vi.mock('@/lib/api', () => ({ api: { post: vi.fn() } }))
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))
vi.mock('@/components/layout', () => ({ Main: 'main' }))
afterEach(() => {
  cleanup()
  sessionStorage.clear()
})

function renderPanel(models: string[]) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <GenerationPanel
        kind='image'
        models={models.map((name) => ({ name, parameters: [] }))}
      />
    </QueryClientProvider>
  )
}

it('disables generation when the catalog has no image models', () => {
  renderPanel([])
  fireEvent.change(screen.getByRole('textbox'), {
    target: { value: 'sunrise' },
  })
  expect(screen.getByRole('combobox')).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Generate' })).toBeDisabled()
})

it('sends one trimmed prompt for repeated submits and displays the image', async () => {
  vi.mocked(api.post).mockResolvedValue({
    data: { data: [{ url: '/images/result.png' }] },
  })
  renderPanel(['canvas'])
  const prompt = screen.getByRole('textbox')
  fireEvent.change(prompt, { target: { value: '   ' } })
  expect(screen.getByRole('button', { name: 'Generate' })).toBeDisabled()
  fireEvent.change(prompt, { target: { value: ' sunrise ' } })
  const form = screen.getByRole('form')
  fireEvent.submit(form)
  fireEvent.submit(form)
  expect(await screen.findByRole('img')).toHaveAttribute(
    'src',
    '/images/result.png'
  )
  expect(api.post).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('link', { name: /Download/ })).toHaveAttribute(
    'href',
    '/images/result.png'
  )
  expect(screen.getByRole('link')).toHaveAttribute('download')
  expect(api.post).toHaveBeenCalledWith(
    '/pg/images/generations',
    { model: 'canvas', prompt: 'sunrise' },
    expect.anything()
  )
})

it('shows a business failure and enables another attempt', async () => {
  vi.mocked(api.post).mockResolvedValue({
    data: { success: false, message: 'Insufficient balance' },
  })
  renderPanel(['canvas'])
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'sky' } })
  fireEvent.click(screen.getByRole('button', { name: 'Generate' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Insufficient balance'
  )
  vi.mocked(api.post).mockResolvedValueOnce({
    data: { data: [{ b64_json: 'AAAA' }] },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
  expect(await screen.findByRole('img')).toHaveAttribute(
    'src',
    'data:image/png;base64,AAAA'
  )
})
