import { expect, it } from 'vitest'

import type { MediaModel } from '../api'
import { modeFields, modeSlots, studioModes } from '../modes'

const names = (model: Partial<MediaModel>, medium: 'image' | 'video') =>
  studioModes({ name: 'model', parameters: [], ...model }, medium).map(
    (mode) => mode.name
  )

it('offers the declared modes and skips those this page does not know', () => {
  expect(
    names({ modes: [{ name: 'text' }, { name: 'hologram' }] }, 'video')
  ).toEqual(['text'])
})

it.each([
  ['image', undefined, ['text']],
  ['image', { max_images: 3 }, ['text', 'reference_images']],
  ['video', { max_images: 1 }, ['text', 'first_frame']],
  [
    'video',
    { max_images: 2, last_frame: true },
    ['text', 'first_frame', 'first_last_frame'],
  ],
  [
    'video',
    { max_images: 4, max_videos: 1 },
    ['text', 'first_frame', 'reference_images', 'reference_video'],
  ],
] as const)(
  'derives %s modes from the reference limit %o',
  (medium, reference, expected) => {
    expect(names({ reference }, medium)).toEqual(expected)
  }
)

it('replaces, drops and adds the parameters of a mode', () => {
  const model: MediaModel = {
    name: 'model',
    parameters: [
      { name: 'seconds', type: 'integer', minimum: 4, maximum: 15 },
      { name: 'aspect_ratio', type: 'enum', values: ['16:9'] },
    ],
  }
  const fields = modeFields(model, {
    name: 'reference_video',
    omit: ['aspect_ratio'],
    parameters: [
      { name: 'seconds', type: 'integer', minimum: 5, maximum: 15 },
      { name: 'audio', type: 'boolean' },
    ],
  })
  expect(fields.map((field) => [field.name, field.minimum])).toEqual([
    ['seconds', 5],
    ['audio', undefined],
  ])
})

it('asks for a video and allows pictures beside it in reference video mode', () => {
  expect(modeSlots({ name: 'reference_video', max_images: 9 })).toEqual({
    firstFrame: false,
    lastFrame: false,
    images: 9,
    minImages: 0,
    video: true,
  })
})
