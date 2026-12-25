import { fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { NeuralNetworkCanvas } from '../components/neural-network-canvas'

const context = {
  setTransform: vi.fn(), clearRect: vi.fn(), beginPath: vi.fn(),
  moveTo: vi.fn(), lineTo: vi.fn(), arc: vi.fn(), stroke: vi.fn(), fill: vi.fn(),
}
let clock = 0
let frame: FrameRequestCallback | undefined
let media: EventTarget & { matches: boolean }

beforeEach(() => {
  clock = 0
  frame = undefined
  media = Object.assign(new EventTarget(), { matches: false })
  vi.stubGlobal('matchMedia', () => media)
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { frame = cb; return 1 })
  vi.stubGlobal('cancelAnimationFrame', () => { frame = undefined })
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.spyOn(performance, 'now').mockImplementation(() => clock)
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
  vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 600))
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D)
})

afterEach(() => vi.unstubAllGlobals())

function move(x: number, time: number): void {
  clock = time
  fireEvent(window, Object.assign(new MouseEvent('pointermove', { clientX: x, clientY: 300 }), { isPrimary: true }))
}

it('移动指针绘制经过的位置，停下后轨迹消退', () => {
  render(<NeuralNetworkCanvas />)
  move(100, 10)
  move(150, 30)
  frame?.(32)
  expect(context.lineTo).toHaveBeenCalledWith(150, 300)
  context.lineTo.mockClear()
  frame?.(600)
  expect(context.lineTo).not.toHaveBeenCalledWith(150, 300)
})

it('指针远离时星点维持原大小，靠近时星点增强', () => {
  render(<NeuralNetworkCanvas />)
  move(10, 20)
  frame?.(32)
  const radius = context.arc.mock.lastCall?.[2]
  move(405, 50)
  frame?.(64)
  expect(context.arc.mock.lastCall?.[2]).toBeGreaterThan(radius)
})

it('切换减弱动态时保留静态星网并停止刷新，关闭后恢复', () => {
  const { container, unmount } = render(<NeuralNetworkCanvas />)
  const backdrop = container.querySelector<HTMLElement>('.home-nebula')
  expect.assert(backdrop)
  move(100, 10)
  expect(Number.parseFloat(backdrop.style.getPropertyValue('--nebula-x'))).toBeLessThan(0)
  media.matches = true
  media.dispatchEvent(new Event('change'))
  expect(context.arc).toHaveBeenCalled()
  move(150, 40)
  expect(backdrop.style.getPropertyValue('--nebula-x')).toBe('')
  expect(frame).toBeUndefined()
  media.matches = false
  media.dispatchEvent(new Event('change'))
  expect(frame).toBeDefined()
  unmount()
  expect(frame).toBeUndefined()
})
