import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { HomePets } from '../components/home-pets'

let frame: FrameRequestCallback | undefined
let clock = 0
const context = {
  setTransform: vi.fn(), clearRect: vi.fn(), beginPath: vi.fn(),
  moveTo: vi.fn(), lineTo: vi.fn(), closePath: vi.fn(), fill: vi.fn(),
  globalAlpha: 1, fillStyle: '',
}

function advanceFrame(milliseconds = 16.7): void {
  clock += milliseconds
  act(() => { frame?.(clock) })
}

beforeEach(() => {
  vi.useFakeTimers()
  clock = 0
  frame = undefined
  vi.spyOn(performance, 'now').mockImplementation(() => clock)
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => { frame = callback; return 1 })
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => { frame = undefined })
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    matches: false, media: query, onchange: null,
    addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(),
    removeEventListener: vi.fn(), dispatchEvent: () => false,
  }))
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D)
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
  vi.stubGlobal('PointerEvent', class extends MouseEvent {
    readonly pointerId: number
    constructor(type: string, init: PointerEventInit) {
      super(type, init)
      this.pointerId = init.pointerId ?? 1
    }
  })
  HTMLElement.prototype.setPointerCapture = vi.fn()
  HTMLElement.prototype.releasePointerCapture = vi.fn()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('首页宠物交互', () => {
  it.each([true, false])('低动态偏好为 %s 时两只宠物均从导航栏下方开始', (reducedMotion) => {
    const matchMedia = window.matchMedia
    vi.stubGlobal('matchMedia', (query: string) => ({
      ...matchMedia(query), matches: reducedMotion && query.includes('prefers-reduced-motion'),
    }))
    render(<HomePets />)
    expect(screen.getByRole('button', { name: /🦀/ })).toHaveStyle({ left: '150px', top: '330px' })
    expect(screen.getByRole('button', { name: /🤖/ })).toHaveStyle({ left: '228px', top: '330px' })
  })

  it('键盘激活机器人时切换气泡，两只宠物继续巡航', () => {
    render(<HomePets />)
    act(() => vi.advanceTimersByTime(3000))
    const crab = screen.getByRole('button', { name: /🦀/ })
    expect(crab).toHaveTextContent('Hello! I am 小小, your little AI companion 🦀')
    const robot = screen.getByRole('button', { name: /🤖/ })
    fireEvent.click(robot)
    act(() => vi.advanceTimersByTime(3000))
    expect(robot).toHaveTextContent('Systems online! 小小 is ready to help ⚡')
    advanceFrame()
    expect(crab.style.left).not.toBe('150px')
    expect(robot.style.left).not.toBe('228px')
  })

  it('无输入时自动巡航并绘制星星，卸载后取消动画', () => {
    const { unmount } = render(<HomePets />)
    const pet = screen.getByRole('button', { name: /🦀/ })
    const left = pet.style.left
    advanceFrame()
    expect(pet.style.left).not.toBe(left)
    expect(context.lineTo).toHaveBeenCalled()
    unmount()
    expect(frame).toBeUndefined()
  })

  it('桌面宽度下自动巡航时沿页面底边、在左半边活动，不挡文字和右侧终端', () => {
    render(<HomePets />)
    const pet = screen.getByRole('button', { name: /🦀/ })
    for (let count = 0; count < 200; count += 1) advanceFrame()
    expect(Number.parseFloat(pet.style.top)).toBeGreaterThan(window.innerHeight - 150)
    expect(Number.parseFloat(pet.style.left)).toBeLessThan(window.innerWidth / 2)
  })

  it('选择机器人后气泡换成它自己的台词', () => {
    render(<HomePets />)
    const crab = screen.getByRole('button', { name: /🦀/ })
    act(() => vi.advanceTimersByTime(3000))
    expect(crab).toHaveTextContent('Hello! I am 小小, your little AI companion 🦀')
    const robot = screen.getByRole('button', { name: /🤖/ })
    fireEvent.click(robot)
    act(() => vi.advanceTimersByTime(3000))
    expect(robot).toHaveTextContent('Systems online! 小小 is ready to help ⚡')
    expect(crab).not.toHaveTextContent('Hello!')
  })

  it('拖动保持抓取偏移，高速释放后继续飞行并在右边缘回弹', () => {
    render(<HomePets />)
    const pet = screen.getByRole('button', { name: /🦀/ })
    // Grab 10px right of the perch (150, 330) so the released position keeps
    // that offset instead of snapping to the pointer.
    fireEvent.pointerDown(pet, { clientX: 160, clientY: 110, button: 0 })
    clock = 20
    fireEvent.pointerMove(pet, { clientX: window.innerWidth - 70, clientY: 310 })
    expect(Number.parseFloat(pet.style.left)).toBe(window.innerWidth - 80)
    fireEvent.pointerUp(pet, { clientX: window.innerWidth - 70, clientY: 310 })
    advanceFrame()
    advanceFrame()
    const edge = Number.parseFloat(pet.style.left)
    advanceFrame()
    expect(Number.parseFloat(pet.style.left)).toBeLessThan(edge)
  })

  it('进入下一区块时重新逐字显示已有台词', () => {
    let secondTop = 900
    const { container } = render(<main><section data-home-pet-section /><section data-home-pet-section /><HomePets /></main>)
    const sections = container.querySelectorAll('[data-home-pet-section]')
    vi.spyOn(sections[0], 'getBoundingClientRect').mockReturnValue({ top: -900 } as DOMRect)
    vi.spyOn(sections[1], 'getBoundingClientRect').mockImplementation(() => ({ top: secondTop } as DOMRect))
    fireEvent.scroll(window)
    act(() => vi.advanceTimersByTime(38))
    const pet = screen.getByRole('button', { name: /🦀/ })
    expect(pet).toHaveTextContent('H')
    secondTop = 100
    fireEvent.scroll(window)
    act(() => vi.advanceTimersByTime(38))
    expect(pet).toHaveTextContent('P')
    act(() => vi.advanceTimersByTime(3000))
    expect(pet).toHaveTextContent('Patrolling the model universe. All systems nominal 🧠')
  })

  it('小屏减少动态时可双指分别拖动，取消一个触点不会释放另一个', () => {
    vi.stubGlobal('innerWidth', 375)
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      matches: query.includes('prefers-reduced-motion') || query.includes('max-width'), media: query, onchange: null,
      addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(),
      removeEventListener: vi.fn(), dispatchEvent: () => false,
    }))
    render(<HomePets />)
    const crab = screen.getByRole('button', { name: /🦀/ })
    const robot = screen.getByRole('button', { name: /🤖/ })
    fireEvent.pointerDown(crab, { pointerId: 1, clientX: 150 })
    fireEvent.pointerDown(robot, { pointerId: 2, clientX: 228 })
    fireEvent.pointerMove(robot, { pointerId: 1, clientX: 300 })
    expect(robot.style.left).toBe('228px')
    fireEvent.pointerMove(crab, { pointerId: 1, clientX: 100 })
    fireEvent.pointerCancel(crab, { pointerId: 1 })
    fireEvent.pointerMove(crab, { pointerId: 1, clientX: 170 })
    fireEvent.pointerMove(robot, { pointerId: 2, clientX: 300 })
    fireEvent.pointerUp(robot, { pointerId: 2, clientX: 300 })
    expect(crab.style.left).toBe('100px')
    expect(robot.style.left).toBe('300px')
    expect(window.requestAnimationFrame).not.toHaveBeenCalled()
  })
})
