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
import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'

import { getUserGroups, getUserModels } from '@/features/playground/api'
import { useStreamRequest } from '@/features/playground/hooks/use-stream-request'
import { getGroupFallback, loadConfig } from '@/features/playground/lib'
import type { ChatCompletionRequest } from '@/features/playground/types'
import { usePricingData } from '@/features/pricing/hooks/use-pricing-data'
import { useSystemConfig, useTopNavLinks } from '@/hooks'
import { useAuthStore } from '@/stores/auth-store'

import {
  answerFromSite,
  buildPetInstructions,
  chooseChatModel,
  type PetAnswer,
} from '../lib/pet-brain'
import type { PetKind } from './use-pet-motion'

export type PetMessage = { id: number } & (
  | { from: 'user'; text: string }
  | { from: 'pet'; pet: PetKind; answer: PetAnswer }
  | {
      from: 'pet'
      pet: PetKind
      text: string
      status: 'thinking' | 'done' | 'failed'
      error?: string
    }
  | { from: 'pet'; pet: PetKind; needs: 'sign-in' | 'model' }
)

/** Earlier messages sent along, so that a follow-up question makes sense. */
const REMEMBERED_MESSAGES = 8

/**
 * Conversation with the pets. Common questions are answered from the site's own
 * data; the rest goes to a chat model on the signed-in user's balance.
 */
export function usePetChat(options: { pet: PetKind; petName: string }) {
  const [messages, setMessages] = useState<PetMessage[]>([])
  const nextId = useRef(0)
  const isSignedIn = useAuthStore((state) => state.auth.user !== null)
  const { systemName } = useSystemConfig()
  const canReadCatalog = useTopNavLinks().some(
    (link) => link.href === '/pricing' && !link.requiresAuth
  )
  const pricing = usePricingData(canReadCatalog)
  const catalog = { models: pricing.models, order: pricing.modelOrder }
  const { sendStreamRequest, stopStream } = useStreamRequest()
  const activeReply = useRef<number | undefined>(undefined)
  const isThinking = messages.some(
    (message) => 'status' in message && message.status === 'thinking'
  )

  const chatModel = useQuery({
    queryKey: ['home-pet-chat-model'],
    queryFn: async () => {
      const saved = loadConfig()
      const wanted = saved.group ?? 'default'
      const group = getGroupFallback(await getUserGroups(), wanted) ?? wanted
      const names = (await getUserModels(group)).map((model) => model.value)
      return { group, model: chooseChatModel(names, saved.model) ?? null }
    },
    enabled: isSignedIn,
    staleTime: 5 * 60 * 1000,
    meta: { errorToast: false },
  })

  function updateReply(
    id: number,
    change: (reply: Extract<PetMessage, { status: string }>) => PetMessage
  ) {
    setMessages((current) =>
      current.map((message) =>
        message.id === id && 'status' in message ? change(message) : message
      )
    )
  }

  async function ask(
    question: string,
    known?: PetAnswer,
    earlier: PetMessage[] = messages
  ): Promise<void> {
    const text = question.trim()
    if (!text || isThinking) return
    const asked: PetMessage = { id: nextId.current++, from: 'user', text }
    const id = nextId.current++
    const reply = { id, from: 'pet', pet: options.pet } as const
    const answer = known ?? answerFromSite(text, catalog)
    if (answer) {
      setMessages([...earlier, asked, { ...reply, answer }])
      return
    }
    if (!isSignedIn) {
      setMessages([...earlier, asked, { ...reply, needs: 'sign-in' }])
      return
    }

    activeReply.current = id
    setMessages([...earlier, asked, { ...reply, text: '', status: 'thinking' }])
    const target = chatModel.data ?? (await chatModel.refetch()).data
    if (activeReply.current !== id) return
    if (!target?.model) {
      updateReply(id, () => ({ ...reply, needs: 'model' }))
      return
    }

    const history: ChatCompletionRequest['messages'] = []
    for (const message of earlier) {
      if (!('text' in message) || !message.text) continue
      history.push({
        role: message.from === 'user' ? 'user' : 'assistant',
        content: message.text,
      })
    }
    await sendStreamRequest(
      {
        model: target.model,
        group: target.group,
        stream: true,
        messages: [
          {
            role: 'system',
            content: buildPetInstructions({
              pet: options.pet,
              petName: options.petName,
              siteName: systemName,
              baseUrl: `${window.location.origin}/v1`,
              modelNames: catalog.models.map((model) => model.model_name),
            }),
          },
          ...history.slice(-REMEMBERED_MESSAGES),
          { role: 'user', content: text },
        ],
      },
      (type, chunk) => {
        if (type !== 'content') return
        updateReply(id, (current) => ({
          ...current,
          text: current.text + chunk,
        }))
      },
      () =>
        updateReply(id, (current) => ({
          ...current,
          status: current.text ? 'done' : 'failed',
        })),
      (error) =>
        updateReply(id, (current) => ({ ...current, status: 'failed', error }))
    )
  }

  function stop() {
    activeReply.current = undefined
    stopStream()
    setMessages((current) =>
      current.flatMap((message) => {
        if (!('status' in message) || message.status !== 'thinking') {
          return [message]
        }
        return message.text ? [{ ...message, status: 'done' as const }] : []
      })
    )
  }

  /** Asks the question behind a failed reply again. */
  function retry(id: number) {
    const index = messages.findIndex((message) => message.id === id)
    const asked = messages[index - 1]
    if (asked?.from !== 'user') return
    void ask(asked.text, undefined, messages.slice(0, index - 1))
  }

  return {
    messages,
    catalog,
    ask,
    retry,
    stop,
    clear: () => setMessages([]),
    isSignedIn,
    isThinking,
    /** The model that answers free-form questions, once it is known. */
    modelName: chatModel.data?.model ?? undefined,
  }
}
