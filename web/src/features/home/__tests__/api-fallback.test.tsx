import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, renderHook, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { toast, Toaster } from 'sonner'
import { afterEach, expect, it, vi } from 'vitest'

import { useNotifications } from '@/hooks/use-notifications'
import { useSystemConfig } from '@/hooks/use-system-config'
import { api } from '@/lib/api'
import { createAppQueryClient } from '@/lib/query-client'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { useHomePageContent } from '../hooks/use-home-page-content'

const client = createAppQueryClient()

function HomepageProviders(props: { children: ReactNode }) {
  return (
    <QueryClientProvider client={client}>
      <Toaster />
      {props.children}
    </QueryClientProvider>
  )
}

afterEach(() => {
  cleanup()
  toast.dismiss()
  client.clear()
  localStorage.clear()
  useSystemConfigStore.setState(useSystemConfigStore.getInitialState(), true)
  vi.unstubAllEnvs()
})

it.each([true, false])(
  '可选接口均返回 404 时正常结束加载，仅在 status 也返回 404 时显示服务不可用提示（status 404 = %s）',
  async (statusMissing) => {
    vi.stubEnv('DEV', false)
    const get = vi.spyOn(api, 'get').mockImplementation(async (url) => {
      if (url === '/api/status' && !statusMissing) {
        return { data: { success: true, data: { system_name: 'Test site' } } }
      }
      throw Object.assign(new Error(`Missing ${url}`), {
        response: { status: 404 },
      })
    })

    const { result } = renderHook(
      () => ({
        config: useSystemConfig({ autoLoad: true }),
        notifications: useNotifications(),
        home: useHomePageContent(),
      }),
      { wrapper: HomepageProviders }
    )

    await waitFor(() => {
      expect(result.current.config.loading).toBe(false)
      expect(result.current.notifications.loading).toBe(false)
      expect(result.current.home.isLoaded).toBe(true)
    })
    expect(get.mock.calls.map(([url]) => url).sort()).toEqual([
      '/api/home_page_content',
      '/api/notice',
      '/api/status',
    ])
    expect(result.current.home.content).toBe('')
    expect(result.current.notifications.notice).toBe('')
    expect(result.current.notifications.unreadCount).toBe(0)
    if (statusMissing) {
      expect(await screen.findByText('API service is unavailable')).toBeVisible()
      expect(toast.getToasts()).toHaveLength(1)
    } else {
      expect(result.current.config.systemName).toBe('Test site')
      expect(toast.getToasts()).toHaveLength(0)
    }
  }
)

it('后端完全不可达时首页公共请求静默降级，只保留一条可读的服务不可用提示', async () => {
  // DEV keeps the status query from retrying with production backoff; the
  // degraded UI path under test is the same.
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    throw Object.assign(new Error(`Network Error: ${url}`), {
      code: 'ERR_NETWORK',
    })
  })

  const { result } = renderHook(
    () => ({
      config: useSystemConfig({ autoLoad: true }),
      notifications: useNotifications(),
      home: useHomePageContent(),
    }),
    { wrapper: HomepageProviders }
  )

  await waitFor(() => {
    expect(result.current.config.loading).toBe(false)
    expect(result.current.notifications.loading).toBe(false)
    expect(result.current.home.isLoaded).toBe(true)
  })
  expect(result.current.home.content).toBe('')
  expect(result.current.notifications.notice).toBe('')
  expect(result.current.notifications.unreadCount).toBe(0)
  expect(result.current.config.systemName).toBeTruthy()
  expect(await screen.findByText('API service is unavailable')).toBeVisible()
  expect(toast.getToasts()).toHaveLength(1)
})
