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

import { useTheme } from '@/context/theme-provider'

/** Node count scales with the canvas area but stays inside the 50–70 budget. */
const MIN_NODES = 50
const MAX_NODES = 70
const LINK_DISTANCE = 150
const POINTER_RADIUS = 190
const POINTER_PULL = 0.012
const MAX_SPEED = 0.42

const PALETTE = {
  dark: { node: '34, 211, 238', link: '34, 211, 238', nodeAlpha: 0.75, linkAlpha: 0.2 },
  light: { node: '13, 148, 136', link: '13, 148, 136', nodeAlpha: 0.45, linkAlpha: 0.12 },
} as const

type Node = { x: number; y: number; vx: number; vy: number; radius: number }

function createNodes(width: number, height: number, count: number): Node[] {
  return Array.from({ length: count }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    vx: (Math.random() - 0.5) * MAX_SPEED,
    vy: (Math.random() - 0.5) * MAX_SPEED,
    radius: 1 + Math.random() * 1.4,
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
  const { resolvedTheme } = useTheme()

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d')
    if (!context) return

    const palette = resolvedTheme === 'dark' ? PALETTE.dark : PALETTE.light
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const pointer = { x: 0, y: 0, active: false }

    let width = 0
    let height = 0
    let nodes: Node[] = []
    let frameId: number | undefined
    let disposed = false

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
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
          const distance = Math.hypot(dx, dy)
          if (distance > LINK_DISTANCE) continue
          const alpha = (1 - distance / LINK_DISTANCE) * palette.linkAlpha
          context.strokeStyle = `rgba(${palette.link}, ${alpha.toFixed(3)})`
          context.lineWidth = 1
          context.beginPath()
          context.moveTo(node.x, node.y)
          context.lineTo(other.x, other.y)
          context.stroke()
        }
      }

      context.fillStyle = `rgba(${palette.node}, ${palette.nodeAlpha})`
      for (const node of nodes) {
        context.beginPath()
        context.arc(node.x, node.y, node.radius, 0, Math.PI * 2)
        context.fill()
      }
    }

    const step = () => {
      for (const node of nodes) {
        if (pointer.active) {
          const dx = pointer.x - node.x
          const dy = pointer.y - node.y
          const distance = Math.hypot(dx, dy)
          if (distance > 0 && distance < POINTER_RADIUS) {
            node.vx += (dx / distance) * POINTER_PULL
            node.vy += (dy / distance) * POINTER_PULL
          }
        }

        const speed = Math.hypot(node.vx, node.vy)
        if (speed > MAX_SPEED) {
          node.vx = (node.vx / speed) * MAX_SPEED
          node.vy = (node.vy / speed) * MAX_SPEED
        }

        node.x += node.vx
        node.y += node.vy

        if (node.x < 0 || node.x > width) node.vx = -node.vx
        if (node.y < 0 || node.y > height) node.vy = -node.vy
        node.x = Math.min(Math.max(node.x, 0), width)
        node.y = Math.min(Math.max(node.y, 0), height)
      }

      draw()
      frameId = requestAnimationFrame(step)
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

    const syncPlayback = () => {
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
      const rect = canvas.getBoundingClientRect()
      pointer.x = event.clientX - rect.left
      pointer.y = event.clientY - rect.top
      pointer.active =
        pointer.x >= 0 &&
        pointer.y >= 0 &&
        pointer.x <= rect.width &&
        pointer.y <= rect.height
    }

    const handlePointerLeave = () => {
      pointer.active = false
    }

    const resizeObserver = new ResizeObserver(() => {
      resize()
      if (motionQuery.matches) draw()
    })

    resize()
    resizeObserver.observe(canvas)
    syncPlayback()

    window.addEventListener('pointermove', handlePointerMove, { passive: true })
    window.addEventListener('pointerleave', handlePointerLeave)
    document.addEventListener('visibilitychange', syncPlayback)
    motionQuery.addEventListener('change', syncPlayback)

    return () => {
      disposed = true
      stop()
      resizeObserver.disconnect()
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerleave', handlePointerLeave)
      document.removeEventListener('visibilitychange', syncPlayback)
      motionQuery.removeEventListener('change', syncPlayback)
    }
  }, [resolvedTheme])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className='xx-neural-canvas'
    />
  )
}
