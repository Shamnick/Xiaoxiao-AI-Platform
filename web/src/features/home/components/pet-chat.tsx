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
import { RotateCcw, SendHorizontal, Square, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'

import {
  Conversation,
  ConversationContent,
} from '@/components/ai-elements/conversation'
import { Message, MessageContent } from '@/components/ai-elements/message'
import { Response } from '@/components/ai-elements/response'
import { Shimmer } from '@/components/ai-elements/shimmer'
import { Suggestion } from '@/components/ai-elements/suggestion'
import { Button } from '@/components/ui/button'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@/components/ui/input-group'
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
} from '@/components/ui/popover'

import { usePetChat, type PetMessage } from '../hooks/use-pet-chat'
import type { PetKind } from '../hooks/use-pet-motion'
import { listModels, type PetAnswer } from '../lib/pet-brain'
import { PetAnswerView, PetNeedsView } from './pet-answer'
import { PetArt } from './pet-art'

const MAX_QUESTION_LENGTH = 1000

export type PetChatProps = {
  pet: PetKind
  petName: string
  open: boolean
  getAnchor: () => HTMLElement | null
  onClose: () => void
  onThinkingChange: (thinking: boolean) => void
}

function PetReply(props: {
  message: Extract<PetMessage, { from: 'pet' }>
  isSignedIn: boolean
  onRetry?: () => void
}) {
  const { t } = useTranslation()
  const { message } = props
  if ('answer' in message) {
    return (
      <PetAnswerView answer={message.answer} isSignedIn={props.isSignedIn} />
    )
  }
  if ('needs' in message) return <PetNeedsView needs={message.needs} />
  if (message.status === 'thinking' && !message.text) {
    return <Shimmer>{t('Thinking...')}</Shimmer>
  }
  return (
    <>
      {message.text && (
        <Response final={message.status !== 'thinking'}>
          {message.text}
        </Response>
      )}
      {message.status === 'failed' && (
        <div role='alert' className='space-y-1.5'>
          <p className='text-destructive break-words'>
            {message.error
              ? t(message.error)
              : t('No answer came back. Please try again.')}
          </p>
          {props.onRetry && (
            <Button size='xs' variant='outline' onClick={props.onRetry}>
              <RotateCcw aria-hidden='true' />
              {t('Retry')}
            </Button>
          )}
        </div>
      )}
    </>
  )
}

