import { useEffect, useRef, useState } from 'react'

const RELEASE_MS = 1000

/**
 * Lets one submit through at a time and stays shut for a moment afterwards:
 * the form is free while results are generated, so a double click would
 * otherwise order, and charge, everything twice.
 */
export function useSubmitLock() {
  const [locked, setLocked] = useState(false)
  const held = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  return {
    locked,
    async run(action: () => void | Promise<void>) {
      if (held.current) return
      held.current = true
      setLocked(true)
      try {
        await action()
      } finally {
        timer.current = setTimeout(() => {
          held.current = false
          setLocked(false)
        }, RELEASE_MS)
      }
    },
  }
}
