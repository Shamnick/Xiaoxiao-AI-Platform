import { useEffect, useRef } from 'react'

export type PetKind = 'crab' | 'robot'
export type PetPosition = { x: number; y: number }
type PetBody = {
  position: PetPosition
  velocity: PetPosition
  target: PetPosition
  thrown: boolean
  dragging: boolean
  nextWander: number
  rotation: number
}
type Star = PetPosition & { vx: number; vy: number; life: number; color: string }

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
    rotation: 0,
  }
}

export function constrainPet(position: PetPosition): PetPosition {
  return {
    x: Math.max(58, Math.min(Math.max(58, window.innerWidth - 58), position.x)),
    y: Math.max(140, Math.min(Math.max(140, window.innerHeight - 72), position.y)),
  }
}

export function usePetMotion(props: {
  reducedMotion: boolean
  sleeping: boolean
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const elements = useRef<Record<PetKind, HTMLButtonElement | null>>({ crab: null, robot: null })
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
    const kinds: PetKind[] = ['crab', 'robot']

    const paintPet = (kind: PetKind): void => {
      const element = elements.current[kind]
      const body = bodies.current[kind]
      if (!element) return
      element.style.left = `${body.position.x}px`
      element.style.top = `${body.position.y}px`
      element.style.setProperty('--pet-rotation', `${body.rotation}deg`)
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
        bodies.current[kind].position = constrainPet(bodies.current[kind].position)
        paintPet(kind)
      }
    }

    const emitStars = (kind: PetKind, position: PetPosition, count: number): void => {
      if (!context) return
      for (let index = 0; index < count && stars.length < 140; index += 1) {
        stars.push({ ...position, vx: (Math.random() - 0.5) * 3, vy: Math.random() * 2, life: 1, color: kind === 'crab' ? '#fbbf24' : '#22d3ee' })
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
          if (Math.abs(velocity.x) + Math.abs(velocity.y) < 2.4 && bounded.y >= window.innerHeight - 150) {
            body.thrown = false
            body.nextWander = now + 1200
            body.target = { ...bounded }
          }
        } else {
          if (now >= body.nextWander) {
            // They stroll along the bottom edge, clear of the text above it and,
            // in the two-column layout, of the terminal on the right.
            const reach = window.innerWidth >= 960 ? window.innerWidth * 0.5 : window.innerWidth - 100
            body.target = constrainPet({ x: 100 + Math.random() * Math.max(0, reach - 100), y: window.innerHeight - 72 - Math.random() * 60 })
            body.nextWander = now + 2000
          }
          const ease = 1 - Math.pow(0.972, delta)
          velocity.x = (body.target.x - position.x) * ease
          velocity.y = (body.target.y - position.y) * ease
          position.x += velocity.x
          position.y += velocity.y
          body.rotation *= Math.pow(0.9, delta)
        }
        if (Math.hypot(velocity.x, velocity.y) > 0.4) emitStars(kind, body.position, 1)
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
    fit()
    syncVisibility()
    window.addEventListener('resize', fit)
    document.addEventListener('visibilitychange', syncVisibility)
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('resize', fit)
      document.removeEventListener('visibilitychange', syncVisibility)
      if (context) context.clearRect(0, 0, window.innerWidth, window.innerHeight)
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
    body.velocity = { x: Math.max(-52, Math.min(52, velocity.x * 1.15)), y: Math.max(-52, Math.min(52, velocity.y * 1.15)) }
    body.target = { ...body.position }
    body.nextWander = performance.now() + 800
  }

  return { canvasRef, elements, grab, drag, release }
}
