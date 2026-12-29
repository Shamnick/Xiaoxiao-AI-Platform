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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'

import { HomePets } from '../components/home-pets'

type StreamListener = (event: { data?: string; readyState?: number }) => void

/** The network edge of a streamed answer. */
class FakeSource {
  static sent: {
    model: string
    messages: { role: string; content: string }[]
  }[] = []
  static current: FakeSource
  listeners = new Map<string, StreamListener>()
  closed = false

  constructor(_: string, options: { payload: string }) {
    FakeSource.sent.push(JSON.parse(options.payload))
    FakeSource.current = this
  }
  addEventListener(type: string, listener: StreamListener) {
    this.listeners.set(type, listener)
  }
  stream() {}
  close() {
    this.closed = true
  }
  say(content: string) {
    this.message(JSON.stringify({ choices: [{ delta: { content } }] }))
  }
  message(data: string) {
    act(() => this.listeners.get('message')?.({ data }))
  }
  fail(message: string) {
    act(() =>
      this.listeners.get('error')?.({
        data: JSON.stringify({ error: { message } }),
      })
    )
  }
}

vi.mock('sse.js', () => ({
  get SSE() {
    return FakeSource
  },
}))

const model = (model_name: string) => ({
  model_name,
  model_ratio: 1,
  completion_ratio: 1,
  quota_type: 0,
  enable_groups: ['default'],
})

let userModels: string[]

beforeEach(() => {
  FakeSource.sent = []
  userModels = ['gpt-5.4-mini']
  HTMLElement.prototype.setPointerCapture = vi.fn()
  HTMLElement.prototype.releasePointerCapture = vi.fn()
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    const bodies: Record<string, unknown> = {
      '/api/pricing': {
        success: true,
        data: [model('gpt-5.4-mini'), model('gpt-image-2'), model('kling-3.0')],
        vendors: [],
        group_ratio: { default: 1 },
      },
      '/api/user/self/groups': {
        success: true,
        data: { default: { desc: '', ratio: 1 } },
      },
      '/api/user/models': { success: true, data: userModels },
      '/api/user/self': { success: true, data: { quota: 500000 } },
    }
    return { data: bodies[url] ?? { success: true, data: {} } }
  })
})

afterEach(() => {
  act(() => useAuthStore.getState().auth.reset())
  localStorage.clear()
  vi.restoreAllMocks()
})

function signIn() {
  const now = Math.floor(Date.now() / 1000)
  useAuthStore.getState().auth.setBundle({
    access_token: 'test-token',
    token_type: 'Bearer',
    access_expires_at: now + 3600,
    user: { id: 1, username: 'lin', role: 1 },
    session: {
      sid: 'test-session',
      current: true,
      login_method: 'password',
      ip: '',
      user_agent: '',
      created_at: now,
      last_active_at: now,
      expires_at: now + 3600,
    },
  })
}

async function openChat(pet = /🦀/) {
  const user = userEvent.setup()
  const router = createRouter({
    routeTree: createRootRoute({ component: HomePets }),
    history: createMemoryHistory(),
  })
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  await user.click(await screen.findByRole('button', { name: pet }))
  const dialog = await screen.findByRole('dialog', { name: '小小' })
  return { user, dialog: within(dialog) }
}

async function ask(
  chat: Awaited<ReturnType<typeof openChat>>,
  question: string
) {
  await chat.user.type(chat.dialog.getByRole('textbox'), `${question}{Enter}`)
}

describe('talking to the pets', () => {
  it('opens beside the pet with the question box ready, and closes on a second click', async () => {
    const { user, dialog } = await openChat(/🤖/)
    const pet = screen.getByRole('button', { name: /🤖/, hidden: true })

    await waitFor(() => expect(dialog.getByRole('textbox')).toHaveFocus())
    expect(pet).toHaveAttribute('aria-expanded', 'true')

    await user.click(pet)
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )
    expect(pet).toHaveAttribute('aria-expanded', 'false')
  })

  it('answers a question about the models without asking a model', async () => {
    signIn()
    const chat = await openChat()
    await chat.dialog.findByRole('button', {
      name: 'Which image models are there?',
    })

    await ask(chat, '有哪些图片模型')

    expect(
      await chat.dialog.findByRole('link', { name: 'gpt-image-2' })
    ).toHaveAttribute('href', '/pricing/gpt-image-2')
    expect(
      chat.dialog.queryByRole('link', { name: 'kling-3.0' })
    ).not.toBeInTheDocument()
    expect(FakeSource.sent).toHaveLength(0)
  })

  it('offers to sign in when a visitor asks something only a model can answer', async () => {
    const chat = await openChat()

    await ask(chat, '帮我写一首诗')

    expect(
      await chat.dialog.findByRole('button', { name: 'Sign in' })
    ).toHaveAttribute('href', '/sign-in')
    expect(FakeSource.sent).toHaveLength(0)
  })

  it('streams the answer of the named model and remembers the conversation', async () => {
    signIn()
    const chat = await openChat()
    await chat.dialog.findByText(/gpt-5\.4-mini answers the rest/)

    await ask(chat, '帮我写一首诗')
    await waitFor(() => expect(FakeSource.sent).toHaveLength(1))
    FakeSource.current.say('海')
    FakeSource.current.say('是蓝的')
    FakeSource.current.message('[DONE]')
    expect(await chat.dialog.findByText('海是蓝的')).toBeVisible()

    await ask(chat, '再短一点')
    await waitFor(() => expect(FakeSource.sent).toHaveLength(2))
    expect(FakeSource.sent[1].model).toBe('gpt-5.4-mini')
    expect(FakeSource.sent[1].messages.slice(1)).toEqual([
      { role: 'user', content: '帮我写一首诗' },
      { role: 'assistant', content: '海是蓝的' },
      { role: 'user', content: '再短一点' },
    ])
  })

  it('shows why an answer failed and asks again on retry', async () => {
    signIn()
    const chat = await openChat()

    await ask(chat, '帮我写一首诗')
    await waitFor(() => expect(FakeSource.sent).toHaveLength(1))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    FakeSource.current.fail('Insufficient balance')

    expect(await chat.dialog.findByRole('alert')).toHaveTextContent(
      'Insufficient balance'
    )
    await chat.user.click(chat.dialog.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(FakeSource.sent).toHaveLength(2))
    expect(chat.dialog.getAllByText('帮我写一首诗')).toHaveLength(1)
  })

  it('stops an answer and keeps what has arrived', async () => {
    signIn()
    const chat = await openChat()

    await ask(chat, '帮我写一首诗')
    await waitFor(() => expect(FakeSource.sent).toHaveLength(1))
    FakeSource.current.say('海是')
    await chat.user.click(chat.dialog.getByRole('button', { name: 'Stop' }))

    expect(FakeSource.current.closed).toBe(true)
    expect(await chat.dialog.findByText('海是')).toBeVisible()
    expect(chat.dialog.getByRole('button', { name: 'Send' })).toBeVisible()
  })

  it('says so when the account has no chat model', async () => {
    userModels = ['kling-3.0']
    signIn()
    const chat = await openChat()

    await ask(chat, '帮我写一首诗')

    expect(
      await chat.dialog.findByText(/No chat model is available/)
    ).toBeVisible()
    expect(FakeSource.sent).toHaveLength(0)
  })

  it('shows the current balance to a signed-in user', async () => {
    signIn()
    const chat = await openChat()

    await ask(chat, '我的余额')

    expect(await chat.dialog.findByText(/Your balance is .*1/)).toBeVisible()
  })
})
