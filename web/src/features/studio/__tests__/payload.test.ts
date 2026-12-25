import { expect, it } from 'vitest'

import { generationPayload, type MediaModel } from '../api'
import { assetFromUrl } from '../assets'

const image = assetFromUrl('https://assets.example/image.png')

it('maps reference images to the selected plugin protocol only', async () => {
  const payload = await generationPayload(
    { name: 'sora-2', provider: 'sora', parameters: [] },
    { model: 'sora-2', prompt: 'waves' },
    { images: [image] }
  )
  expect(payload.input_reference).toBe(image.url)
  expect(payload.images).toBeUndefined()
  expect(payload.reference_images).toBeUndefined()
})

it('maps Vidu reference images to its host-protocol image list', async () => {
  const payload = await generationPayload(
    { name: 'viduq3-pro', provider: 'vidu', parameters: [] },
    { model: 'viduq3-pro', prompt: 'waves' },
    { images: [image] }
  )
  expect(payload.images).toEqual([image.url])
  expect(payload.input_reference).toBeUndefined()
})

it('maps Seedance references into documented content items', async () => {
  const payload = await generationPayload(
    { name: 'doubao-seedance-2-0-260128', provider: 'doubao', parameters: [] },
    { model: 'doubao-seedance-2-0-260128', prompt: 'waves' },
    { images: [image] }
  )
  expect(payload.metadata).toEqual({
    content: [{ type: 'image_url', image_url: { url: image.url } }],
  })
  expect(payload.input_reference).toBeUndefined()
})

it('passes unknown plugin reference fields through for plugin-side validation', async () => {
  const last = assetFromUrl('https://assets.example/last.png')
  const payload = await generationPayload(
    { name: 'MiniMax-Hailuo-02', provider: 'hailuo', parameters: [] },
    { model: 'MiniMax-Hailuo-02', prompt: 'waves' },
    { images: [image], lastFrame: last }
  )
  expect(payload.images).toEqual([image.url])
  expect(payload.last_frame).toBe(last.url)
})

it('passes unknown plugin image fields through for plugin-side validation', async () => {
  const last = assetFromUrl('https://assets.example/last.png')
  const payload = await generationPayload(
    { name: 'kling-4.0', provider: 'kling', parameters: [] },
    { model: 'kling-4.0', prompt: 'waves' },
    { images: [image], lastFrame: last }
  )
  expect(payload.images).toEqual([image.url])
  expect(payload.last_frame).toBe(last.url)
})

it('serializes local files as data URLs rather than preview blob URLs', async () => {
  const file = new File(['pixels'], 'sample.png', { type: 'image/png' })
  const asset = { ...image, kind: 'file' as const, file, url: 'blob:preview' }
  const model: MediaModel = { name: 'canvas', parameters: [] }
  const payload = await generationPayload(
    model,
    { model: model.name, prompt: 'still life' },
    { images: [asset] }
  )
  expect(payload.images?.[0]).toMatch(/^data:image\/png;base64,/)
  expect(payload.images?.[0]).not.toContain('blob:preview')
})
