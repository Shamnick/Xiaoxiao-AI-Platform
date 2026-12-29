import { create } from 'zustand'

import type { AudioTask, Medium } from './api'
import type { ModeName } from './modes'
import type { AssetItem } from './params'

export type Draft = {
  prompt: string
  model: string
  mode: ModeName
  params: Record<string, string>
  count: number
  customJson: string
  firstFrame: AssetItem | null
  lastFrame: AssetItem | null
  mask: AssetItem | null
  refImages: AssetItem[]
  refVideo: AssetItem | null
  audioFile: File | null
}

type DraftState = {
  tab: Medium
  audioTask: AudioTask
  drafts: Record<Medium, Draft>
  setTab: (tab: Medium) => void
  setAudioTask: (task: AudioTask) => void
  change: (medium: Medium, change: Partial<Draft>) => void
  reset: () => void
}

const MEDIA: readonly Medium[] = ['image', 'video', 'audio']

function isMedium(value: string): value is Medium {
  return MEDIA.some((medium) => medium === value)
}

function readSession(field: string): string {
  try {
    return sessionStorage.getItem(`studio.draft.${field}`) ?? ''
  } catch {
    return ''
  }
}

function saveSession(field: string, value: string) {
  try {
    sessionStorage.setItem(`studio.draft.${field}`, value)
  } catch {
    return
  }
}

function readDraft(medium: Medium): Draft {
  const draft: Draft = {
    prompt: readSession(medium),
    model: '',
    mode: 'text',
    params: {},
    count: 1,
    customJson: '',
    firstFrame: null,
    lastFrame: null,
    mask: null,
    refImages: [],
    refVideo: null,
    audioFile: null,
  }
  try {
    const saved = JSON.parse(readSession(`${medium}.settings`) || '{}')
    if (typeof saved.model === 'string') draft.model = saved.model
    if (saved.params && typeof saved.params === 'object') {
      draft.params = Object.fromEntries(
        Object.entries(saved.params).filter(
          (entry): entry is [string, string] => typeof entry[1] === 'string'
        )
      )
    }
  } catch {
    return draft
  }
  return draft
}

function readState() {
  const tab = readSession('mode')
  return {
    tab: isMedium(tab) ? tab : 'image',
    audioTask: 'speech' as AudioTask,
    drafts: {
      image: readDraft('image'),
      video: readDraft('video'),
      audio: readDraft('audio'),
    },
  }
}

/**
 * What the viewer is composing, one draft per medium. The text and settings
 * survive signing in; files live only as long as the page.
 */
export const useDraftStore = create<DraftState>()((set, get) => ({
  ...readState(),
  setTab(tab) {
    saveSession('mode', tab)
    set({ tab })
  },
  setAudioTask(audioTask) {
    set({ audioTask })
  },
  change(medium, change) {
    const draft = { ...get().drafts[medium], ...change }
    set({ drafts: { ...get().drafts, [medium]: draft } })
    if (change.prompt !== undefined) saveSession(medium, draft.prompt)
    if (change.model !== undefined || change.params !== undefined) {
      const { model, params } = draft
      saveSession(`${medium}.settings`, JSON.stringify({ model, params }))
    }
  },
  reset() {
    set(readState())
  },
}))
