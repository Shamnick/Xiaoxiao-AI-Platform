import { create } from 'zustand'

import {
  failureText,
  generateImages,
  generateSpeech,
  generateVideo,
  isTaskPending,
  pollVideo,
  transcribeAudio,
  type AudioTask,
  type MediaInput,
  type Medium,
} from './api'
import { createId } from './assets'
import type { ModeName } from './modes'
import {
  deleteWorks,
  readFile,
  readWorks,
  writeFile,
  writeWorks,
} from './work-db'

export type WorkStatus = 'running' | 'done' | 'failed'

/** One result of the studio: a single image, video, recording or transcript. */
export type Work = {
  id: string
  userId: number
  /** Works of one click share a batch. */
  batch: string
  medium: Medium
  task?: AudioTask
  status: WorkStatus
  createdAt: number
  /** When it was last sent again. */
  startedAt?: number
  model: string
  prompt: string
  mode?: ModeName
  params: Record<string, string>
  /** Width divided by height, corrected once the file is loaded. */
  ratio: number
  width?: number
  height?: number
  taskId?: string
  progress?: number
  error?: string
  url?: string
  text?: string
  /** The file itself is kept in this browser. */
  stored?: boolean
  /** The media type of the stored file. */
  type?: string
  favorite?: boolean
}

export type StudioJob = {
  userId: number
  medium: Medium
  task?: AudioTask
  model: string
  prompt: string
  mode?: ModeName
  params: Record<string, string>
  ratio: number
  payload: MediaInput
  /** Results one request returns, and how many requests to send. */
  perRequest: number
  requests: number
  file?: File
}

/** Some video models answer with an animated picture. */
export function isPicture(work: Work): boolean {
  return work.medium === 'image' || Boolean(work.type?.startsWith('image/'))
}

type WorkState = {
  userId: number | null
  loaded: boolean
  works: Work[]
  open: (userId: number | null) => Promise<void>
  start: (job: StudioJob) => string[]
  retry: (id: string) => void
  canRetry: (id: string) => boolean
  update: (id: string, change: Partial<Work>) => void
  setFavorite: (ids: string[], favorite: boolean) => void
  remove: (ids: string[]) => void
}

// Requests in flight and the jobs that can be sent again. They belong to this
// page load: a request cannot survive it, and its files are not persisted.
const controllers = new Map<string, AbortController>()
const jobs = new Map<string, StudioJob>()

// Files the browser refused to store, playable until the page is closed.
const unstoredFiles = new Map<string, Blob>()

export async function readWorkFile(id: string): Promise<Blob | undefined> {
  return unstoredFiles.get(id) ?? readFile(id)
}

const INTERRUPTED =
  'The page was closed before the result arrived. The request may still have been charged.'

async function keepFile(url: string): Promise<Blob | undefined> {
  try {
    const response = await fetch(url, { credentials: 'omit' })
    if (!response.ok) return undefined
    const file = await response.blob()
    return file.size > 0 ? file : undefined
  } catch {
    // Providers may not allow scripts to read their links; the link stays.
    return undefined
  }
}

