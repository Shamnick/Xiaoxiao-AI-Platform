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

import { curlSample, ENDPOINTS, ERRORS, PARAMS, SECTIONS } from '../content'

describe('docs content', () => {
  it('keeps every endpoint path unique', () => {
    const paths = ENDPOINTS.map((endpoint) => endpoint.path)

    expect(new Set(paths).size).toBe(paths.length)
  })

  it('keeps every section id unique so anchors never collide', () => {
    const ids = SECTIONS.map((section) => section.id)

    expect(new Set(ids).size).toBe(ids.length)
  })

  it('marks model and messages as the only required chat parameters', () => {
    const required = PARAMS.filter((param) => param.required).map(
      (param) => param.name
    )

    expect(required).toEqual(['model', 'messages'])
  })

  it('documents the unauthorized and quota error codes', () => {
    const codes = ERRORS.map((error) => error.code)

    expect(codes).toContain('401')
    expect(codes).toContain('402')
  })

  it('builds the curl sample against the given origin', () => {
    const sample = curlSample('https://gateway.example')

    expect(sample).toContain('https://gateway.example/v1/chat/completions')
    expect(sample).toContain('Authorization: Bearer sk-your-key')
  })
})
