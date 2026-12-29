import {
  Film,
  GalleryHorizontalEnd,
  Image as ImageIcon,
  Images,
  Scissors,
  Type,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { Medium } from '../api'
import type { ModeName } from '../modes'

// Translation keys, also registered in src/i18n/static-keys.ts.
export const MODES: Record<
  ModeName,
  { icon: LucideIcon; labelKey: string; hintKey?: string }
> = {
  text: { icon: Type, labelKey: 'Text to video' },
  first_frame: {
    icon: ImageIcon,
    labelKey: 'First frame',
    hintKey: 'The video starts from your picture.',
  },
  first_last_frame: {
    icon: GalleryHorizontalEnd,
    labelKey: 'First and last frame',
    hintKey: 'The video moves from the first picture to the last.',
  },
  reference_images: {
    icon: Images,
    labelKey: 'Reference images',
    hintKey: 'People, objects and style are taken from your pictures.',
  },
  reference_video: {
    icon: Film,
    labelKey: 'Reference video',
    hintKey: 'Movement and style are taken from your video.',
  },
  edit_video: {
    icon: Scissors,
    labelKey: 'Edit video',
    hintKey: 'Describe what to change in your video.',
  },
}

export function useModeLabel() {
  const { t } = useTranslation()
  return (mode: ModeName, medium: Medium): string => {
    if (medium === 'image') {
      return mode === 'text' ? t('Text to image') : t('Image to image')
    }
    return t(MODES[mode].labelKey)
  }
}