export const useWorkStore = create<WorkState>()((set, get) => {
  function update(id: string, change: Partial<Work>) {
    const next = get().works.map((work) =>
      work.id === id ? { ...work, ...change } : work
    )
    set({ works: next })
    const changed = next.find((work) => work.id === id)
    // Progress moves every few seconds and is worthless after a reload.
    if (changed && !(Object.keys(change).join() === 'progress')) {
      void writeWorks([changed])
    }
  }

  async function finish(id: string, change: Partial<Work>, file?: Blob) {
    update(id, {
      ...change,
      status: 'done',
      progress: undefined,
      error: undefined,
    })
    const blob = file ?? (change.url ? await keepFile(change.url) : undefined)
    if (!blob) return
    if (!(await writeFile(id, blob))) {
      if (file) unstoredFiles.set(id, blob)
      update(id, { stored: Boolean(file) })
      return
    }
    // A data URL would otherwise be stored twice, and copied on every change.
    const inline = change.url?.startsWith('data:')
    update(id, {
      stored: true,
      type: blob.type,
      ...(inline ? { url: undefined } : {}),
    })
  }

  // One request fails as a whole, so one tile is left to tell and to retry it.
  function fail(ids: string[], error: unknown) {
    const [first, ...rest] = ids
    update(first, {
      status: 'failed',
      progress: undefined,
      error: failureText(error),
      // A refused or failed task cannot be asked for again.
      ...(isTaskPending(error) ? {} : { taskId: undefined }),
    })
    if (rest.length === 0) return
    set({ works: get().works.filter((work) => !rest.includes(work.id)) })
    void deleteWorks(rest)
  }

  async function execute(ids: string[], job: StudioJob) {
    const controller = new AbortController()
    for (const id of ids) controllers.set(id, controller)
    const { signal } = controller
    try {
      if (job.medium === 'audio') {
        if (job.task === 'transcription' && job.file) {
          const text = await transcribeAudio(job.payload, job.file, signal)
          await finish(ids[0], { text })
        } else {
          const audio = await generateSpeech(job.payload, signal)
          await finish(ids[0], {}, audio)
        }
        return
      }
      const urls =
        job.medium === 'image'
          ? await generateImages(job.payload, signal)
          : await generateVideo(
              job.payload,
              signal,
              (taskId) => update(ids[0], { taskId }),
              (progress) => update(ids[0], { progress })
            )
      settle(ids, urls)
    } catch (error) {
      const known = new Set(get().works.map((work) => work.id))
      const left = ids.filter((id) => known.has(id))
      if (!signal.aborted && left.length > 0) fail(left, error)
    } finally {
      for (const id of ids) controllers.delete(id)
    }
  }

  // A provider may return fewer or more results than the tiles that wait, and
  // the viewer may have deleted some of those meanwhile.
  function settle(ids: string[], urls: string[]) {
    const { works } = get()
    const last = works.filter((work) => ids.includes(work.id)).at(-1)
    if (!last) return
    const unused = new Set(ids.slice(urls.length))
    const extra = urls.slice(ids.length).map(() => ({
      ...last,
      id: createId('work'),
    }))
    if (extra.length > 0 || unused.size > 0) {
      set({
        works: works
          .flatMap((work) => (work === last ? [work, ...extra] : [work]))
          .filter((work) => !unused.has(work.id)),
      })
      void deleteWorks([...unused])
    }
    const kept = new Set(get().works.map((work) => work.id))
    const targets = [...ids, ...extra.map((work) => work.id)]
    for (const [index, url] of urls.entries()) {
      if (kept.has(targets[index])) void finish(targets[index], { url })
    }
  }

  async function resume(work: Work) {
    if (!work.taskId) return
    const controller = new AbortController()
    controllers.set(work.id, controller)
    try {
      const urls = await pollVideo(
        work.taskId,
        controller.signal,
        (progress) => update(work.id, { progress })
      )
      settle([work.id], urls)
    } catch (error) {
      if (!controller.signal.aborted) fail([work.id], error)
    } finally {
      controllers.delete(work.id)
    }
  }

  return {
    userId: null,
    loaded: false,
    works: [],
    update,
    async open(userId) {
      if (get().userId === userId) return
      for (const controller of controllers.values()) controller.abort()
      controllers.clear()
      jobs.clear()
      set({ userId, works: [], loaded: userId === null })
      if (userId === null) return
      const saved = await readWorks(userId)
      if (get().userId !== userId) return
      const started = new Set(get().works.map((work) => work.id))
      const works = saved
        .filter((work) => !started.has(work.id))
        .map((work): Work =>
          work.status === 'running' && !work.taskId
            ? { ...work, status: 'failed', error: INTERRUPTED }
            : work
        )
        .sort((left, right) => right.createdAt - left.createdAt)
      set({ works: [...get().works, ...works], loaded: true })
      for (const work of works) if (work.status === 'running') void resume(work)
    },
    start(job) {
      const batch = createId('batch')
      const createdAt = Date.now()
      const requests = Array.from({ length: job.requests }, () =>
        Array.from({ length: job.perRequest }, () => createId('work'))
      )
      const ids = requests.flat()
      const works = ids.map((id): Work => ({
        id,
        batch,
        createdAt,
        userId: job.userId,
        medium: job.medium,
        task: job.task,
        status: 'running',
        model: job.model,
        prompt: job.prompt,
        mode: job.mode,
        params: job.params,
        ratio: job.ratio,
      }))
      set({ works: [...works, ...get().works] })
      void writeWorks(works)
      for (const request of requests) {
        for (const id of request) jobs.set(id, { ...job, requests: 1 })
        void execute(request, job)
      }
      return ids
    },
    canRetry(id) {
      const work = get().works.find((item) => item.id === id)
      return Boolean(work?.taskId) || jobs.has(id)
    },
    retry(id) {
      const work = get().works.find((item) => item.id === id)
      if (!work || work.status !== 'failed') return
      if (work.taskId) {
        update(id, {
          status: 'running',
          error: undefined,
          startedAt: Date.now(),
        })
        void resume(work)
        return
      }
      const job = jobs.get(id)
      if (!job) return
      const again: Work = {
        ...work,
        status: 'running',
        error: undefined,
        startedAt: Date.now(),
      }
      const works = Array.from({ length: job.perRequest }, (_, index) =>
        index === 0 ? again : { ...again, id: createId('work') }
      )
      set({
        works: get().works.flatMap((item) => (item.id === id ? works : [item])),
      })
      void writeWorks(works)
      const ids = works.map((item) => item.id)
      for (const item of ids) jobs.set(item, job)
      void execute(ids, job)
    },
    setFavorite(ids, favorite) {
      const chosen = new Set(ids)
      const works = get().works.map((work) =>
        chosen.has(work.id) ? { ...work, favorite } : work
      )
      set({ works })
      void writeWorks(works.filter((work) => chosen.has(work.id)))
    },
    remove(ids) {
      const chosen = new Set(ids)
      set({ works: get().works.filter((work) => !chosen.has(work.id)) })
      for (const id of ids) {
        const controller = controllers.get(id)
        jobs.delete(id)
        unstoredFiles.delete(id)
        controllers.delete(id)
        // Tiles of one request share it: only the last one ends the wait.
        if (controller && ![...controllers.values()].includes(controller)) {
          controller.abort()
        }
      }
      void deleteWorks(ids)
    },
  }
})
