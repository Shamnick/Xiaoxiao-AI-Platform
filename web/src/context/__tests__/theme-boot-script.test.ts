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
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

// The product ships a single dark theme. index.html must already carry the
// dark class and declare a dark color scheme, so no flash of light appears
// before React mounts and no mode-specific boot script is needed.
const html = readFileSync(
  resolve(import.meta.dirname, '../../../index.html'),
  'utf8'
)

describe('index.html dark theme declaration', () => {
  it('marks the html element as dark for the first paint', () => {
    expect(html).toMatch(/<html[^>]*class="dark"/)
  })

  it('declares a dark color scheme', () => {
    expect(html).toContain('<meta name="color-scheme" content="dark" />')
  })

  it('does not run an inline theme boot script', () => {
    expect(html).not.toMatch(/<script>[\s\S]*prefers-color-scheme[\s\S]*<\/script>/)
  })
})
