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
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { usePluginSiteStore } from '@/stores/plugin-site-store'

import type { MarketplaceInstallTarget } from '../components/marketplace-install-dialog'
import { MarketplacePanel } from '../components/marketplace-panel'
import { DEFAULT_MARKETPLACE_INDEX_URL } from '../lib/marketplace'
import type { MarketplaceIndex, MarketplaceSource } from '../types'

vi.mock('../components/marketplace-install-dialog', () => ({
  MarketplaceInstallDialog: (props: {
    target: MarketplaceInstallTarget | null
  }) =>
    props.target ? (
      <p>
        Installing {props.target.plugin.key} from {props.target.source.name}
      </p>
    ) : null,
}))
vi.mock('../components/marketplace-plugin-card', () => ({
  MarketplacePluginCard: (props: {
    plugin: { key: string }
    onInstall: () => void
  }) => (
    <button type='button' onClick={props.onInstall}>
      Card {props.plugin.key}
    </button>
  ),
}))
vi.mock('../components/marketplace-sources-dialog', () => ({
  MarketplaceSourcesDialog: (props: { open: boolean }) =>
    props.open ? <p>Sources dialog open</p> : null,
}))

const officialSource: MarketplaceSource = {
  name: 'Official',
  index_url: DEFAULT_MARKETPLACE_INDEX_URL,
}
const githubSource: MarketplaceSource = {
  name: 'GitHub',
  index_url: 'https://github.example/raw/index.json',
}

const officialIndex: MarketplaceIndex = {
  indexVersion: 1,
  name: 'Official catalog',
  plugins: [],
}
const githubIndex: MarketplaceIndex = {
  indexVersion: 1,
  name: 'GitHub catalog',
  plugins: [],
}

const queryClients: QueryClient[] = []

function renderPanel(
  sources: MarketplaceSource[] = [officialSource]
): QueryClient {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Number.POSITIVE_INFINITY },
    },
  })
  queryClient.setQueryData(['task-plugin-marketplace-sources'], sources)
  queryClient.setQueryData(['task-plugins'], [])
  queryClients.push(queryClient)

  render(
    <QueryClientProvider client={queryClient}>
      <MarketplacePanel onKindChange={() => undefined} />
    </QueryClientProvider>
  )
  return queryClient
}

function requestedUrls(fetchMock: ReturnType<typeof vi.fn>): string[] {
  return fetchMock.mock.calls.map(([input]) => String(input))
}

