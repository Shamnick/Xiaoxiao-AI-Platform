import { useEffect, useRef } from 'react'

import {
  constrainPet,
  coveredContent,
  findFreeSpot,
  readContentBoxes,
  type PetPosition,
} from '../lib/pet-spots'

export type { PetPosition }
export type PetKind = 'crab' | 'robot'
type PetBody = {
  position: PetPosition
  velocity: PetPosition
  target: PetPosition
  thrown: boolean
  dragging: boolean
  /** When the pet next goes for a stroll. */
  nextWander: number
  /** When it next checks that it is not standing on something. */
  nextLook: number
  hurrying: boolean
  rotation: number
}
type Star = PetPosition & {
  vx: number
  vy: number
  life: number
  color: string
}

// Perches sit below the public header so the resting pets never overlap the
// brand block in the top-left corner.
export const petPerches = {
  crab: { x: 150, y: 330 },
  robot: { x: 228, y: 330 },
} as const satisfies Record<PetKind, PetPosition>

function createPetBody(kind: PetKind): PetBody {
  return {
    position: { ...petPerches[kind] },
    target: { ...petPerches[kind] },
    velocity: { x: 0, y: 0 },
    thrown: false,
    dragging: false,
    nextWander: 0,
    nextLook: 0,
    hurrying: false,
    rotation: 0,
  }
}

const WALKING_SPEED = 3.4
/** Used to get out of the way. */
const HURRYING_SPEED = 11
const LOOK_INTERVAL = 500
const REST_TIME = 6000
/** The page is still filling in, so the pets may pop up elsewhere. */
const ARRIVAL_TIME = 2000
/** A pet does not walk off while the mouse is this close to it. */
const POLITE_DISTANCE = 120

