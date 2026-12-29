/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefCallback,
} from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import type { PetKind, PetPosition } from '../hooks/use-pet-motion'
import { PetArt } from './pet-art'

type PointerSample = PetPosition & { time: number }

// Types the message out letter by letter. Give it a key so that a new message
// starts from the beginning.
function TypedMessage(props: { message: string; reducedMotion: boolean }) {
  const { message, reducedMotion } = props
  const [length, setLength] = useState(0)
  useEffect(() => {
    if (reducedMotion) return
    let typed = 0
    const typing = window.setInterval(() => {
      typed += 1
      setLength(typed)
      if (typed >= message.length) window.clearInterval(typing)
    }, 38)
    return () => window.clearInterval(typing)
  }, [message, reducedMotion])
  return reducedMotion ? message : message.slice(0, length)
}

export function Pet({
  ref,
  ...props
}: {
  kind: PetKind
  position: PetPosition
  active: boolean
  reducedMotion: boolean
  sleeping: boolean
  thinking: boolean
  chatOpen: boolean
  /** The pet is pointed at or focused, so it is the one to speak. */
  onNotice: () => void
  onChat: () => void
  ref: RefCallback<HTMLButtonElement>
  onGrab: () => PetPosition
  onDrag: (position: PetPosition) => void
  onRelease: (velocity: PetPosition) => void
  message: string
  name: string
}) {
  const { t } = useTranslation()
  const start = useRef<(PointerSample & { id: number }) | null>(null)
  const moved = useRef(false)
  const samples = useRef<PointerSample[]>([])
  const grabOffset = useRef<PetPosition>({ x: 0, y: 0 })
  const [happy, setHappy] = useState(false)

  useEffect(() => {
    if (props.reducedMotion) return
    const handleMove = (event: globalThis.PointerEvent) => {
      const bounds = document
        .querySelector<HTMLButtonElement>(`#xx-pet-${props.kind}`)
        ?.getBoundingClientRect()
      if (!bounds) return
      const dx = event.clientX - (bounds.left + bounds.width / 2)
      const dy = event.clientY - (bounds.top + bounds.height / 2)
      setHappy(Math.hypot(dx, dy) < 170)
      const pupils = document.querySelector(
        `#xx-pet-${props.kind} .xx-pet-pupils`
      )
      if (pupils) {
        const angle = Math.atan2(dy, dx)
        pupils.setAttribute(
          'transform',
          `translate(${(Math.cos(angle) * 3.5).toFixed(1)} ${(Math.sin(angle) * 2.5).toFixed(1)})`
        )
      }
    }
    window.addEventListener('pointermove', handleMove, { passive: true })
    return () => window.removeEventListener('pointermove', handleMove)
  }, [props.kind, props.reducedMotion])

  useEffect(() => {
    if (props.reducedMotion || !happy) return
    const timeout = window.setTimeout(() => setHappy(false), 4200)
    return () => window.clearTimeout(timeout)
  }, [happy, props.reducedMotion])

  function handlePointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    if (start.current || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const sample = { x: event.clientX, y: event.clientY, time: event.timeStamp }
    const position = props.onGrab()
    grabOffset.current = {
      x: position.x - event.clientX,
      y: position.y - event.clientY,
    }
    moved.current = false
    start.current = { ...sample, id: event.pointerId }
    samples.current = [sample]
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!start.current || start.current.id !== event.pointerId) return
    if (
      Math.hypot(
        event.clientX - start.current.x,
        event.clientY - start.current.y
      ) > 8
    ) {
      moved.current = true
    }
    const position = {
      x: event.clientX + grabOffset.current.x,
      y: event.clientY + grabOffset.current.y,
    }
    props.onDrag(position)
    samples.current.push({
      x: event.clientX,
      y: event.clientY,
      time: event.timeStamp,
    })
    if (samples.current.length > 7) samples.current.shift()
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!start.current || start.current.id !== event.pointerId) return
    const sample = { x: event.clientX, y: event.clientY, time: event.timeStamp }
    samples.current.push(sample)
    const distance = Math.hypot(
      sample.x - start.current.x,
      sample.y - start.current.y
    )
    const first = samples.current[0]
    const last = samples.current.at(-1)
    const elapsed = first && last ? Math.max(16, last.time - first.time) : 16
    const velocity =
      first && last
        ? {
            x: ((last.x - first.x) / elapsed) * 16.7,
            y: ((last.y - first.y) / elapsed) * 16.7,
          }
        : { x: 0, y: 0 }
    moved.current ||= distance > 8 || event.type !== 'pointerup'
    if (event.type === 'pointerup' && moved.current) {
      props.onRelease(velocity)
    } else {
      props.onRelease({ x: 0, y: 0 })
    }
    start.current = null
  }

  return (
    <button
      id={`xx-pet-${props.kind}`}
      type='button'
      ref={ref}
      className={cn(
        `xx-pet xx-pet-${props.kind}`,
        props.active && !props.chatOpen && 'is-active',
        props.thinking && 'is-thinking'
      )}
      style={{ left: props.position.x, top: props.position.y }}
      aria-label={t('Chat with {{name}}', { name: props.name })}
      aria-haspopup='dialog'
      aria-expanded={props.chatOpen}
      onPointerEnter={props.onNotice}
      onFocus={props.onNotice}
      onClick={(event) => {
        if (event.detail && moved.current) return
        setHappy(true)
        props.onChat()
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onLostPointerCapture={handlePointerUp}
    >
      <span className='xx-pet-bubble' aria-live='polite'>
        {props.active && !props.chatOpen && (
          <TypedMessage
            key={props.message}
            message={props.message}
            reducedMotion={props.reducedMotion}
          />
        )}
      </span>
      {props.sleeping && (
        <span className='xx-pet-zzz' aria-hidden='true'>
          Z z z
        </span>
      )}
      <PetArt kind={props.kind} happy={happy} sleeping={props.sleeping} />
    </button>
  )
}
