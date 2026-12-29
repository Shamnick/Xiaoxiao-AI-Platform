import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import type { MediaCatalogue, MediaModel } from '../api'
import { assetFromFile, assetFromUrl, safeCreateObjectUrl } from '../assets'
import { useDraftStore } from '../draft-store'
import { studioModes, type ModeName } from '../modes'
import { workFileName } from '../work-files'
import { readWorkFile, type Work } from '../work-store'

function modelWithMode(
  models: MediaModel[],
  medium: 'image' | 'video',
  chosen: string,
  mode: ModeName
): MediaModel | undefined {
  const able = models.filter((model) =>
    studioModes(model, medium).some((item) => item.name === mode)
  )
  return able.find((model) => model.name === chosen) ?? able[0]
}

export type WorkActions = {
  /** Brings the prompt and every setting of a work back into the form. */
  reuse: (work: Work) => void
  canEditImage: boolean
  canAnimate: boolean
  editImage: (work: Work) => Promise<void>
  animate: (work: Work) => Promise<void>
}

export function useWorkActions(
  catalogue: MediaCatalogue | undefined,
  onOpenForm: () => void
): WorkActions {
  const { t } = useTranslation()
  const drafts = useDraftStore((state) => state.drafts)
  const change = useDraftStore((state) => state.change)
  const setTab = useDraftStore((state) => state.setTab)
  const setAudioTask = useDraftStore((state) => state.setAudioTask)

  const editor = modelWithMode(
    catalogue?.image ?? [],
    'image',
    drafts.image.model,
    'reference_images'
  )
  const animator = modelWithMode(
    catalogue?.video ?? [],
    'video',
    drafts.video.model,
    'first_frame'
  )

  async function imageAsset(work: Work) {
    const blob = work.stored ? await readWorkFile(work.id) : undefined
    if (blob) {
      const file = new File([blob], workFileName(work, blob.type), {
        type: blob.type || 'image/png',
      })
      return assetFromFile(file, safeCreateObjectUrl(file))
    }
    if (work.url && /^https?:/.test(work.url)) return assetFromUrl(work.url)
    toast.error(t('This file is no longer available.'))
    return undefined
  }

  return {
    canEditImage: editor !== undefined,
    canAnimate: animator !== undefined,
    reuse(work) {
      setTab(work.medium)
      if (work.task) setAudioTask(work.task)
      change(work.medium, {
        model: work.model,
        mode: work.mode ?? 'text',
        params: { ...work.params },
        ...(work.task === 'transcription' ? {} : { prompt: work.prompt }),
      })
      onOpenForm()
    },
    async editImage(work) {
      const asset = await imageAsset(work)
      if (!asset || !editor) return
      setTab('image')
      change('image', {
        model: editor.name,
        mode: 'reference_images',
        refImages: [asset],
      })
      onOpenForm()
    },
    async animate(work) {
      const asset = await imageAsset(work)
      if (!asset || !animator) return
      setTab('video')
      change('video', {
        model: animator.name,
        mode: 'first_frame',
        firstFrame: asset,
      })
      onOpenForm()
    },
  }
}
