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

import { cn } from '@/lib/utils'

import { AURORA_FRAGMENT_SHADER, AURORA_VERTEX_SHADER } from './aurora-shader'

// The picture is soft, so it is drawn below full size to keep integrated
// graphics cool.
const RENDER_SCALE = 0.75
const FRAME_INTERVAL = 1000 / 40
/** A pleasant moment to hold when the animation is not allowed to run. */
const STILL_TIME = 24

function createProgram(gl: WebGL2RenderingContext): WebGLProgram | null {
  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, AURORA_VERTEX_SHADER],
    [gl.FRAGMENT_SHADER, AURORA_FRAGMENT_SHADER],
  ] as const) {
    const shader = gl.createShader(type)
    if (!shader) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null
}

type AuroraBackdropProps = {
  className?: string
  /** Draws the neon grid that runs towards the horizon. */
  floor?: boolean
}

/**
 * Decorative animated sky behind a page. The element keeps its CSS background
 * until WebGL has drawn a frame, so a browser without it still gets a finished
 * page. Holds one still frame under reduced motion and rests in hidden tabs.
 */
export function AuroraBackdrop(props: AuroraBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const floor = props.floor ?? false

  useEffect(() => {
    const canvas = canvasRef.current
    const gl = canvas?.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      powerPreference: 'low-power',
    })
    if (!canvas || !gl) return
    const program = createProgram(gl)
    if (!program) return

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const uniform = (name: string) => gl.getUniformLocation(program, name)
    const uniforms = {
      resolution: uniform('uResolution'),
      pointer: uniform('uPointer'),
      time: uniform('uTime'),
      floor: uniform('uFloor'),
      fade: uniform('uFade'),
    }
    const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 }
    let frameId: number | undefined
    let lastFrame = 0
    let elapsed = STILL_TIME

    gl.useProgram(program)

    const draw = () => {
      // The floor belongs to the first screen: it sinks as the page scrolls,
      // and the sky dims so the sections below stay easy to read.
      const scrolled = Math.min(1, window.scrollY / window.innerHeight)
      gl.uniform2f(uniforms.resolution, canvas.width, canvas.height)
      gl.uniform2f(uniforms.pointer, pointer.x, pointer.y)
      gl.uniform1f(uniforms.time, elapsed)
      gl.uniform1f(uniforms.floor, floor ? 1 - scrolled : 0)
      gl.uniform1f(uniforms.fade, 1 - scrolled * 0.6)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      canvas.dataset.ready = ''
    }

    const resize = () => {
      const width = Math.round(canvas.clientWidth * RENDER_SCALE)
      const height = Math.round(canvas.clientHeight * RENDER_SCALE)
      if (!width || !height) return
      canvas.width = width
      canvas.height = height
      gl.viewport(0, 0, width, height)
      draw()
    }

    const step = (now: number) => {
      frameId = requestAnimationFrame(step)
      const delta = now - lastFrame
      if (delta < FRAME_INTERVAL) return
      lastFrame = now
      elapsed += Math.min(delta, 100) / 1000
      pointer.x += (pointer.targetX - pointer.x) * 0.06
      pointer.y += (pointer.targetY - pointer.y) * 0.06
      draw()
    }

    const syncPlayback = () => {
      if (frameId !== undefined) cancelAnimationFrame(frameId)
      frameId = undefined
      if (document.hidden) return
      if (motionQuery.matches) {
        draw()
        return
      }
      lastFrame = performance.now()
      frameId = requestAnimationFrame(step)
    }

    const handlePointerMove = (event: PointerEvent) => {
      pointer.targetX = event.clientX / window.innerWidth - 0.5
      pointer.targetY = 0.5 - event.clientY / window.innerHeight
    }
    const handleContextLost = () => {
      if (frameId !== undefined) cancelAnimationFrame(frameId)
      frameId = undefined
      delete canvas.dataset.ready
    }

    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(canvas)
    resize()
    syncPlayback()
    window.addEventListener('pointermove', handlePointerMove, { passive: true })
    document.addEventListener('visibilitychange', syncPlayback)
    motionQuery.addEventListener('change', syncPlayback)
    canvas.addEventListener('webglcontextlost', handleContextLost)

    return () => {
      if (frameId !== undefined) cancelAnimationFrame(frameId)
      resizeObserver.disconnect()
      window.removeEventListener('pointermove', handlePointerMove)
      document.removeEventListener('visibilitychange', syncPlayback)
      motionQuery.removeEventListener('change', syncPlayback)
      canvas.removeEventListener('webglcontextlost', handleContextLost)
      gl.deleteProgram(program)
    }
  }, [floor])

  return (
    <div aria-hidden='true' className={cn('xx-aurora', props.className)}>
      <canvas ref={canvasRef} />
    </div>
  )
}
