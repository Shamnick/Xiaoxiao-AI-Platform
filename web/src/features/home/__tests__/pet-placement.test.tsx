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
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { ThemeProvider } from '@/context/theme-provider'
import { api } from '@/lib/api'
import { routeTree } from '@/routeTree.gen'

vi.mock('@/lib/auth-session', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth-session')>()),
  bootstrapAuthentication: vi.fn().mockResolvedValue(null),
}))

// The charts need a canvas and play no part here.
vi.mock('@visactor/react-vchart', () => ({ VChart: () => null }))
vi.mock('@visactor/vchart', () => ({}))
vi.mock('@visactor/vchart-extension', () => ({}))

afterEach(() => localStorage.clear())

async function openPage(path: string) {
  vi.spyOn(api, 'get').mockImplementation(async (url) => ({
    data: {
      success: true,
      data: ['/api/home_page_content', '/api/notice'].includes(url)
        ? ''
        : { status: true },
    },
  }))
  const queryClient = new QueryClient()
  const router = createRouter({
    routeTree,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <RouterProvider router={router} />
      </ThemeProvider>
    </QueryClientProvider>
  )
  await waitFor(() => expect(router.state.status).toBe('idle'))
}

it('lets the pets roam on the home page', async () => {
  await openPage('/')

  expect(
    await screen.findByRole('group', { name: 'AI companions' })
  ).toBeVisible()
})

it.each(['/404', '/sign-in'])(
  'keeps the pets off %s, where they would cover its controls',
  async (path) => {
    await openPage(path)

    expect((await screen.findAllByRole('button')).length).toBeGreaterThan(0)
    expect(screen.queryByRole('group', { name: 'AI companions' })).toBeNull()
  }
)
