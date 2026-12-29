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
import { render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AuroraBackdrop } from '../aurora-backdrop'

/** The WebGL calls the backdrop makes; jsdom has no GPU context of its own. */
function createFakeContext(linked: boolean) {
  return {
    createProgram: () => ({}),
    createShader: () => ({}),
    shaderSource: vi.fn(),
    compileShader: vi.fn(),
    attachShader: vi.fn(),
    deleteShader: vi.fn(),
    linkProgram: vi.fn(),
    getProgramParameter: () => linked,
    getUniformLocation: () => ({}),
    useProgram: vi.fn(),
    uniform1f: vi.fn(),
    uniform2f: vi.fn(),
    viewport: vi.fn(),
    drawArrays: vi.fn(),
    deleteProgram: vi.fn(),
  }
}

function stubContext(context: ReturnType<typeof createFakeContext> | null) {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as never
  )
}

function stubReducedMotion(reduced: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reduced && query.includes('prefers-reduced-motion'),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
}

describe('AuroraBackdrop', () => {
  let frames: Map<number, FrameRequestCallback>

  beforeEach(() => {
    frames = new Map()
    let nextId = 0
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      nextId += 1
      frames.set(nextId, callback)
      return nextId
    })
    vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id))
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      }
    )
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600)
    stubReducedMotion(false)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('is hidden from assistive technology', () => {
    stubContext(null)
    const { container } = render(<AuroraBackdrop />)

    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true')
  })

  it.each([
    ['WebGL is unavailable', null],
    ['the shader cannot be linked', createFakeContext(false)],
  ])('keeps the CSS sky and schedules nothing when %s', (_, context) => {
    stubContext(context)
    const { container } = render(<AuroraBackdrop />)

    expect(container.querySelector('canvas')).not.toHaveAttribute('data-ready')
    expect(frames.size).toBe(0)
  })

  it('reveals the canvas and keeps animating when WebGL works', () => {
    stubContext(createFakeContext(true))
    const { container } = render(<AuroraBackdrop />)

    expect(container.querySelector('canvas')).toHaveAttribute('data-ready')
    expect(frames.size).toBe(1)
  })

  it('holds a single still picture under reduced motion', () => {
    stubReducedMotion(true)
    stubContext(createFakeContext(true))
    const { container } = render(<AuroraBackdrop />)

    expect(container.querySelector('canvas')).toHaveAttribute('data-ready')
    expect(frames.size).toBe(0)
  })

  it('rests while the tab is hidden and resumes when it is shown', () => {
    stubContext(createFakeContext(true))
    const hidden = vi.spyOn(document, 'hidden', 'get')
    render(<AuroraBackdrop />)

    hidden.mockReturnValue(true)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(frames.size).toBe(0)

    hidden.mockReturnValue(false)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(frames.size).toBe(1)
  })

  it('stops animating when it is removed', () => {
    stubContext(createFakeContext(true))
    const { unmount } = render(<AuroraBackdrop />)

    unmount()

    expect(frames.size).toBe(0)
  })
})
