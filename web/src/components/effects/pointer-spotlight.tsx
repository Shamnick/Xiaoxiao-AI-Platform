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
import { useEffect } from 'react'

/** Surfaces that light up under the pointer; styled in `styles/xx-tech.css`. */
const SURFACES =
  "[data-slot='card'], .xx-card, .xx-panel, .xx-stat-tile, .xx-plan-card, .xx-kpi"

/**
 * Tells the surface under the mouse where the pointer is, through `--spot-x`
 * and `--spot-y`. One listener serves the whole page.
 */
export function PointerSpotlight() {
  useEffect(() => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return

    let frameId: number | undefined
    let latest: PointerEvent | undefined

    const update = () => {
      frameId = undefined
      if (!latest || !(latest.target instanceof Element)) return
      const surface = latest.target.closest<HTMLElement>(SURFACES)
      if (!surface) return
      const bounds = surface.getBoundingClientRect()
      surface.style.setProperty('--spot-x', `${latest.clientX - bounds.left}px`)
      surface.style.setProperty('--spot-y', `${latest.clientY - bounds.top}px`)
    }
    const handlePointerMove = (event: PointerEvent) => {
      latest = event
      frameId ??= requestAnimationFrame(update)
    }

    document.addEventListener('pointermove', handlePointerMove, {
      passive: true,
    })
    return () => {
      document.removeEventListener('pointermove', handlePointerMove)
      if (frameId !== undefined) cancelAnimationFrame(frameId)
    }
  }, [])

  return null
}
