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

import { useMediaQuery } from '@/hooks'
import '@/styles/home-pets.css'

import { petPerches, usePetMotion, type PetKind, type PetPosition } from '../hooks/use-pet-motion'

type PointerSample = PetPosition & { time: number }

const petName = '小小'
const defaultMessages = {
  crab: [
    'Hello! I am {{name}}, your little AI companion 🦀',
    'Patrolling the model universe. All systems nominal 🧠',
    'The gateway is ready. Pick a model and let us go ✨',
    'Keeping an eye on every request and response 🔐',
    'Need a hand? I am right here 🚀',
  ],
  robot: [
    'Systems online! {{name}} is ready to help ⚡',
    'All model channels are standing by 🤖',
    'Response stream looks good. Keep building ✨',
    'Secure connection established 🔐',
    'Ready when you are. Let us make something 🚀',
  ],
}

function PetArt(props: { kind: PetKind; happy: boolean; sleeping: boolean }) {
  let crabEyes = (
    <g className='xx-pet-pupils' fill='#1b2431'><rect x='45' y='56' width='11' height='20' /><rect x='84' y='56' width='11' height='20' /></g>
  )
  if (props.sleeping) {
    crabEyes = <g fill='#1b2431' opacity='.85'><rect x='40' y='62' width='20' height='7' /><rect x='80' y='62' width='20' height='7' /></g>
  }
  if (props.happy) {
    crabEyes = (
    <g fill='#1b2431'>
      <path d='M38 68h9v-8h8v-8h9v8h-8v8h-9v8h-9z' />
      <path d='M77 68h9v-8h8v-8h9v8h-8v8h-9v8h-9z' />
    </g>
    )
  }
  let robotEyes = (
    <g><circle cx='56' cy='47' r='7.5' fill='#22d3ee' /><circle cx='84' cy='47' r='7.5' fill='#ff4df6' /><circle cx='58.5' cy='44.5' r='2.4' fill='#e0faff' /><circle cx='86.5' cy='44.5' r='2.4' fill='#ffe0fc' /></g>
  )
  if (props.sleeping) {
    robotEyes = <g stroke='#22d3ee' strokeWidth='4' strokeLinecap='round' opacity='.8'><line x1='48' y1='47' x2='63' y2='47' /><line x1='77' y1='47' x2='92' y2='47' /></g>
  }
  if (props.happy) {
    robotEyes = (
    <g fill='none' strokeWidth='4' strokeLinecap='round'><path d='M48 50q8-9 16 0' stroke='#22d3ee' /><path d='M76 50q8-9 16 0' stroke='#ff4df6' /></g>
    )
  }
  if (props.kind === 'crab') {
    return (
      <svg className='xx-pet-art' viewBox='0 0 140 170' shapeRendering='crispEdges' aria-hidden='true'>
        <g className='xx-pet-rock'>
          <g fill='#ed8b5f'>
            <rect className='xx-pet-leg' x='34' y='108' width='10' height='14' />
            <rect className='xx-pet-leg' x='54' y='108' width='10' height='14' />
            <rect className='xx-pet-leg' x='76' y='108' width='10' height='14' />
            <rect className='xx-pet-leg' x='96' y='108' width='10' height='14' />
          </g>
          <g className='xx-pet-arm-left' fill='#ed8b5f'>
            <rect x='0' y='62' width='22' height='12' />
            <rect x='0' y='50' width='10' height='12' />
          </g>
          <g className='xx-pet-arm-right' fill='#ed8b5f'>
            <rect x='118' y='62' width='22' height='12' />
            <rect x='130' y='50' width='10' height='12' />
          </g>
          <rect x='38' y='28' width='12' height='10' fill='#ed8b5f' />
          <rect x='90' y='28' width='12' height='10' fill='#ed8b5f' />
          <rect x='30' y='38' width='80' height='10' fill='#ed8b5f' />
          <rect x='20' y='48' width='100' height='50' fill='#ed8b5f' />
          <rect x='30' y='98' width='80' height='12' fill='#d0704a' />
          <g className='xx-pet-eyes'>
            {crabEyes}
          </g>
        </g>
      </svg>
    )
  }

  return (
    <svg className='xx-pet-art' viewBox='0 0 140 170' aria-hidden='true'>
      <defs>
        <linearGradient id='xx-pet-robot-body' x1='0' y1='0' x2='0' y2='1'>
          <stop offset='0' stopColor='#9db1c9' />
          <stop offset='1' stopColor='#46566e' />
        </linearGradient>
      </defs>
      <g className='xx-pet-rock'>
        <line x1='70' y1='21' x2='70' y2='13' stroke='#8ea3bd' strokeWidth='3' strokeLinecap='round' />
        <circle cx='70' cy='9' r='4.4' fill='#ff4df6' />
        <rect className='xx-pet-leg' x='52' y='118' width='11' height='26' rx='5.5' fill='url(#xx-pet-robot-body)' />
        <rect className='xx-pet-leg' x='77' y='118' width='11' height='26' rx='5.5' fill='url(#xx-pet-robot-body)' />
        <g className='xx-pet-arm-left'><rect x='26' y='86' width='11' height='26' rx='5.5' fill='url(#xx-pet-robot-body)' /></g>
        <g className='xx-pet-arm-right'><rect x='103' y='86' width='11' height='26' rx='5.5' fill='url(#xx-pet-robot-body)' /></g>
        <rect x='42' y='79' width='56' height='44' rx='20' fill='url(#xx-pet-robot-body)' />
        <circle cx='70' cy='100' r='11' fill='none' stroke='rgba(34,211,238,.5)' strokeWidth='2' />
        <circle className='xx-pet-core' cx='70' cy='100' r='6.5' fill='#22d3ee' />
        <rect x='29' y='19' width='82' height='60' rx='28' fill='url(#xx-pet-robot-body)' />
        <rect x='22' y='38' width='8' height='20' rx='4' fill='#2f3d52' />
        <rect x='110' y='38' width='8' height='20' rx='4' fill='#2f3d52' />
        <rect x='40' y='29' width='60' height='40' rx='17' fill='#020617' />
        <rect x='40' y='29' width='60' height='40' rx='17' fill='none' stroke='rgba(34,211,238,.4)' strokeWidth='1.5' />
        <g className='xx-pet-eyes'>
          {robotEyes}
        </g>
        <rect x='64' y='58' width='12' height='3.5' rx='1.75' fill='#22d3ee' opacity='.85' />
      </g>
    </svg>
  )
}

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