function installIndexFetchMock() {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    const index = url === githubSource.index_url ? githubIndex : officialIndex
    return new Response(JSON.stringify(index), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function sourceMenu(): HTMLElement {
  return screen.getByRole('button', { name: 'Plugin download site' })
}

async function menuChoices(user: ReturnType<typeof userEvent.setup>) {
  await user.click(sourceMenu())
  const names = screen
    .getAllByRole('menuitemradio')
    .map((item) => item.textContent)
  await user.keyboard('{Escape}')
  return names
}

afterEach(() => {
  for (const queryClient of queryClients) queryClient.clear()
  queryClients.length = 0
  vi.unstubAllGlobals()
  usePluginSiteStore.setState({ site: 'ai' })
})

describe('MarketplacePanel source switch', () => {
  test('selects only the official source by default and hides both URLs', async () => {
    const fetchMock = installIndexFetchMock()
    renderPanel()

    expect(
      await screen.findByRole('heading', {
        name: officialIndex.name,
      })
    ).toBeInTheDocument()
    expect(screen.queryByText(DEFAULT_MARKETPLACE_INDEX_URL)).toBeNull()
    expect(screen.queryByText(githubSource.index_url)).toBeNull()
    expect(sourceMenu()).toHaveTextContent('Official')
    expect(requestedUrls(fetchMock)).toContain(DEFAULT_MARKETPLACE_INDEX_URL)
    expect(requestedUrls(fetchMock)).not.toContain(githubSource.index_url)
  })

  test('loads a second source only after the administrator switches to it', async () => {
    const fetchMock = installIndexFetchMock()
    const user = userEvent.setup()
    renderPanel([officialSource, githubSource])
    await screen.findByRole('heading', { name: officialIndex.name })

    expect(requestedUrls(fetchMock)).not.toContain(githubSource.index_url)

    await user.click(screen.getByRole('button', { name: 'Community plugins' }))
    await user.click(sourceMenu())
    await user.click(screen.getByRole('menuitemradio', { name: 'GitHub' }))

    expect(
      await screen.findByRole('heading', { name: githubIndex.name })
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: officialIndex.name })
    ).toBeNull()
    expect(sourceMenu()).toHaveTextContent('GitHub')
    expect(requestedUrls(fetchMock)).toContain(githubSource.index_url)
  })

  test('does not request a second source automatically when the official source fails', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url === DEFAULT_MARKETPLACE_INDEX_URL) {
        return new Response('', { status: 503 })
      }
      return new Response(JSON.stringify(githubIndex), { status: 200 })
    })
    vi.stubGlobal('fetch', fetchMock)
    renderPanel([officialSource, githubSource])

    expect(
      await screen.findByText('Could not load this source')
    ).toBeInTheDocument()
    expect(requestedUrls(fetchMock)).toContain(DEFAULT_MARKETPLACE_INDEX_URL)
    expect(requestedUrls(fetchMock)).not.toContain(githubSource.index_url)
  })

  test('revalidates the index instead of reusing a stale browser-cached copy', async () => {
    const staleIndex: MarketplaceIndex = { ...officialIndex, name: 'Stale' }
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        const revalidated = ['no-cache', 'no-store', 'reload'].includes(
          init?.cache ?? 'default'
        )
        return new Response(
          JSON.stringify(revalidated ? officialIndex : staleIndex),
          { status: 200 }
        )
      })
    )
    renderPanel()

    expect(
      await screen.findByRole('heading', { name: officialIndex.name })
    ).toBeInTheDocument()
  })
})

// The built-in community source is disabled, so the community group is
// exercised with a source the administrator added themselves.
const communitySource: MarketplaceSource = {
  name: 'Community',
  index_url: 'https://community.example/index.json',
}

function communityPlugin(key: string, recommended = false) {
  return {
    key,
    name: key,
    latest: '1.0.0',
    recommended,
    versions: [{ version: '1.0.0', path: `files/${'a'.repeat(64)}` }],
  }
}

