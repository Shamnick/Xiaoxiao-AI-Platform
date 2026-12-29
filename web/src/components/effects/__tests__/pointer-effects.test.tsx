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
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PointerSpotlight } from '../pointer-spotlight'
import { Tilt } from '../tilt'

const bounds = { left: 100, top: 50, width: 200, height: 100 } as DOMRect

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('PointerSpotlight', () => {
  function stubFinePointer(matches: boolean) {
    vi.stubGlobal('matchMedia', () => ({ matches }))
  }

  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callback(0)
      return undefined
    })
  })

  it('places the light at the pointer inside the card under it', () => {
    stubFinePointer(true)
    render(
      <>
        <PointerSpotlight />
        <div data-slot='card' data-testid='card'>
          <span>Balance</span>
        </div>
      </>
    )
    const card = screen.getByTestId('card')
    vi.spyOn(card, 'getBoundingClientRect').mockReturnValue(bounds)

    fireEvent.pointerMove(screen.getByText('Balance'), {
      clientX: 130,
      clientY: 90,
    })

    expect(card.style.getPropertyValue('--spot-x')).toBe('30px')
    expect(card.style.getPropertyValue('--spot-y')).toBe('40px')
  })

  it('leaves cards alone on touch screens', () => {
    stubFinePointer(false)
    render(
      <>
        <PointerSpotlight />
        <div data-slot='card'>Balance</div>
      </>
    )
    const card = screen.getByText('Balance')

    fireEvent.pointerMove(card, { clientX: 130, clientY: 90 })

    expect(card.style.getPropertyValue('--spot-x')).toBe('')
  })
})

describe('Tilt', () => {
  function renderTilt() {
    render(
      <Tilt className='frame'>
        <button type='button'>Copy</button>
      </Tilt>
    )
    const button = screen.getByRole('button', { name: 'Copy' })
    const body = button.parentElement as HTMLElement
    const frame = body.parentElement as HTMLElement
    vi.spyOn(frame, 'getBoundingClientRect').mockReturnValue(bounds)
    return { body, frame }
  }

  it('leans towards the mouse and settles flat again when it leaves', () => {
    const { body, frame } = renderTilt()

    fireEvent.pointerMove(frame, {
      pointerType: 'mouse',
      clientX: 300,
      clientY: 50,
    })
    expect(body.style.getPropertyValue('--tilt-y')).toBe('3.50deg')
    expect(body.style.getPropertyValue('--tilt-x')).toBe('3.50deg')

    fireEvent.pointerLeave(frame)
    expect(body.style.getPropertyValue('--tilt-y')).toBe('')
    expect(body.style.getPropertyValue('--tilt-x')).toBe('')
  })

  it('stays flat for a finger', () => {
    const { body, frame } = renderTilt()

    fireEvent.pointerMove(frame, {
      pointerType: 'touch',
      clientX: 300,
      clientY: 50,
    })

    expect(body.style.getPropertyValue('--tilt-y')).toBe('')
  })
})
