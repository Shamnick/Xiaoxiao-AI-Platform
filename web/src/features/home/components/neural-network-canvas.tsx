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
import { useEffect, useRef } from 'react'

const MIN_NODES = 18
const MAX_NODES = 70
const LINK_DISTANCE = 150
const POINTER_RADIUS = 190
const POINTER_PULL = 0.012
const MAX_SPEED = 0.42

/** 控制台只有深色主题，画布配色随之固定。 */
const PALETTE = {
  node: '34, 211, 238',
  link: '34, 211, 238',
  nodeAlpha: 0.75,
  linkAlpha: 0.2,
} as const

type Node = { x: number; y: number; vx: number; vy: number; radius: number; glow: number }

function createNodes(width: number, height: number, count: number): Node[] {
  return Array.from({ length: count }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    vx: (Math.random() - 0.5) * MAX_SPEED,
    vy: (Math.random() - 0.5) * MAX_SPEED,
    radius: 1 + Math.random() * 1.4,
    glow: 0,
  }))
}

function nodeCountFor(width: number, height: number): number {
  const scaled = Math.round((width * height) / 14000)
  return Math.min(MAX_NODES, Math.max(MIN_NODES, scaled))
}

/**
 * Decorative neural-network backdrop for the hero: drifting nodes linked when
 * they come within range, with a light pull towards the pointer. Renders a
 * single static frame when the user prefers reduced motion, pauses while the
 * tab is hidden, and releases every listener on unmount.
 */
