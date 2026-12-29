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

import type { PricingModel } from '@/features/pricing/types'

import { answerFromSite, chooseChatModel } from '../lib/pet-brain'

const catalog = {
  models: [
    ['gpt-5.4', 2],
    ['gpt-5.4-mini', 0.3],
    ['claude-opus-5', 5],
    ['claude-haiku-5', 0.5],
    ['deepseek-v4', 0.1],
    ['doubao-seedance-2.5', 3],
    ['kling-3.0', 3],
    ['gpt-image-2', 4],
    ['pixverse-v6-720p-audio', 3],
    ['eleven_v3', 6],
  ].map(
    ([model_name, model_ratio]) =>
      ({
        model_name,
        model_ratio,
        completion_ratio: 1,
        quota_type: 0,
        enable_groups: ['default'],
      }) as PricingModel
  ),
}

function modelsFor(question: string): string[] | undefined {
  const answer = answerFromSite(question, catalog)
  if (answer?.topic !== 'models') return undefined
  return answer.models.map((model) => model.model_name)
}

describe('answerFromSite', () => {
  it.each([
    [
      '有哪些视频模型？',
      ['doubao-seedance-2.5', 'kling-3.0', 'pixverse-v6-720p-audio'],
    ],
    ['Which image models are there?', ['gpt-image-2']],
    ['推荐一个语音模型', ['eleven_v3']],
  ])('lists the models of the kind asked for in "%s"', (question, names) => {
    expect(modelsFor(question)).toEqual(names)
  })

  it.each([
    ['gpt 5.4 mini 多少钱', ['gpt-5.4-mini']],
    ['how much is claude', ['claude-haiku-5', 'claude-opus-5']],
    ['支持豆包吗', ['doubao-seedance-2.5']],
    ['claude opus 价格', ['claude-opus-5']],
    ['deepseek-v4', ['deepseek-v4']],
  ])('finds the models named in "%s"', (question, names) => {
    expect(modelsFor(question)).toEqual(names)
  })

  it('puts the cheapest chat model first when asked for it', () => {
    expect(modelsFor('哪个模型最便宜')?.slice(0, 2)).toEqual([
      'deepseek-v4',
      'gpt-5.4-mini',
    ])
  })

  it.each([
    ['你好！', 'greeting'],
    ['怎么获取 API 密钥', 'key'],
    ['我还有多少余额', 'balance'],
    ['how do I connect my app', 'connect'],
    ['Base URL 是什么', 'connect'],
  ])('recognises the topic of "%s"', (question, topic) => {
    expect(answerFromSite(question, catalog)?.topic).toBe(topic)
  })

  it.each([
    'claude 和 gpt 写代码哪种更稳',
    '帮我写一首关于海的诗',
    `请把这段话翻译成英文：${'我想做一个视频，'.repeat(12)}`,
  ])('leaves "%s" to a model', (question) => {
    expect(answerFromSite(question, catalog)).toBeNull()
  })
})

describe('chooseChatModel', () => {
  it('keeps the chat model the user already picked in the playground', () => {
    expect(
      chooseChatModel(['gpt-5.4-mini', 'claude-opus-5'], 'claude-opus-5')
    ).toBe('claude-opus-5')
  })

  it('takes the newest small chat model when nothing usable is picked', () => {
    expect(
      chooseChatModel(
        [
          'gpt-4.1-mini',
          'minimax-m3',
          'gpt-5.4-mini',
          'claude-opus-5',
          'gpt-image-2',
        ],
        'gpt-image-2'
      )
    ).toBe('gpt-5.4-mini')
  })

  it('finds nothing when the account only has media models', () => {
    expect(chooseChatModel(['kling-3.0', 'gpt-image-2'])).toBeUndefined()
  })
})