export function usePetMotion(props: {
  reducedMotion: boolean
  sleeping: boolean
  /** The pet that is in a conversation stays where it is. */
  talking: PetKind | null
}) {
  const talking = useRef(props.talking)
  useEffect(() => {
    talking.current = props.talking
  }, [props.talking])

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const elements = useRef<Record<PetKind, HTMLButtonElement | null>>({
    crab: null,
    robot: null,
  })
  const bodies = useRef<Record<PetKind, PetBody>>({
    crab: createPetBody('crab'),
    robot: createPetBody('robot'),
  })

  useEffect(() => {
    const canvas = canvasRef.current
    const context = !props.reducedMotion && canvas?.getContext('2d')
    let stars: Star[] = []
    let frame = 0
    let previous = performance.now()
    const arrival = previous
    const pointer = { x: Infinity, y: Infinity }
    let settle: number | undefined
    const kinds: PetKind[] = ['crab', 'robot']

    const paintPet = (kind: PetKind): void => {
      const element = elements.current[kind]
      const body = bodies.current[kind]
      if (!element) return
      element.style.left = `${body.position.x}px`
      element.style.top = `${body.position.y}px`
      element.style.setProperty('--pet-rotation', `${body.rotation}deg`)
      const isWalking =
        Math.hypot(body.velocity.x, body.velocity.y) > 0.4 && !body.dragging
      element.toggleAttribute('data-walking', isWalking && !props.reducedMotion)
      // Near the sides the speech bubble opens towards the middle.
      let side = 'center'
      if (body.position.x < 170) side = 'start'
      if (body.position.x > window.innerWidth - 170) side = 'end'
      element.dataset.bubble = side
    }

    // Finds a better place when the pet covers something and one exists.
    const findBetterSpot = (kind: PetKind): PetPosition | null => {
      const body = bodies.current[kind]
      const element = elements.current[kind]
      if (!element) return null
      const size = { width: element.offsetWidth, height: element.offsetHeight }
      const content = readContentBoxes()
      const covered = coveredContent(body.position, size, content)
      if (covered === 0) return null
      const companion = kind === 'crab' ? 'robot' : 'crab'
      const spot = findFreeSpot({
        from: body.position,
        size,
        content,
        companion: bodies.current[companion].target,
      })
      return coveredContent(spot, size, content) < covered * 0.6 ? spot : null
    }

    const fit = (): void => {
      if (canvas && context) {
        const ratio = Math.min(window.devicePixelRatio || 1, 2)
        canvas.width = Math.round(window.innerWidth * ratio)
        canvas.height = Math.round(window.innerHeight * ratio)
        context.setTransform(ratio, 0, 0, ratio, 0, 0)
      }
      for (const kind of kinds) {
        if (props.reducedMotion) {
          bodies.current[kind].thrown = false
          bodies.current[kind].rotation = 0
        }
        bodies.current[kind].position = constrainPet(
          bodies.current[kind].position
        )
        paintPet(kind)
      }
    }

    const emitStars = (
      kind: PetKind,
      position: PetPosition,
      count: number
    ): void => {
      if (!context) return
      for (let index = 0; index < count && stars.length < 140; index += 1) {
        stars.push({
          ...position,
          vx: (Math.random() - 0.5) * 3,
          vy: Math.random() * 2,
          life: 1,
          color: kind === 'crab' ? '#fbbf24' : '#22d3ee',
        })
      }
    }

    const advancePet = (kind: PetKind, now: number, delta: number): void => {
      const body = bodies.current[kind]
      const position = body.position
      const velocity = body.velocity
      if (!body.dragging && !props.sleeping) {
        if (body.thrown) {
          position.x += velocity.x * delta
          position.y += velocity.y * delta
          velocity.y += 0.55 * delta
          velocity.x *= Math.pow(0.996, delta)
          body.rotation += velocity.x * 0.55 * delta
          const bounded = constrainPet(position)
          const hitX = bounded.x !== position.x
          const hitY = bounded.y !== position.y
          if (hitX) velocity.x *= -0.55
          if (hitY) velocity.y *= -0.55
          if (hitX || hitY) emitStars(kind, bounded, 9)
          body.position = bounded
          if (
            Math.abs(velocity.x) + Math.abs(velocity.y) < 2.4 &&
            bounded.y >= window.innerHeight - 150
          ) {
            body.thrown = false
            body.nextWander = now + 1200
            body.nextLook = body.nextWander
            body.target = { ...bounded }
          }
        } else {
          const isPolite =
            talking.current === kind ||
            Math.hypot(pointer.x - position.x, pointer.y - position.y) <
              POLITE_DISTANCE
          if (!isPolite && now >= body.nextLook) {
            body.nextLook = now + LOOK_INTERVAL
            const better = findBetterSpot(kind)
            if (better) {
              body.target = better
              body.hurrying = true
              body.nextWander = now + REST_TIME
              if (now - arrival < ARRIVAL_TIME) body.position = { ...better }
            }
          }
          if (!isPolite && now >= body.nextWander) {
            const element = elements.current[kind]
            const companion = kind === 'crab' ? 'robot' : 'crab'
            body.target = findFreeSpot({
              from: position,
              size: {
                width: element?.offsetWidth ?? 0,
                height: element?.offsetHeight ?? 0,
              },
              content: readContentBoxes(),
              companion: bodies.current[companion].target,
            })
            body.nextWander = now + REST_TIME + Math.random() * REST_TIME
          }
          if (isPolite) body.target = { ...position }
          const dx = body.target.x - body.position.x
          const dy = body.target.y - body.position.y
          const distance = Math.hypot(dx, dy)
          if (distance <= 0.5) body.hurrying = false
          const speed = body.hurrying ? HURRYING_SPEED : WALKING_SPEED
          // Walks at a steady pace and slows down for the last few steps.
          const pace = Math.min(speed * delta, distance * 0.12 * delta)
          velocity.x = distance > 0.5 ? (dx / distance) * pace : 0
          velocity.y = distance > 0.5 ? (dy / distance) * pace : 0
          body.position.x += velocity.x
          body.position.y += velocity.y
          body.rotation += velocity.x * 0.1
          body.rotation *= Math.pow(0.9, delta)
        }
        if (Math.hypot(velocity.x, velocity.y) > 0.4 && Math.random() < 0.6) {
          emitStars(kind, body.position, 1)
        }
      }
    }
    const animate = (now: number): void => {
      const delta = Math.min(2, Math.max(0, (now - previous) / 16.7))
      previous = now
      for (const kind of kinds) {
        advancePet(kind, now, delta)
        paintPet(kind)
      }
      if (context) {
        context.clearRect(0, 0, window.innerWidth, window.innerHeight)
        for (const star of stars) {
          star.life -= 0.025 * delta
          star.x += star.vx * delta
          star.y += star.vy * delta
          context.globalAlpha = Math.max(0, star.life) * 0.85
          context.fillStyle = star.color
          context.beginPath()
          for (let point = 0; point < 10; point += 1) {
            const angle = (point * Math.PI) / 5
            const radius = (point % 2 === 0 ? 5 : 2.2) * Math.max(0, star.life)
            const x = star.x + Math.cos(angle) * radius
            const y = star.y + Math.sin(angle) * radius
            if (point === 0) context.moveTo(x, y)
            else context.lineTo(x, y)
          }
          context.closePath()
          context.fill()
        }
        stars = stars.filter((star) => star.life > 0)
        context.globalAlpha = 1
      }
      frame = window.requestAnimationFrame(animate)
    }

    const syncVisibility = (): void => {
      window.cancelAnimationFrame(frame)
      if (document.hidden || props.reducedMotion || props.sleeping) return
      previous = performance.now()
      frame = window.requestAnimationFrame(animate)
    }
    // Without animation the pets still step aside, once the page has settled.
    const stepAside = (): void => {
      window.clearTimeout(settle)
      settle = window.setTimeout(() => {
        for (const kind of kinds) {
          const better = talking.current === kind ? null : findBetterSpot(kind)
          if (!better) continue
          bodies.current[kind].position = better
          bodies.current[kind].target = { ...better }
          paintPet(kind)
        }
      }, 400)
    }
    const trackPointer = (event: PointerEvent): void => {
      pointer.x = event.pointerType === 'touch' ? Infinity : event.clientX
      pointer.y = event.clientY
    }
    fit()
    syncVisibility()
    // The page grows when its content arrives, which counts as a change too.
    const pageObserver = new ResizeObserver(stepAside)
    if (props.reducedMotion) {
      pageObserver.observe(document.body)
      window.addEventListener('scroll', stepAside, { passive: true })
    }
    window.addEventListener('pointermove', trackPointer, { passive: true })
    window.addEventListener('resize', fit)
    document.addEventListener('visibilitychange', syncVisibility)
    return () => {
      window.cancelAnimationFrame(frame)
      window.clearTimeout(settle)
      pageObserver.disconnect()
      window.removeEventListener('scroll', stepAside)
      window.removeEventListener('pointermove', trackPointer)
      window.removeEventListener('resize', fit)
      document.removeEventListener('visibilitychange', syncVisibility)
      if (context) {
        context.clearRect(0, 0, window.innerWidth, window.innerHeight)
      }
    }
  }, [props.reducedMotion, props.sleeping])

  function grab(kind: PetKind): PetPosition {
    const body = bodies.current[kind]
    body.dragging = true
    body.thrown = false
    body.velocity = { x: 0, y: 0 }
    return { ...body.position }
  }

  function drag(kind: PetKind, position: PetPosition): void {
    const body = bodies.current[kind]
    body.position = constrainPet(position)
    const element = elements.current[kind]
    if (!element) return
    element.style.left = `${body.position.x}px`
    element.style.top = `${body.position.y}px`
  }

  function release(kind: PetKind, velocity: PetPosition): void {
    const body = bodies.current[kind]
    body.dragging = false
    body.thrown = !props.reducedMotion && Math.hypot(velocity.x, velocity.y) > 8
    body.velocity = {
      x: Math.max(-52, Math.min(52, velocity.x * 1.15)),
      y: Math.max(-52, Math.min(52, velocity.y * 1.15)),
    }
    body.target = { ...body.position }
    // Someone put it here on purpose, so it stays for a while.
    body.nextWander = performance.now() + REST_TIME
    body.nextLook = body.nextWander
  }

  return { canvasRef, elements, grab, drag, release }
}
