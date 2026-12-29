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
import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { ModelCard } from '../components/model-card'
import { ModelPriceCell } from '../components/model-price-cell'
import { getTaskPriceExamples } from '../lib/task-price-examples'
import type { PricingModel } from '../types'

const t = (key: string, options?: { count: number }) =>
  key.replace('{{count}}', String(options?.count ?? ''))
const options = { tokenUnit: 'M' as const }

const video: PricingModel = {
  id: 1,
  model_name: 'video-model',
  quota_type: 0,
  model_ratio: 1,
  completion_ratio: 1,
  enable_groups: ['default'],
  billing_mode: 'tiered_expr',
  billing_expr:
    'u("resolution") == "768P" ? tier("768P", (u("seconds") + u("input_video_seconds")) * 0.08 + max(u("input_images") - 5, 0) * 0.03) : tier("2K", (u("seconds") + u("input_video_seconds")) * 0.12 + max(u("input_images") - 5, 0) * 0.03)',
  billing_usage_schema: {
    input_images: { type: 'number', unit: 'count' },
    input_video_seconds: { type: 'number', unit: 'second' },
    resolution: { enum: ['768P', '2K'] },
    seconds: { type: 'number', unit: 'second' },
  },
}

const tokenVideo: PricingModel = {
  ...video,
  billing_expr: 'tier("480p", u("tokens") / 1000000 * 6)',
  billing_usage_schema: {
    tokens: { type: 'number', unit: 'token' },
    video_input: { type: 'boolean' },
  },
  billing_usage_examples: [{ label: '480p · 5s', facts: { tokens: 50000 } }],
}

describe('getTaskPriceExamples', () => {
  it('prices a five second video at the lowest and highest resolution when none are declared', () => {
    expect(
      getTaskPriceExamples(video, options, 'en', t).map((example) => [
        example.label,
        example.formatted,
      ])
    ).toEqual([
      ['5 s · 768P', '$0.4'],
      ['5 s · 2K', '$0.6'],
    ])
  })

  it('prices one image with its localized unit', () => {
    const image: PricingModel = {
      ...video,
      billing_expr:
        'tier("1K", u("image_count") * 0.045 + max(u("input_images") - 1, 0) * 0.003)',
      billing_usage_schema: {
        image_count: {
          type: 'number',
          unit: 'count',
          unitLabel: { en: 'image', zh: '张' },
        },
        input_images: { type: 'number', unit: 'count' },
        resolution: { enum: ['1K'] },
      },
    }
    expect(getTaskPriceExamples(image, options, 'zh', t)).toMatchObject([
      { label: '1 张 · 1K', formatted: '$0.045' },
    ])
  })

  it('applies the group ratio to the examples', () => {
    expect(
      getTaskPriceExamples(
        video,
        { ...options, groupRatioMultiplier: 2 },
        'en',
        t
      )[0].formatted
    ).toBe('$0.8')
  })

  it('does not guess token quantities or prices that depend on the request', () => {
    expect(
      getTaskPriceExamples(
        { ...tokenVideo, billing_usage_examples: undefined },
        options,
        'en',
        t
      )
    ).toEqual([])
    expect(
      getTaskPriceExamples(
        {
          ...video,
          billing_expr:
            'param("fast") == true ? tier("a", u("seconds")) : tier("b", u("seconds") * 2)',
        },
        options,
        'en',
        t
      )
    ).toEqual([])
  })
})

it('shows example prices instead of the raw expression in the table and on the card', () => {
  render(
    <>
      <section aria-label='cell'>
        <ModelPriceCell model={video} />
      </section>
      <section aria-label='card'>
        <ModelCard model={video} onClick={vi.fn()} />
      </section>
    </>
  )
  for (const name of ['cell', 'card']) {
    const region = within(screen.getByRole('region', { name }))
    expect(region.getByText('5 s · 768P')).toBeVisible()
    expect(region.getByText('≈ $0.4')).toBeVisible()
    expect(region.queryByText('Special billing expression')).toBeNull()
    expect(region.queryByText(/input_video_seconds/)).toBeNull()
  }
})

it('adds a concrete example below a token price in the table', () => {
  render(<ModelPriceCell model={tokenVideo} />)
  expect(screen.getByText('480p · 5s')).toBeVisible()
  expect(screen.getByText('≈ $0.3')).toBeVisible()
})

it('keeps the raw expression when no example can be calculated', () => {
  render(
    <ModelPriceCell
      model={{ ...video, billing_expr: 'u("unknown") * max(1, 2)' }}
    />
  )
  expect(screen.getByText('Special billing expression')).toBeVisible()
  expect(screen.getByText('u("unknown") * max(1, 2)')).toBeVisible()
})
