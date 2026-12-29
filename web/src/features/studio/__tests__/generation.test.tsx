import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { AxiosError, AxiosHeaders } from 'axios'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import { catalogue, renderStudio, resetStudio, signIn } from './render-studio'

vi.mock('@/lib/api', () => ({ api: { get: vi.fn(), post: vi.fn() } }))

beforeEach(() => {
  signIn()
  // Results stay links: nothing may be downloaded for storage in a test.
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
})

afterEach(async () => {
  await resetStudio()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

async function openStudio(models: Record<string, unknown[]>, tab = 'Image') {
  vi.mocked(api.get).mockResolvedValue(catalogue(models))
  renderStudio()
  fireEvent.click(await screen.findByRole('tab', { name: tab }))
  await screen.findByRole('form')
}

function write(text: string) {
  fireEvent.change(screen.getByRole('textbox'), { target: { value: text } })
}

it('disables generation when the catalog has no image models', async () => {
  await openStudio({})
  write('sunrise')
  expect(screen.getByRole('combobox')).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Generate' })).toBeDisabled()
})

it('sends one trimmed prompt for repeated submits and displays the image', async () => {
  vi.mocked(api.post).mockResolvedValue({
    data: { data: [{ url: '/images/result.png' }] },
  })
  await openStudio({ image: ['canvas'] })
  write('   ')
  expect(screen.getByRole('button', { name: 'Generate' })).toBeDisabled()
  write(' sunrise ')
  const form = screen.getByRole('form')
  fireEvent.submit(form)
  fireEvent.submit(form)
  expect(await screen.findByRole('img', { name: 'sunrise' })).toHaveAttribute(
    'src',
    '/images/result.png'
  )
  fireEvent.submit(form)
  expect(api.post).toHaveBeenCalledTimes(1)
  expect(api.post).toHaveBeenCalledWith(
    '/pg/images/generations',
    { model: 'canvas', prompt: 'sunrise' },
    expect.anything()
  )
})

it('sends every chosen setting and one tile per requested image', async () => {
  vi.mocked(api.post).mockReturnValue(new Promise(() => {}))
  await openStudio({
    image: [
      {
        name: 'canvas',
        parameters: [
          { name: 'n', type: 'integer', minimum: 1, maximum: 10, default: 1 },
          { name: 'quality', type: 'enum', values: ['low', 'high'] },
        ],
      },
    ],
  })
  write('harbor')
  const choose = (group: string, choice: string) =>
    fireEvent.click(
      within(screen.getByRole('group', { name: group })).getByRole('button', {
        name: choice,
      })
    )
  choose('Number of images', '3')
  choose('Image quality', 'High')
  fireEvent.submit(screen.getByRole('form'))
  await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(3))
  expect(api.post).toHaveBeenCalledWith(
    '/pg/images/generations',
    { model: 'canvas', prompt: 'harbor', n: 3, quality: 'high' },
    expect.anything()
  )
})

it('repeats the request for a model that returns one image at a time', async () => {
  vi.mocked(api.post).mockResolvedValue({
    data: { data: [{ url: '/images/result.png' }] },
  })
  await openStudio({ image: ['canvas'] })
  write('harbor')
  fireEvent.click(
    within(
      screen.getByRole('group', { name: 'Number of results' })
    ).getByRole('button', { name: '2' })
  )
  fireEvent.submit(screen.getByRole('form'))
  await waitFor(() => expect(screen.getAllByRole('img')).toHaveLength(2))
  expect(api.post).toHaveBeenCalledTimes(2)
})

it('shows why a request failed and sends the same request again on retry', async () => {
  vi.mocked(api.post).mockResolvedValue({
    data: { success: false, message: '{"error":{"message":"Blocked picture"}}' },
  })
  await openStudio({ image: ['canvas'] })
  write('sky')
  fireEvent.click(screen.getByRole('button', { name: 'Generate' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Blocked picture')
  write('something else')
  vi.mocked(api.post).mockResolvedValueOnce({
    data: { data: [{ b64_json: 'AAAA' }] },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
  expect(await screen.findByRole('img', { name: 'sky' })).toHaveAttribute(
    'src',
    'data:image/png;base64,AAAA'
  )
  expect(api.post).toHaveBeenLastCalledWith(
    '/pg/images/generations',
    { model: 'canvas', prompt: 'sky' },
    expect.anything()
  )
})

it('uploads the first frame and sends the settings of that mode', async () => {
  vi.mocked(api.post).mockImplementation(async (path) =>
    path === '/pg/media/uploads'
      ? { data: { url: 'https://files.example/frame.png' } }
      : { data: { status: 'completed', url: '/video.mp4' } }
  )
  const ratio = { name: 'aspect_ratio', type: 'enum' }
  await openStudio(
    {
      video: [
        {
          name: 'motion',
          upload: true,
          parameters: [{ ...ratio, values: ['16:9'], default: '16:9' }],
          modes: [
            { name: 'text' },
            {
              name: 'first_frame',
              parameters: [
                { ...ratio, values: ['16:9', 'adaptive'], default: 'adaptive' },
              ],
            },
          ],
        },
      ],
    },
    'Video'
  )
  write('waves')
  fireEvent.click(screen.getByRole('button', { name: 'First frame' }))
  const frame = new File(['picture'], 'frame.png', { type: 'image/png' })
  fireEvent.change(screen.getByLabelText('First frame', { selector: 'input' }), {
    target: { files: [frame] },
  })
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Generate' })).toBeEnabled()
  )
  fireEvent.submit(screen.getByRole('form'))
  await waitFor(() =>
    expect(api.post).toHaveBeenLastCalledWith(
      '/pg/videos',
      {
        model: 'motion',
        prompt: 'waves',
        aspect_ratio: 'adaptive',
        image: 'https://files.example/frame.png',
      },
      expect.anything()
    )
  )
})

it('explains a failed upload and points to links', async () => {
  vi.mocked(api.post).mockRejectedValue(
    new AxiosError('Request failed', 'ERR_BAD_RESPONSE', undefined, undefined, {
      status: 502,
      statusText: 'Bad Gateway',
      headers: {},
      config: { headers: new AxiosHeaders() },
      data: { error: { message: 'Failed to store the reference file' } },
    })
  )
  await openStudio(
    {
      video: [{ name: 'motion', upload: true, modes: [{ name: 'first_frame' }] }],
    },
    'Video'
  )
  write('waves')
  fireEvent.change(screen.getByLabelText('First frame', { selector: 'input' }), {
    target: { files: [new File(['x'], 'a.png', { type: 'image/png' })] },
  })
  fireEvent.submit(screen.getByRole('form'))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    /enter a public link/
  )
  expect(screen.queryAllByRole('listitem')).toHaveLength(0)
})

it('reads text aloud with the chosen speaker', async () => {
  vi.mocked(api.post).mockResolvedValue({ data: new Blob(['sound']) })
  await openStudio(
    {
      audio: [
        {
          name: 'reader',
          task: 'speech',
          parameters: [
            {
              name: 'voice',
              type: 'enum',
              values: ['id-1', 'id-2'],
              labels: { 'id-1': 'Sarah', 'id-2': 'Roger' },
              default: 'id-1',
            },
          ],
        },
      ],
    },
    'Voice'
  )
  write('Hello')
  fireEvent.click(screen.getByRole('button', { name: 'Roger' }))
  fireEvent.click(screen.getByRole('button', { name: 'Generate speech' }))
  await waitFor(() => expect(document.querySelector('audio')).not.toBeNull())
  expect(api.post).toHaveBeenCalledWith(
    '/pg/audio/speech',
    { model: 'reader', input: 'Hello', voice: 'id-2' },
    expect.anything()
  )
})

it('turns an uploaded recording into text and refuses other files', async () => {
  vi.mocked(api.post).mockResolvedValue({ data: { text: 'Hello there' } })
  await openStudio(
    { audio: [{ name: 'listener', task: 'transcription' }] },
    'Voice'
  )
  fireEvent.click(screen.getByRole('button', { name: 'Speech to text' }))
  const upload = screen.getByLabelText('Audio file')
  fireEvent.change(upload, { target: { files: [new File(['x'], 'a.pdf')] } })
  expect(screen.getByRole('alert')).toHaveTextContent('Unsupported audio format')
  fireEvent.change(upload, { target: { files: [new File(['x'], 'talk.mp3')] } })
  fireEvent.click(screen.getByRole('button', { name: 'Transcribe' }))
  expect(await screen.findByText('Hello there')).toBeVisible()
  const form = vi.mocked(api.post).mock.calls[0][1] as FormData
  expect(form.get('model')).toBe('listener')
  expect((form.get('file') as File).name).toBe('talk.mp3')
})