function Pet({ ref, ...props }: {
  kind: PetKind
  position: PetPosition
  active: boolean
  reducedMotion: boolean
  sleeping: boolean
  onActivate: () => void
  ref: RefCallback<HTMLButtonElement>
  onGrab: () => PetPosition
  onDrag: (position: PetPosition) => void
  onRelease: (velocity: PetPosition) => void
  message: string
}) {
  const { t } = useTranslation()
  const start = useRef<(PointerSample & { id: number }) | null>(null)
  const moved = useRef(false)
  const samples = useRef<PointerSample[]>([])
  const grabOffset = useRef<PetPosition>({ x: 0, y: 0 })
  const [happy, setHappy] = useState(false)

  useEffect(() => {
    if (!props.active || props.reducedMotion) return
    const handleMove = (event: globalThis.PointerEvent) => {
      const bounds = document.querySelector<HTMLButtonElement>(`#xx-pet-${props.kind}`)?.getBoundingClientRect()
      if (!bounds) return
      const dx = event.clientX - (bounds.left + bounds.width / 2)
      const dy = event.clientY - (bounds.top + bounds.height / 2)
      setHappy(Math.hypot(dx, dy) < 170)
      const pupils = document.querySelector(`#xx-pet-${props.kind} .xx-pet-pupils`)
      if (pupils) {
        const angle = Math.atan2(dy, dx)
        pupils.setAttribute('transform', `translate(${(Math.cos(angle) * 3.5).toFixed(1)} ${(Math.sin(angle) * 2.5).toFixed(1)})`)
      }
    }
    window.addEventListener('pointermove', handleMove, { passive: true })
    return () => window.removeEventListener('pointermove', handleMove)
  }, [props.active, props.kind, props.reducedMotion])

  useEffect(() => {
    if (props.reducedMotion || !props.active) return
    const timeout = window.setTimeout(() => setHappy(false), 4200)
    return () => window.clearTimeout(timeout)
  }, [happy, props.active, props.reducedMotion])

  function handlePointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    if (start.current || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const sample = { x: event.clientX, y: event.clientY, time: performance.now() }
    const position = props.onGrab()
    grabOffset.current = { x: position.x - event.clientX, y: position.y - event.clientY }
    moved.current = false
    start.current = { ...sample, id: event.pointerId }
    samples.current = [sample]
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!start.current || start.current.id !== event.pointerId) return
    if (Math.hypot(event.clientX - start.current.x, event.clientY - start.current.y) > 8) moved.current = true
    const position = { x: event.clientX + grabOffset.current.x, y: event.clientY + grabOffset.current.y }
    props.onDrag(position)
    samples.current.push({ x: event.clientX, y: event.clientY, time: performance.now() })
    if (samples.current.length > 7) samples.current.shift()
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!start.current || start.current.id !== event.pointerId) return
    const sample = { x: event.clientX, y: event.clientY, time: performance.now() }
    samples.current.push(sample)
    const distance = Math.hypot(sample.x - start.current.x, sample.y - start.current.y)
    const first = samples.current[0]
    const last = samples.current.at(-1)
    const elapsed = first && last ? Math.max(16, last.time - first.time) : 16
    const velocity = first && last ? { x: ((last.x - first.x) / elapsed) * 16.7, y: ((last.y - first.y) / elapsed) * 16.7 } : { x: 0, y: 0 }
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
      className={`xx-pet xx-pet-${props.kind} ${props.active ? 'is-active' : ''}`}
      style={{ left: props.position.x, top: props.position.y }}
      aria-label={t('Say hello to {{name}}', { name: `${petName} ${props.kind === 'crab' ? '🦀' : '🤖'}` })}
      onClick={(event) => {
        if (event.detail && moved.current) return
        setHappy(true)
        props.onActivate()
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onLostPointerCapture={handlePointerUp}
    >
      <span className='xx-pet-bubble' aria-live='polite'>
        {props.active && (
          <TypedMessage key={props.message} message={props.message} reducedMotion={props.reducedMotion} />
        )}
      </span>
      {props.sleeping && <span className='xx-pet-zzz' aria-hidden='true'>Z z z</span>}
      <PetArt kind={props.kind} happy={happy} sleeping={props.sleeping} />
    </button>
  )
}

