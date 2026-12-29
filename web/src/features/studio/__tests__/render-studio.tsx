import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

import { useAuthStore } from '@/stores/auth-store'

import { Studio } from '..'
import { useDraftStore } from '../draft-store'
import { useWorkStore } from '../work-store'

export function renderStudio() {
  const root = createRootRoute()
  const route = createRoute({
    getParentRoute: () => root,
    path: '/studio',
    component: Studio,
  })
  const router = createRouter({
    routeTree: root.addChildren([route]),
    history: createMemoryHistory({ initialEntries: ['/studio'] }),
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}

export function signIn() {
  useAuthStore.getState().auth.setUser({ id: 1, username: 'artist', role: 1 })
}

export async function resetStudio() {
  cleanup()
  sessionStorage.clear()
  localStorage.clear()
  useAuthStore.getState().auth.reset()
  useDraftStore.getState().reset()
  await useWorkStore.getState().open(null)
}

export async function pickModel(name: string) {
  fireEvent.click(screen.getByRole('combobox', { name: 'Model' }))
  fireEvent.click(await screen.findByRole('option', { name: new RegExp(name) }))
}

/** One catalogue reply; media without models may be left out. */
export function catalogue(models: Record<string, unknown[]>) {
  return { data: { data: { image: [], video: [], audio: [], ...models } } }
}