/** The conversation that opens beside the pet that was clicked. */
export function PetChat(props: PetChatProps) {
  const { t } = useTranslation()
  const [question, setQuestion] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const chat = usePetChat({ pet: props.pet, petName: props.petName })
  const onThinkingChange = props.onThinkingChange

  useEffect(() => {
    onThinkingChange(chat.isThinking)
  }, [chat.isThinking, onThinkingChange])

  const suggestions: { text: string; answer: PetAnswer }[] = [
    { text: t('How do I connect my app?'), answer: { topic: 'connect' } },
    { text: t('How do I get an API key?'), answer: { topic: 'key' } },
  ]
  if (chat.catalog.models.length > 0) {
    suggestions.unshift(
      {
        text: t('Which image models are there?'),
        answer: listModels(chat.catalog, 'image'),
      },
      {
        text: t('Which video models are there?'),
        answer: listModels(chat.catalog, 'video'),
      },
      {
        text: t('Which chat model is cheapest?'),
        answer: listModels(chat.catalog, 'chat', 'input-price-low'),
      }
    )
  }

  let note = t(
    'Common questions are answered right away. Sign in to ask anything else.'
  )
  if (chat.isSignedIn) {
    note = t('Common questions are free.')
  }
  if (chat.modelName) {
    note = t(
      'Common questions are free. {{model}} answers the rest and is billed to your balance.',
      { model: chat.modelName }
    )
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!question.trim() || chat.isThinking) return
    void chat.ask(question)
    setQuestion('')
  }

  const lastMessage = chat.messages.at(-1)

  return (
    <Popover
      open={props.open}
      onOpenChange={(open, details) => {
        // The pets decide for themselves what a click on them means.
        const target = details.event.target
        const isOnPet =
          target instanceof Element && target.closest('.xx-pet') !== null
        if (!open && !(details.reason === 'outside-press' && isOnPet)) {
          props.onClose()
        }
      }}
    >
      <PopoverContent
        anchor={props.getAnchor}
        side='top'
        sideOffset={10}
        collisionPadding={16}
        initialFocus={inputRef}
        finalFocus={() => props.getAnchor()}
        className='max-h-(--available-height) w-[min(23rem,calc(100vw-2rem))] gap-0 p-0'
      >
        <PopoverHeader className='flex-row items-center gap-2.5 border-b px-3 py-2'>
          <span className='size-9 shrink-0' aria-hidden='true'>
            <PetArt kind={props.pet} happy={false} sleeping={false} />
          </span>
          <div className='min-w-0 flex-1'>
            <PopoverTitle>{props.petName}</PopoverTitle>
            <PopoverDescription className='text-xs'>
              {props.pet === 'crab' ? t('Site guide') : t('Model expert')}
            </PopoverDescription>
          </div>
          {chat.messages.length > 0 && (
            <Button
              size='icon-sm'
              variant='ghost'
              aria-label={t('Clear conversation')}
              title={t('Clear conversation')}
              disabled={chat.isThinking}
              onClick={chat.clear}
            >
              <Trash2 aria-hidden='true' />
            </Button>
          )}
        </PopoverHeader>

        <Conversation className='flex-[0_1_21rem]'>
          <ConversationContent className='space-y-3 p-3'>
            {chat.messages.length === 0 && (
              <p>{t('Hi! Ask me about models, prices or how to connect.')}</p>
            )}
            {chat.messages.map((message) => (
              <Message
                key={message.id}
                from={message.from === 'user' ? 'user' : 'assistant'}
              >
                <MessageContent className='max-w-[92%] py-2 break-words'>
                  {message.from === 'user' ? (
                    message.text
                  ) : (
                    <PetReply
                      message={message}
                      isSignedIn={chat.isSignedIn}
                      onRetry={
                        message === lastMessage
                          ? () => chat.retry(message.id)
                          : undefined
                      }
                    />
                  )}
                </MessageContent>
              </Message>
            ))}
            {chat.messages.length === 0 && (
              <div className='flex flex-wrap gap-1.5'>
                {suggestions.map((suggestion) => (
                  <Suggestion
                    key={suggestion.text}
                    suggestion={suggestion.text}
                    size='xs'
                    className='h-auto min-h-6 px-2.5 py-1 whitespace-normal'
                    onClick={(text) => void chat.ask(text, suggestion.answer)}
                  />
                ))}
              </div>
            )}
          </ConversationContent>
        </Conversation>

        <form onSubmit={handleSubmit} className='space-y-1.5 border-t p-2.5'>
          <InputGroup className='h-9'>
            <InputGroupInput
              ref={inputRef}
              value={question}
              maxLength={MAX_QUESTION_LENGTH}
              onChange={(event) => setQuestion(event.target.value)}
              aria-label={t('Ask {{name}} anything', { name: props.petName })}
              placeholder={t('Ask {{name}} anything', { name: props.petName })}
            />
            <InputGroupAddon align='inline-end'>
              {chat.isThinking ? (
                <InputGroupButton
                  size='icon-xs'
                  aria-label={t('Stop')}
                  onClick={chat.stop}
                >
                  <Square aria-hidden='true' />
                </InputGroupButton>
              ) : (
                <InputGroupButton
                  type='submit'
                  size='icon-xs'
                  variant='default'
                  aria-label={t('Send')}
                  disabled={!question.trim()}
                >
                  <SendHorizontal aria-hidden='true' />
                </InputGroupButton>
              )}
            </InputGroupAddon>
          </InputGroup>
          <p className='text-muted-foreground px-1 text-xs'>{note}</p>
        </form>
      </PopoverContent>
    </Popover>
  )
}