describe('MarketplacePanel community plugins', () => {
  test('lists community and third-party sources under Community plugins with the warning', async () => {
    const mirror = {
      name: 'Mirror',
      index_url: 'https://mirror.example/i.json',
    }
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const index =
        String(input) === communitySource.index_url
          ? {
              indexVersion: 1,
              name: 'Community catalog',
              plugins: [
                communityPlugin('bob_bar'),
                communityPlugin('alice_foo', true),
              ],
            }
          : officialIndex
      return new Response(JSON.stringify(index), { status: 200 })
    })
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    renderPanel([officialSource, communitySource, mirror])
    await screen.findByRole('heading', { name: officialIndex.name })
    expect(
      screen.queryByText(/Community plugins come from their authors/)
    ).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Community plugins' }))

    expect(
      await screen.findByRole('region', { name: 'Community catalog' })
    ).toBeVisible()
    expect(
      screen.getByText(
        'Community plugins are published and maintained by their authors. Check the source before you install.'
      )
    ).toBeVisible()
    expect(await menuChoices(user)).toEqual(['Community', 'Mirror'])
    // An administrator-added list cannot mark plugins recommended, so the
    // plugins are listed without recommended/more groups.
    expect(screen.queryByRole('heading', { name: 'Recommended' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'More plugins' })).toBeNull()
    expect(screen.getByLabelText('Plugin code')).toHaveAttribute(
      'placeholder',
      '12345678'
    )
    expect(requestedUrls(fetchMock)).toContain(communitySource.index_url)
  })

  test('the official list shows its recommended plugins in their own group', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          ...officialIndex,
          plugins: [communityPlugin('sora'), communityPlugin('incho', true)],
        })
      )
    )
    renderPanel([officialSource])

    expect(
      await screen.findByRole('heading', { name: 'Recommended' })
    ).toBeVisible()
    expect(screen.getByRole('heading', { name: 'More plugins' })).toBeVisible()
  })

  test('a list added by the administrator cannot mark plugins recommended', async () => {
    const mirror = {
      name: 'Mirror',
      index_url: 'https://mirror.example/i.json',
    }
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) =>
        Response.json(
          String(input) === mirror.index_url
            ? {
                indexVersion: 1,
                name: 'Mirror catalog',
                plugins: [
                  communityPlugin('bob_bar'),
                  communityPlugin('eve_ad', true),
                ],
              }
            : officialIndex
        )
      )
    )
    const user = userEvent.setup()
    renderPanel([officialSource, mirror])
    await screen.findByRole('heading', { name: officialIndex.name })

    await user.click(screen.getByRole('button', { name: 'Community plugins' }))

    await screen.findByRole('heading', { name: 'Mirror catalog' })
    expect(screen.getByRole('button', { name: 'Card eve_ad' })).toBeVisible()
    expect(screen.queryByRole('heading', { name: 'Recommended' })).toBeNull()
  })

  test('official tab: the code lookup shares the top row with the market switch; the list header has only the source menu and Refresh', async () => {
    installIndexFetchMock()
    const user = userEvent.setup()
    renderPanel()

    const list = await screen.findByRole('region', {
      name: officialIndex.name,
    })
    expect(
      within(list)
        .getAllByRole('button')
        .map(
          (button) => button.getAttribute('aria-label') ?? button.textContent
        )
    ).toEqual(['Plugin download site', 'Refresh'])
    expect(await menuChoices(user)).toEqual(['Official'])

    const topRow = screen
      .getByLabelText('Plugin code')
      .closest('form')?.parentElement
    expect(topRow).toContainElement(
      screen.getByRole('button', { name: 'Official plugins' })
    )
    expect(topRow).not.toContainElement(list)
  })

  test('Manage sources opens from the source menu', async () => {
    installIndexFetchMock()
    const user = userEvent.setup()
    renderPanel()
    await screen.findByRole('heading', { name: officialIndex.name })

    await user.click(sourceMenu())
    await user.click(screen.getByRole('menuitem', { name: 'Manage sources' }))

    expect(await screen.findByText('Sources dialog open')).toBeVisible()
  })

  test('community tab puts the warning in the list header and keeps the code lookup on top, sized for 8 digits', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const index =
          String(input) === communitySource.index_url
            ? {
                indexVersion: 1,
                name: 'Community catalog',
                plugins: [communityPlugin('alice_foo')],
              }
            : officialIndex
        return new Response(JSON.stringify(index), { status: 200 })
      })
    )
    const user = userEvent.setup()
    renderPanel([officialSource, communitySource])
    await screen.findByRole('heading', { name: officialIndex.name })

    await user.click(screen.getByRole('button', { name: 'Community plugins' }))

    const list = await screen.findByRole('region', {
      name: 'Community catalog',
    })
    expect(
      within(list).getByText(
        'Community plugins are published and maintained by their authors. Check the source before you install.'
      )
    ).toBeVisible()
    const input = screen.getByLabelText('Plugin code')
    expect(list).not.toContainElement(input)
    expect(input).toHaveClass('w-36')
  })

  test('tells the administrator to add a source when the community list has none', async () => {
    installIndexFetchMock()
    const user = userEvent.setup()
    renderPanel()
    await screen.findByRole('heading', { name: officialIndex.name })
    await user.click(screen.getByRole('button', { name: 'Community plugins' }))
    expect(screen.getByText('Add a source to browse its plugins.')).toBeVisible()
    // Official plugin codes can still be looked up.
    expect(screen.getByLabelText('Plugin code')).toBeVisible()
  })

  test('a pasted plugin code is looked up in the official sources only', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url === DEFAULT_MARKETPLACE_INDEX_URL) {
        return new Response(
          JSON.stringify({
            indexVersion: 1,
            name: officialIndex.name,
            plugins: [
              {
                key: 'alice_foo',
                name: 'alice_foo',
                latest: '1.0.0',
                code: '40817265',
                versions: [
                  { version: '1.0.0', path: 'tasks/alice_foo/1.0.0/plugin.js' },
                ],
              },
            ],
          }),
          { status: 200 }
        )
      }
      return new Response(JSON.stringify({ indexVersion: 1, plugins: [] }), {
        status: 200,
      })
    })
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    renderPanel([officialSource])
    const input = await screen.findByLabelText('Plugin code')

    // Only 8 digits can be looked up; the old owner/repo form is not a code.
    await user.type(input, 'alice/community-plugins/foo')
    expect(screen.getByRole('button', { name: 'Find' })).toBeDisabled()

    await user.clear(input)
    await user.type(input, '12345678')
    await user.click(screen.getByRole('button', { name: 'Find' }))
    expect(await screen.findByText('No plugin has this code.')).toBeVisible()

    await user.clear(input)
    await user.type(input, ' 40817265 ')
    await user.click(screen.getByRole('button', { name: 'Find' }))
    // Find shows the plugin; installing starts from its card.
    expect(
      await screen.findByText('Result for plugin code 40817265')
    ).toBeVisible()
    expect(screen.queryByText(/^Installing/)).toBeNull()
    const result = screen
      .getByText('Result for plugin code 40817265')
      .closest('section') as HTMLElement
    await user.click(
      within(result).getByRole('button', { name: 'Card alice_foo' })
    )
    expect(
      await screen.findByText('Installing alice_foo from Official')
    ).toBeVisible()
    await user.click(within(result).getByRole('button', { name: 'Clear' }))
    expect(screen.queryByText('Result for plugin code 40817265')).toBeNull()
    // No community site is contacted for a code lookup.
    expect(
      requestedUrls(fetchMock).some((url) => url.includes('/resolve'))
    ).toBe(false)
  })

  test('an official plugin code opens the install dialog for the official source', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url === DEFAULT_MARKETPLACE_INDEX_URL) {
        return new Response(
          JSON.stringify({
            indexVersion: 1,
            name: officialIndex.name,
            plugins: [
              {
                key: 'sora',
                name: 'Sora',
                latest: '1.0.0',
                code: '10000001',
                versions: [{ version: '1.0.0', path: 'sora/1.0.0/plugin.js' }],
              },
            ],
          }),
          { status: 200 }
        )
      }
      if (new URL(url).pathname.endsWith('/resolve')) {
        return new Response('', { status: 404 })
      }
      return new Response(JSON.stringify({ indexVersion: 1, plugins: [] }), {
        status: 200,
      })
    })
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    renderPanel([officialSource, communitySource])
    const input = await screen.findByLabelText('Plugin code')

    await user.type(input, '10000001')
    await user.click(screen.getByRole('button', { name: 'Find' }))
    const result = (
      await screen.findByText('Result for plugin code 10000001')
    ).closest('section') as HTMLElement
    expect(within(result).getByText('Official')).toBeVisible()
    await user.click(within(result).getByRole('button', { name: 'Card sora' }))
    expect(
      await screen.findByText('Installing sora from Official')
    ).toBeVisible()
    expect(
      requestedUrls(fetchMock).some((url) => url.includes('/resolve'))
    ).toBe(false)

    // Not an official code: no community site exists to ask next.
    await user.clear(input)
    await user.type(input, '12345679')
    await user.click(screen.getByRole('button', { name: 'Find' }))
    expect(await screen.findByText('No plugin has this code.')).toBeVisible()
    expect(
      requestedUrls(fetchMock).some((url) => url.includes('/resolve'))
    ).toBe(false)
  })
})