export function HomePets() {
  const { t } = useTranslation()
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [active, setActive] = useState<PetKind>('crab')
  const [sleeping, setSleeping] = useState(false)
  const [bubbleIndex, setBubbleIndex] = useState(0)
  const { canvasRef, elements, grab, drag, release } = usePetMotion({ reducedMotion, sleeping })
  const messages = defaultMessages[active]

  useEffect(() => {
    const updateSection = () => {
      // The page content may render after the pets do.
      const sections = [...document.querySelectorAll<HTMLElement>('[data-home-pet-section]')]
      const visible = sections.reduce((best, section, index) => {
        return section.getBoundingClientRect().top <= window.innerHeight * 0.48 ? index : best
      }, 0)
      setBubbleIndex(visible)
    }
    updateSection()
    window.addEventListener('scroll', updateSection, { passive: true })
    window.addEventListener('resize', updateSection)
    return () => {
      window.removeEventListener('scroll', updateSection)
      window.removeEventListener('resize', updateSection)
    }
  }, [])

  const key = messages[Math.min(bubbleIndex, messages.length - 1)]
  const message = key ? t(key, { name: petName }) : ''

  useEffect(() => {
    if (reducedMotion) return
    let idle = window.setTimeout(() => setSleeping(true), 12000)
    const resetIdle = () => {
      setSleeping(false)
      window.clearTimeout(idle)
      idle = window.setTimeout(() => setSleeping(true), 12000)
    }
    window.addEventListener('pointerdown', resetIdle, { passive: true })
    window.addEventListener('pointermove', resetIdle, { passive: true })
    window.addEventListener('scroll', resetIdle, { passive: true })
    window.addEventListener('keydown', resetIdle)
    return () => {
      window.clearTimeout(idle)
      window.removeEventListener('pointerdown', resetIdle)
      window.removeEventListener('pointermove', resetIdle)
      window.removeEventListener('scroll', resetIdle)
      window.removeEventListener('keydown', resetIdle)
    }
  }, [reducedMotion])

  return (
    <div className='xx-home-pets' role='group' aria-label={t('AI companions')}>
      <canvas ref={canvasRef} className='xx-pet-stars' aria-hidden='true' />
      {(['crab', 'robot'] as const).map((kind) => (
        <Pet
          key={kind}
          kind={kind}
          position={petPerches[kind]}
          active={active === kind}
          reducedMotion={reducedMotion}
          sleeping={sleeping && !reducedMotion}
          message={message}
          ref={(element) => { elements.current[kind] = element }}
          onGrab={() => grab(kind)}
          onDrag={(position) => drag(kind, position)}
          onRelease={(velocity) => release(kind, velocity)}
          onActivate={() => { setActive(kind); setSleeping(false) }}
        />
      ))}
    </div>
  )
}
