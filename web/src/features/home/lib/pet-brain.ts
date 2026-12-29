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
import type { SortOption } from '@/features/pricing/constants'
import { sortModels } from '@/features/pricing/lib/filters'
import type { ModelOrder, PricingModel } from '@/features/pricing/types'

import type { PetKind } from '../hooks/use-pet-motion'

export type ModelKind = 'image' | 'video' | 'audio' | 'embedding' | 'chat'

/** What the pets can answer by themselves, without asking a model. */
export type PetAnswer =
  | { topic: 'greeting' | 'key' | 'connect' | 'balance' }
  | { topic: 'models'; models: PricingModel[]; kind?: ModelKind }

type ModelCatalog = { models: PricingModel[]; order?: ModelOrder }

/** Longer texts are real requests, even when they mention a known topic. */
const MAX_KNOWN_QUESTION_LENGTH = 60

// Checked in this order: "pixverse-v6-720p-audio" makes videos, for example.
const KIND_BY_NAME: [ModelKind, RegExp][] = [
  ['embedding', /embedding|rerank|moderation/i],
  [
    'video',
    /video|seedance|kling|happywan|pixverse|omni_|sora|veo|hailuo|vidu|minimax-h\d/i,
  ],
  ['image', /image|seedream|banana|flux|dall-?e|midjourney|imagen/i],
  ['audio', /audio|eleven|scribe|speech|tts|whisper|lyria|suno|realtime/i],
]
const KIND_BY_QUESTION: [ModelKind, RegExp][] = [
  ['video', /视频|影片|視頻|video/i],
  ['image', /图片|图像|画图|绘图|生图|圖片|圖像|image|picture|drawing/i],
  ['audio', /语音|配音|音频|音乐|转写|語音|音訊|speech|voice|audio|music/i],
]
// Names people use for a model family that its model names do not contain.
const FAMILY_ALIASES: [RegExp, string][] = [
  [/豆包/g, ' doubao '],
  [/可灵|可靈/g, ' kling '],
  [/通义|千问|通義|千問/g, ' qwen '],
  [/智谱|智譜/g, ' glm '],
  [/chatgpt/gi, ' gpt '],
]

const ASKS_FOR_LIST =
  /哪些|哪个|哪個|什么|什麼|推荐|推薦|支持|支援|有没有|有沒有|怎么|怎麼|如何|which|what|list|recommend|support|how/i
const ASKS_ABOUT_MODEL =
  /多少钱|多少錢|价格|价钱|價格|收费|收費|费用|費用|单价|單價|贵|貴|有没有|有沒有|支持|支援|吗|嗎|price|pricing|cost|how much|available|support|do you have/i
const ASKS_FOR_CHEAPEST = /便宜|省钱|省錢|cheap|lowest/i
const ASKS_ABOUT_KEY = /密钥|密鑰|令牌|api\s*key/i
const ASKS_ABOUT_BALANCE =
  /余额|餘額|充值|额度|額度|兑换码|兌換碼|balance|top.?up|redeem/i
const ASKS_TO_CONNECT =
  /接入|文档|文檔|base.?url|接口地址|怎么用|怎麼用|怎么开始|怎麼開始|怎么调用|怎麼調用|docs?\b|documentation|get(ting)? started|how (do i|to) (start|connect|use)/i
const GREETS =
  /^(hi|hey|hello|你好|您好|嗨|哈喽|在吗|在嗎|早上好|晚上好)[\s!！。.~～?？]*$/i

function compact(text: string): string {
  return text.toLowerCase().replaceAll(/[\s._-]+/g, '')
}

export function getModelKind(name: string): ModelKind {
  return KIND_BY_NAME.find(([, pattern]) => pattern.test(name))?.[0] ?? 'chat'
}

/** "claude-opus-5" and "claude" are the claude family. */
function familyOf(name: string): string | undefined {
  return /^[a-z]{2,}/i.exec(name)?.[0].toLowerCase()
}

/** "opus" and "5.4" are parts of a name; the "in" of "mini" is not. */
function hasNamePart(name: string, word: string): boolean {
  if (/\d/.test(word)) return compact(name).includes(word)
  return name
    .toLowerCase()
    .split(/[\s._-]+/)
    .some((part) => part.startsWith(word))
}

