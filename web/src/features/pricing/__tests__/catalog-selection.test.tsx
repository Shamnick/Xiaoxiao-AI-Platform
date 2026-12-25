import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { PropsWithChildren } from 'react'
import { afterEach, expect, it, vi } from 'vitest'

import { usePricingPreferencesStore } from '@/stores/pricing-preferences-store'

import { Pricing } from '..'

const data = vi.hoisted(() => ({ models: [] as { model_name: string }[] }))
vi.mock('../hooks/use-pricing-data', () => ({ usePricingData: () => data }))
vi.mock('../hooks/use-filters', () => ({
  useFilters: () => ({ filteredModels: data.models }),
}))
vi.mock('@/components/layout', () => ({
  PublicLayout: ({ children }: PropsWithChildren) => children,
}))
vi.mock('@/components/page-transition', () => ({
  FadeIn: ({ children }: PropsWithChildren) => children,
  PageTransition: ({ children }: PropsWithChildren) => children,
}))
vi.mock('../components', () => ({
  SearchBar: () => null,
  PricingSidebar: () => null,
  PricingToolbar: () => null,
  PricingTable: () => null,
}))
vi.mock('../components/official-catalog', () => ({
  OfficialCatalog: () => <main>Reference models</main>,
  officialCount: 1,
}))

const store = usePricingPreferencesStore

afterEach(() => {
  store.setState(store.getInitialState())
  store.persist.clearStorage()
  data.models = []
})

it('offers the official catalog from the empty site and allows switching back', async () => {
  render(<Pricing />)
  const site = screen.getByRole('button', { name: /Site settlement prices/ })
  expect(site).toBeEnabled()
  expect(site).toHaveAttribute('aria-pressed', 'true')
  const empty = within(screen.getByRole('main'))
  expect(empty.getByText(/No models are enabled on this site/)).toBeVisible()
  await userEvent.click(
    empty.getByRole('button', { name: /Official catalog/i })
  )
  expect(screen.getByText('Reference models')).toBeVisible()
  await userEvent.click(site)
  expect(site).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByText(/No models are enabled on this site/)).toBeVisible()
})

it('starts each visit on site prices even after a saved or manual official choice', async () => {
  localStorage.setItem(
    'model-pricing-preferences',
    JSON.stringify({
      state: { currency: 'site', catalog: 'official' },
      version: 0,
    })
  )
  await store.persist.rehydrate()
  data.models = [{ model_name: 'site-model' }]
  const visit = render(<Pricing />)
  const site = () =>
    screen.getByRole('button', { name: /Site settlement prices/ })
  expect(site()).toHaveAttribute('aria-pressed', 'true')
  await userEvent.click(
    screen.getByRole('button', { name: /Official catalog/ })
  )
  data.models = []
  visit.rerender(<Pricing />)
  expect(screen.getByText('Reference models')).toBeVisible()
  visit.unmount()
  render(<Pricing />)
  expect(site()).toHaveAttribute('aria-pressed', 'true')
})