export function NeuralNetworkCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const nebulaRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d')
    if (!context) return

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const pointer = { x: 0, y: 0, active: false }
    const trail: { x: number; y: number; time: number }[] = []
    let lastFrame = 0

    let width = 0
    let height = 0
    let nodes: Node[] = []
    let frameId: number | undefined
    let disposed = false

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      if (width === rect.width && height === rect.height) return
      trail.length = 0
      pointer.active = false
      width = Math.max(1, rect.width)
      height = Math.max(1, rect.height)
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      nodes = createNodes(width, height, nodeCountFor(width, height))
    }

    const draw = () => {
      context.clearRect(0, 0, width, height)

      for (let i = 0; i < nodes.length; i += 1) {
        const node = nodes[i]
        for (let j = i + 1; j < nodes.length; j += 1) {
          const other = nodes[j]
          const dx = node.x - other.x
          const dy = node.y - other.y
          const squared = dx * dx + dy * dy
          if (squared > LINK_DISTANCE * LINK_DISTANCE) continue
          const alpha = (1 - Math.sqrt(squared) / LINK_DISTANCE) * (PALETTE.linkAlpha + Math.min(node.glow, other.glow) * 0.65)
          context.strokeStyle = `rgba(${PALETTE.link}, ${alpha.toFixed(3)})`
          context.lineWidth = 1
          context.beginPath()
          context.moveTo(node.x, node.y)
          context.lineTo(other.x, other.y)
          context.stroke()
        }
      }

      context.fillStyle = `rgba(${PALETTE.node}, ${PALETTE.nodeAlpha})`
      for (const node of nodes) {
        context.beginPath()
        context.arc(node.x, node.y, node.radius + node.glow * 2, 0, Math.PI * 2)
        context.fill()
      }
    }

    const step = (now: number) => {
      frameId = requestAnimationFrame(step)
      if (now - lastFrame < 16) return
      const delta = Math.min(now - lastFrame, 40) / (1000 / 60)
      lastFrame = now
      for (const node of nodes) {
        node.glow = 0
        if (pointer.active) {
          const dx = pointer.x - node.x
          const dy = pointer.y - node.y
          const distance = Math.hypot(dx, dy)
          if (distance > 0 && distance < POINTER_RADIUS) {
            node.glow = 1 - distance / POINTER_RADIUS
            node.vx += (dx / distance) * POINTER_PULL * node.glow * delta
            node.vy += (dy / distance) * POINTER_PULL * node.glow * delta
          }
        }

        const speed = Math.hypot(node.vx, node.vy)
        if (speed > MAX_SPEED) {
          node.vx = (node.vx / speed) * MAX_SPEED
          node.vy = (node.vy / speed) * MAX_SPEED
        }

        node.x += node.vx * delta
        node.y += node.vy * delta

        if (node.x < 0 || node.x > width) node.vx = -node.vx
        if (node.y < 0 || node.y > height) node.vy = -node.vy
        node.x = Math.min(Math.max(node.x, 0), width)
        node.y = Math.min(Math.max(node.y, 0), height)
      }

      draw()
      while (trail.length && now - trail[0].time >= 420) trail.shift()
      context.lineCap = 'round'
      for (let i = 1; i < trail.length; i++) {
        const point = trail[i]
        const life = Math.min(1, 1 - (now - trail[i - 1].time) / 420)
        context.beginPath()
        context.moveTo(trail[i - 1].x, trail[i - 1].y)
        context.lineTo(point.x, point.y)
        context.lineWidth = 8 * life
        context.strokeStyle = `rgba(37, 99, 235, ${life * 0.28})`
        context.stroke()
        context.lineWidth = 2.5 * life
        context.strokeStyle = `rgba(34, 211, 238, ${life * 0.95})`
        context.stroke()
      }
    }

    const start = () => {
      if (disposed || frameId !== undefined) return
      frameId = requestAnimationFrame(step)
    }

    const stop = () => {
      if (frameId === undefined) return
      cancelAnimationFrame(frameId)
      frameId = undefined
    }

    const handlePointerLeave = () => {
      pointer.active = false
      trail.length = 0
      nebulaRef.current?.style.removeProperty('--nebula-x')
      nebulaRef.current?.style.removeProperty('--nebula-y')
    }

    const syncPlayback = () => {
      handlePointerLeave()
      for (const node of nodes) node.glow = 0
      if (motionQuery.matches) {
        stop()
        draw()
        return
      }
      if (document.hidden) {
        stop()
        return
      }
      start()
    }

    const handlePointerMove = (event: PointerEvent) => {
      if (motionQuery.matches || document.hidden || !event.isPrimary) return
      pointer.x = event.clientX
      pointer.y = event.clientY
      pointer.active =
        pointer.x >= 0 &&
        pointer.y >= 0 &&
        pointer.x <= width &&
        pointer.y <= height
      if (!pointer.active) return
      const time = performance.now()
      const last = trail.at(-1)
      if (last && time - last.time < 8) return
      nebulaRef.current?.style.setProperty('--nebula-x', `${(pointer.x / width - 0.5) * 48}px`)
      nebulaRef.current?.style.setProperty('--nebula-y', `${(pointer.y / height - 0.5) * 32}px`)
      trail.push({ x: pointer.x, y: pointer.y, time })
      if (trail.length > 40) trail.shift()
    }

    const handlePointerUp = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') handlePointerLeave()
    }

    const resizeObserver = new ResizeObserver(() => {
      resize()
      if (motionQuery.matches) draw()
    })

    resize()
    resizeObserver.observe(canvas)
    syncPlayback()

    window.addEventListener('pointermove', handlePointerMove, { passive: true })
    document.documentElement.addEventListener('pointerleave', handlePointerLeave)
    window.addEventListener('blur', handlePointerLeave)
    window.addEventListener('pointercancel', handlePointerLeave)
    window.addEventListener('pointerup', handlePointerUp)
    document.addEventListener('visibilitychange', syncPlayback)
    motionQuery.addEventListener('change', syncPlayback)

    return () => {
      disposed = true
      stop()
      resizeObserver.disconnect()
      window.removeEventListener('pointermove', handlePointerMove)
      document.documentElement.removeEventListener('pointerleave', handlePointerLeave)
      window.removeEventListener('blur', handlePointerLeave)
      window.removeEventListener('pointercancel', handlePointerLeave)
      window.removeEventListener('pointerup', handlePointerUp)
      document.removeEventListener('visibilitychange', syncPlayback)
      motionQuery.removeEventListener('change', syncPlayback)
    }
  }, [])

  return (
    <div ref={nebulaRef} aria-hidden className='home-nebula'>
      <canvas ref={canvasRef} className='xx-neural-canvas' />
    </div>
  )
}
