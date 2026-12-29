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
import { lazy, Suspense, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useMediaQuery } from '@/hooks'
import { useAuthStore } from '@/stores/auth-store'

import '@/styles/home-pets.css'

import { petPerches, usePetMotion, type PetKind } from '../hooks/use-pet-motion'
import { Pet } from './pet'

// Most visitors never open the chat, so the home page does not wait for it.
const PetChat = lazy(async () => ({
  default: (await import('./pet-chat')).PetChat,
}))

const REMARK_TIME = 6000
const petName = '小小'
const petIcons: Record<PetKind, string> = { crab: '🦀', robot: '🤖' }
const defaultMessages = {
  crab: [
    'Hello! I am {{name}}. Click me and ask me anything 🦀',
    'Patrolling the model universe. All systems nominal 🧠',
    'The gateway is ready. Pick a model and let us go ✨',
    'Keeping an eye on every request and response 🔐',
    'Need a hand? I am right here 🚀',
  ],
  robot: [
    'Systems online! Ask {{name}} about any model ⚡',
    'All model channels are standing by 🤖',
    'Response stream looks good. Keep building ✨',
    'Secure connection established 🔐',
    'Ready when you are. Let us make something 🚀',
  ],
}

export function HomePets() {
  const { t } = useTranslation()
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [active, setActive] = useState<PetKind>('crab')
  const [sleeping, setSleeping] = useState(false)
  const [bubbleIndex, setBubbleIndex] = useState(0)
  const [chatOpen, setChatOpen] = useState(false)
  // Kept once opened, so that closing the chat does not lose the conversation.
  const [chatUsed, setChatUsed] = useState(false)
  const [thinking, setThinking] = useState(false)
  const user = useAuthStore((state) => state.auth.user)
  const { canvasRef, elements, grab, drag, release } = usePetMotion({
    reducedMotion,
    sleeping,
    talking: chatOpen ? active : null,
  })
  const messages = defaultMessages[active]

  useEffect(() => {
    const updateSection = () => {
      // The page content may render after the pets do.
      const sections = [
        ...document.querySelectorAll<HTMLElement>('[data-home-pet-section]'),
      ]
      const visible = sections.reduce((best, section, index) => {
        return section.getBoundingClientRect().top <= window.innerHeight * 0.48
          ? index
          : best
      }, 0)
      setBubbleIndex(visible)
    }
    updateSection()
    window.addEventListener('scroll', updateSection, { passive: true })
    window.addEventListener('resize', updateSection)
    return () => {
      window.removeEventListener('scroll', updateSection)
      window.removeEventListener('resize', updateSection)
    }
  }, [])

  const key = messages[Math.min(bubbleIndex, messages.length - 1)]
  let message = key ? t(key, { name: petName }) : ''
  if (user && active === 'crab' && bubbleIndex === 0) {
    message = t('Welcome back, {{user}}! Click me and ask anything 🦀', {
      user: user.display_name || user.username,
    })
  }

  // A remark is there to be read once, not to hang over the page.
  const [quietMessage, setQuietMessage] = useState('')
  useEffect(() => {
    const timeout = window.setTimeout(
      () => setQuietMessage(message),
      message.length * 38 + REMARK_TIME
    )
    return () => window.clearTimeout(timeout)
  }, [message])

  useEffect(() => {
    if (reducedMotion || chatOpen) return
    let idle = window.setTimeout(() => setSleeping(true), 12000)
    const resetIdle = () => {
      setSleeping(false)
      window.clearTimeout(idle)
      idle = window.setTimeout(() => setSleeping(true), 12000)
    }
    window.addEventListener('pointerdown', resetIdle, { passive: true })
    window.addEventListener('pointermove', resetIdle, { passive: true })
    window.addEventListener('scroll', resetIdle, { passive: true })
    window.addEventListener('keydown', resetIdle)
    return () => {
      window.clearTimeout(idle)
      window.removeEventListener('pointerdown', resetIdle)
      window.removeEventListener('pointermove', resetIdle)
      window.removeEventListener('scroll', resetIdle)
      window.removeEventListener('keydown', resetIdle)
    }
  }, [reducedMotion, chatOpen])

  const speak = (kind: PetKind) => {
    if (chatOpen) return
    setActive(kind)
    setQuietMessage('')
  }

  const chatWith = (kind: PetKind) => {
    setSleeping(false)
    setActive(kind)
    setChatUsed(true)
    setChatOpen(!(chatOpen && active === kind))
  }

  return (
    <div className='xx-home-pets' role='group' aria-label={t('AI companions')}>
      <canvas ref={canvasRef} className='xx-pet-stars' aria-hidden='true' />
      {(['crab', 'robot'] as const).map((kind) => (
        <Pet
          key={kind}
          kind={kind}
          position={petPerches[kind]}
          name={`${petName} ${petIcons[kind]}`}
          active={active === kind && quietMessage !== message}
          thinking={thinking && active === kind}
          chatOpen={chatOpen && active === kind}
          reducedMotion={reducedMotion}
          sleeping={sleeping && !reducedMotion}
          message={message}
          ref={(element) => {
            elements.current[kind] = element
          }}
          onGrab={() => grab(kind)}
          onDrag={(position) => drag(kind, position)}
          onRelease={(velocity) => release(kind, velocity)}
          onNotice={() => speak(kind)}
          onChat={() => chatWith(kind)}
        />
      ))}
      {chatUsed && (
        <Suspense fallback={null}>
          <PetChat
            pet={active}
            petName={petName}
            open={chatOpen}
            getAnchor={() => elements.current[active]}
            onClose={() => setChatOpen(false)}
            onThinkingChange={setThinking}
          />
        </Suspense>
      )}
    </div>
  )
}
