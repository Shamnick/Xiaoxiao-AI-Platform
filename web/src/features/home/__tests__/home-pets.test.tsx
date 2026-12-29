import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  act,
  fireEvent,
  render as renderPlain,
  screen,
} from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { HomePets } from '../components/home-pets'

let frame: FrameRequestCallback | undefined
let clock = 0
const context = {
  setTransform: vi.fn(),
  clearRect: vi.fn(),
  beginPath: vi.fn(),
  moveTo: vi.fn(),
  lineTo: vi.fn(),
  closePath: vi.fn(),
  fill: vi.fn(),
  globalAlpha: 1,
  fillStyle: '',
}

function render(element: ReactElement) {
  return renderPlain(
    <QueryClientProvider client={new QueryClient()}>
      {element}
    </QueryClientProvider>
  )
}

function advanceFrame(milliseconds = 16.7): void {
  clock += milliseconds
  act(() => {
    frame?.(clock)
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  clock = 0
  frame = undefined
  vi.spyOn(performance, 'now').mockImplementation(() => clock)
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    frame = callback
    return 1
  })
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {
    frame = undefined
  })
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: () => false,
  }))
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D
  )
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
  vi.stubGlobal(
    'PointerEvent',
    class extends MouseEvent {
      readonly pointerId: number
      constructor(type: string, init: PointerEventInit) {
        super(type, init)
        this.pointerId = init.pointerId ?? 1
      }
    }
  )
  HTMLElement.prototype.setPointerCapture = vi.fn()
  HTMLElement.prototype.releasePointerCapture = vi.fn()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('首页宠物交互', () => {
  it.each([true, false])(
    '低动态偏好为 %s 时两只宠物均从导航栏下方开始',
    (reducedMotion) => {
      const matchMedia = window.matchMedia
      vi.stubGlobal('matchMedia', (query: string) => ({
        ...matchMedia(query),
        matches: reducedMotion && query.includes('prefers-reduced-motion'),
      }))
      render(<HomePets />)
      expect(screen.getByRole('button', { name: /🦀/ })).toHaveStyle({
        left: '150px',
        top: '330px',
      })
      expect(screen.getByRole('button', { name: /🤖/ })).toHaveStyle({
        left: '228px',
        top: '330px',
      })
    }
  )

  it('键盘聚焦机器人时由它说话，两只宠物继续巡航', () => {
    render(<HomePets />)
    act(() => vi.advanceTimersByTime(3000))
    const crab = screen.getByRole('button', { name: /🦀/ })
    expect(crab).toHaveTextContent(
      'Hello! I am 小小. Click me and ask me anything 🦀'
    )
    const robot = screen.getByRole('button', { name: /🤖/ })
    act(() => robot.focus())
    act(() => vi.advanceTimersByTime(3000))
    expect(robot).toHaveTextContent(
      'Systems online! Ask 小小 about any model ⚡'
    )
    expect(crab).not.toHaveTextContent('Hello!')
    advanceFrame()
    expect(crab.style.left).not.toBe('150px')
    expect(robot.style.left).not.toBe('228px')
  })

  it('一句话说完一会儿后气泡自动收起，鼠标移上去时重新说', () => {
    render(<HomePets />)
    const crab = screen.getByRole('button', { name: /🦀/ })
    act(() => vi.advanceTimersByTime(3000))
    expect(crab).toHaveTextContent('Hello!')
    act(() => vi.advanceTimersByTime(9000))
    expect(crab).not.toHaveTextContent('Hello!')
    fireEvent.pointerEnter(crab)
    act(() => vi.advanceTimersByTime(3000))
    expect(crab).toHaveTextContent('Hello!')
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

  it('站在文字上时走到空白处，并停在那里', () => {
    const { container } = render(
      <>
        <h1>标题</h1>
        <HomePets />
      </>
    )
    // The heading fills the left half of the page, perches included.
    vi.spyOn(
      container.querySelector('h1') as HTMLElement,
      'getBoundingClientRect'
    ).mockReturnValue({
      left: 0,
      right: 500,
      top: 0,
      bottom: 768,
      width: 500,
      height: 768,
    } as DOMRect)
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(112)
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(136)
    for (let count = 0; count < 300; count += 1) advanceFrame()
    for (const name of [/🦀/, /🤖/]) {
      const pet = screen.getByRole('button', { name })
      expect(Number.parseFloat(pet.style.left) - 56).toBeGreaterThanOrEqual(500)
    }
  })

  it('鼠标靠近时停下来等人点', () => {
    render(<HomePets />)
    const pet = screen.getByRole('button', { name: /🦀/ })
    advanceFrame()
    fireEvent.pointerMove(window, {
      clientX: Number.parseFloat(pet.style.left),
      clientY: Number.parseFloat(pet.style.top),
    })
    advanceFrame()
    const { left, top } = pet.style
    for (let count = 0; count < 60; count += 1) advanceFrame()
    expect(pet.style.left).toBe(left)
    expect(pet.style.top).toBe(top)
  })

  it('拖动保持抓取偏移，高速释放后继续飞行并在右边缘回弹', () => {
    render(<HomePets />)
    const pet = screen.getByRole('button', { name: /🦀/ })
    // Grab 10px right of the perch (150, 330) so the released position keeps
    // that offset instead of snapping to the pointer.
    fireEvent.pointerDown(pet, { clientX: 160, clientY: 110, button: 0 })
    clock = 20
    fireEvent.pointerMove(pet, {
      clientX: window.innerWidth - 70,
      clientY: 310,
    })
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
    const { container } = render(
      <main>
        <section data-home-pet-section />
        <section data-home-pet-section />
        <HomePets />
      </main>
    )
    const sections = container.querySelectorAll('[data-home-pet-section]')
    vi.spyOn(sections[0], 'getBoundingClientRect').mockReturnValue({
      top: -900,
    } as DOMRect)
    vi.spyOn(sections[1], 'getBoundingClientRect').mockImplementation(
      () => ({ top: secondTop }) as DOMRect
    )
    fireEvent.scroll(window)
    act(() => vi.advanceTimersByTime(38))
    const pet = screen.getByRole('button', { name: /🦀/ })
    expect(pet).toHaveTextContent('H')
    secondTop = 100
    fireEvent.scroll(window)
    act(() => vi.advanceTimersByTime(38))
    expect(pet).toHaveTextContent('P')
    act(() => vi.advanceTimersByTime(3000))
    expect(pet).toHaveTextContent(
      'Patrolling the model universe. All systems nominal 🧠'
    )
  })

  it('小屏减少动态时可双指分别拖动，取消一个触点不会释放另一个', () => {
    vi.stubGlobal('innerWidth', 375)
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      matches:
        query.includes('prefers-reduced-motion') || query.includes('max-width'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: () => false,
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
