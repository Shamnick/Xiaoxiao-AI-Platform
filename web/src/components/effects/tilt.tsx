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
import { useRef, type PointerEvent, type ReactNode } from 'react'

import { cn } from '@/lib/utils'

const MAX_DEGREES = 7

type TiltProps = {
  children: ReactNode
  className?: string
}

/** Leans its content towards the mouse, like a panel hung in space. */
export function Tilt(props: TiltProps) {
  const ref = useRef<HTMLDivElement>(null)

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const element = ref.current
    if (!element || event.pointerType !== 'mouse') return
    const bounds = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - bounds.left) / bounds.width - 0.5
    const y = (event.clientY - bounds.top) / bounds.height - 0.5
    element.style.setProperty('--tilt-y', `${(x * MAX_DEGREES).toFixed(2)}deg`)
    element.style.setProperty('--tilt-x', `${(-y * MAX_DEGREES).toFixed(2)}deg`)
  }

  function handlePointerLeave() {
    ref.current?.style.removeProperty('--tilt-x')
    ref.current?.style.removeProperty('--tilt-y')
  }

  return (
    <div
      className={cn('xx-tilt', props.className)}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <div ref={ref} className='xx-tilt-body'>
        {props.children}
      </div>
    </div>
  )
}