/** Models named in the question, exactly ("gpt-4o") or by family ("claude"). */
function findMentionedModels(
  question: string,
  models: PricingModel[]
): PricingModel[] {
  let text = question
  for (const [alias, family] of FAMILY_ALIASES) {
    text = text.replaceAll(alias, family)
  }
  const asked = compact(text)
  const exact = models.filter((model) =>
    asked.includes(compact(model.model_name))
  )
  if (exact.length > 0) {
    // "gpt-5.4-mini" also contains "gpt-5.4"; keep the most specific names.
    const names = exact.map((model) => compact(model.model_name))
    return exact.filter((_, index) =>
      names.every(
        (name, other) => other === index || !name.includes(names[index])
      )
    )
  }

  const words = (text.match(/[a-z0-9][a-z0-9._-]*/gi) ?? []).map(compact)
  const families = new Set(models.map((model) => familyOf(model.model_name)))
  if (!words.some((word) => families.has(familyOf(word)))) return []
  const known = words.filter((word) =>
    models.some((model) => hasNamePart(model.model_name, word))
  )
  return models.filter((model) =>
    known.every((word) => hasNamePart(model.model_name, word))
  )
}

export function listModels(
  catalog: ModelCatalog,
  kind?: ModelKind,
  sort: SortOption = 'recommended'
): PetAnswer {
  const models = catalog.models.filter(
    (model) => !kind || getModelKind(model.model_name) === kind
  )
  return {
    topic: 'models',
    kind,
    models: sortModels(models, sort, catalog.order),
  }
}

/**
 * Finds the answer to a common question in what the site already knows.
 * Returns null when the question needs a model to think about it.
 */
export function answerFromSite(
  question: string,
  catalog: ModelCatalog
): PetAnswer | null {
  const text = question.trim()
  if (text.length > MAX_KNOWN_QUESTION_LENGTH) return null
  if (GREETS.test(text)) return { topic: 'greeting' }

  const kind = KIND_BY_QUESTION.find(([, pattern]) => pattern.test(text))?.[0]
  if (catalog.models.length > 0) {
    const mentioned = findMentionedModels(text, catalog.models)
    const isOnlyAName = mentioned.some(
      (model) => compact(model.model_name) === compact(text)
    )
    if (
      mentioned.length > 0 &&
      (isOnlyAName ||
        ASKS_ABOUT_MODEL.test(text) ||
        ASKS_FOR_CHEAPEST.test(text))
    ) {
      const sort = ASKS_FOR_CHEAPEST.test(text) ? 'input-price-low' : undefined
      return listModels({ ...catalog, models: mentioned }, undefined, sort)
    }
    if (ASKS_FOR_CHEAPEST.test(text)) {
      return listModels(catalog, kind ?? 'chat', 'input-price-low')
    }
    if (kind && ASKS_FOR_LIST.test(text)) return listModels(catalog, kind)
  }
  if (ASKS_ABOUT_KEY.test(text)) return { topic: 'key' }
  if (ASKS_ABOUT_BALANCE.test(text)) return { topic: 'balance' }
  if (ASKS_TO_CONNECT.test(text)) return { topic: 'connect' }
  return null
}

/** Small, quick models first: the pets give short answers people pay for. */
const THRIFTY_NAMES = [
  /(^|[-_])(mini|haiku)([-_]|$)/i,
  /(^|[-_])(flash|lite|nano|luna)([-_]|$)/i,
]

export function chooseChatModel(
  names: string[],
  preferred?: string
): string | undefined {
  const chatModels = names
    .filter((name) => getModelKind(name) === 'chat')
    .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))
  if (preferred && chatModels.includes(preferred)) return preferred
  for (const pattern of THRIFTY_NAMES) {
    const match = chatModels.find((name) => pattern.test(name))
    if (match) return match
  }
  return chatModels[0]
}

const PERSONALITIES: Record<PetKind, string> = {
  crab: 'You are warm and cheerful, a guide who shows people around the site.',
  robot: 'You are a precise little engineer who loves models and clean code.',
}

/** Instructions for the model that answers what the pets cannot. */
export function buildPetInstructions(options: {
  pet: PetKind
  petName: string
  siteName: string
  baseUrl: string
  modelNames: string[]
}): string {
  return [
    `You are ${options.petName}, the companion on the home page of ${options.siteName}, an AI API gateway. ${PERSONALITIES[options.pet]}`,
    'Answer in the language of the question, in at most 120 words. Use Markdown.',
    `The API base URL is ${options.baseUrl}; it accepts the OpenAI, Claude and Gemini protocols.`,
    'Pages: [/pricing](/pricing) models and prices, [/studio](/studio) image, video and speech generation, [/playground](/playground) chat, [/keys](/keys) API keys, [/wallet](/wallet) balance, [/docs](/docs) documentation. Link to a page when it helps.',
    'You do not know prices or account details: point to the page that shows them, and never invent them.',
    `Models available here: ${options.modelNames.join(', ')}.`,
  ].join('\n')
}
