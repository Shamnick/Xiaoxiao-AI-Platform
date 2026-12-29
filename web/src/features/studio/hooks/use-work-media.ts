import { useEffect, useState } from 'react'

import { refreshVideoLink } from '../api'
import { readWorkFile, useWorkStore, type Work } from '../work-store'

type WorkMedia = {
  src?: string
  /** The file is gone: neither kept in this browser nor behind its link. */
  expired: boolean
  onError: () => void
}

/** The address a result is shown from, its stored file before its link. */
export function useWorkMedia(work: Work, visible = true): WorkMedia {
  const [file, setFile] = useState<{ id: string; url?: string }>()
  const [failure, setFailure] = useState<{ url?: string; final: boolean }>()
  const update = useWorkStore((state) => state.update)
  const { id, stored, url: link } = work

  useEffect(() => {
    if (!stored || !visible) return
    let current = true
    let objectUrl: string | undefined
    void readWorkFile(id).then((blob) => {
      if (!current) return
      if (blob) objectUrl = URL.createObjectURL(blob)
      setFile({ id, url: objectUrl })
    })
    return () => {
      current = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
      setFile(undefined)
    }
  }, [id, stored, visible])

  const loaded = !stored || file?.id === id
  const src = loaded ? (file?.url ?? link) : undefined
  const missing = loaded && work.status === 'done' && !src
  return {
    src: visible ? src : undefined,
    expired: missing || Boolean(failure?.final && failure.url === src),
    onError() {
      if (!src) return
      // Signed video links run out; the task hands out a new one once.
      if (work.medium !== 'video' || !work.taskId || failure) {
        setFailure({ url: src, final: true })
        return
      }
      setFailure({ url: src, final: false })
      refreshVideoLink(work.taskId)
        .then((url) => {
          if (!url || url === src) throw new Error('No new link')
          update(id, { url, stored: false })
        })
        .catch(() => setFailure({ url: src, final: true }))
    },
  }
}
