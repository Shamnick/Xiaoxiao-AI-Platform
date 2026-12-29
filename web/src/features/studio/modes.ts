import type { MediaMode, MediaModel, MediaParameter, Medium } from './api'

export type ModeName =
  | 'text'
  | 'first_frame'
  | 'first_last_frame'
  | 'reference_images'
  | 'reference_video'
  | 'edit_video'

const MODE_NAMES: ReadonlySet<string> = new Set<ModeName>([
  'text',
  'first_frame',
  'first_last_frame',
  'reference_images',
  'reference_video',
  'edit_video',
])

export type StudioMode = Omit<MediaMode, 'name'> & { name: ModeName }

function isStudioMode(mode: MediaMode): mode is StudioMode {
  return MODE_NAMES.has(mode.name)
}

/**
 * The ways to start a generation with a model. A plugin declares them; for
 * providers that only declare a reference limit they follow from that limit.
 */
export function studioModes(model: MediaModel, medium: Medium): StudioMode[] {
  const declared = (model.modes ?? []).filter(isStudioMode)
  if (declared.length > 0) return declared
  const modes: StudioMode[] = [{ name: 'text' }]
  const reference = model.reference
  if (!reference || medium === 'audio') return modes
  const maxImages = reference.max_images ?? 0
  if (medium === 'image') {
    if (maxImages > 0) {
      modes.push({ name: 'reference_images', max_images: maxImages })
    }
    return modes
  }
  if (maxImages > 0) modes.push({ name: 'first_frame' })
  if (reference.last_frame) modes.push({ name: 'first_last_frame' })
  // Two images with an end frame are the two frames themselves.
  if (maxImages > (reference.last_frame ? 2 : 1)) {
    modes.push({ name: 'reference_images', max_images: maxImages })
  }
  if (reference.max_videos) {
    modes.push({ name: 'reference_video', max_images: maxImages })
  }
  return modes
}

/** The parameters of a model in one mode: a mode may replace or drop some. */
export function modeFields(
  model: MediaModel,
  mode: StudioMode | undefined
): MediaParameter[] {
  const replaced = new Map(
    (mode?.parameters ?? []).map((field) => [field.name, field])
  )
  const fields = model.parameters
    .filter((field) => !mode?.omit?.includes(field.name))
    .map((field) => {
      const own = replaced.get(field.name)
      replaced.delete(field.name)
      return own ?? field
    })
  return [...fields, ...replaced.values()]
}

export type ModeSlots = {
  firstFrame: boolean
  lastFrame: boolean
  images: number
  minImages: number
  video: boolean
}

/** Which reference inputs a mode shows. */
export function modeSlots(mode: StudioMode | undefined): ModeSlots {
  const name = mode?.name ?? 'text'
  const takesImages = name === 'reference_images' || name === 'reference_video'
  return {
    firstFrame: name === 'first_frame' || name === 'first_last_frame',
    lastFrame: name === 'first_last_frame',
    images: takesImages ? (mode?.max_images ?? 0) : 0,
    minImages: name === 'reference_images' ? (mode?.min_images ?? 1) : 0,
    video: name === 'reference_video' || name === 'edit_video',
  }
}
