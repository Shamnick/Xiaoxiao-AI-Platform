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
import { describe, expect, it } from 'vitest'

import { getModelFallback } from '../playground-option-utils'

const options = (...names: string[]) =>
  names.map((name) => ({ label: name, value: name }))

describe('getModelFallback', () => {
  it('skips media models when the current model is not available', () => {
    expect(
      getModelFallback(options('MiniMax-H3', 'gpt-image-2', 'gpt-5'), 'gone')
    ).toBe('gpt-5')
  })

  it('takes the first model when none can chat', () => {
    expect(getModelFallback(options('kling-2.5'), 'gone')).toBe('kling-2.5')
  })

  it('keeps an available current model', () => {
    expect(getModelFallback(options('gpt-5', 'glm-5.4'), 'glm-5.4')).toBeNull()
  })
})
