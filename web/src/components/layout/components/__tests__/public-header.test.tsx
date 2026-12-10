import { act, fireEvent, render, screen } from '@testing-library/react'
import { createInstance } from 'i18next'
import type { ComponentProps } from 'react'
import { I18nextProvider } from 'react-i18next'
import { expect, test, vi } from 'vitest'

import { PublicHeader } from '../public-header'

const { useStatus } = vi.hoisted(() => ({ useStatus: vi.fn() }))
vi.mock('@/hooks/use-status', () => ({ useStatus }))
vi.mock('@/hooks/use-system-config', () => ({ useSystemConfig: () => ({}) }))
vi.mock('@/hooks/use-notifications', () => ({ useNotifications: () => ({}) }))
vi.mock('@/features/system-update/system-update-action', () => ({
  SystemUpdateAction: () => null,
}))
vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  Link: ({ to, ...props }: ComponentProps<'a'> & { to: string }) => (
    <a href={to} {...props} />
  ),
  useNavigate: () => vi.fn(),
  useRouterState: () => ({ location: { pathname: '/' } }),
}))

test.each(['dynamic', 'fallback'])(
  '%s navigation follows the active language',
  async (source) => {
    const dynamic = source === 'dynamic'
    useStatus.mockReturnValue({
      status: {
        HeaderNavModules: {
          home: false,
          about: false,
          console: false,
          rankings: false,
          pricing: { enabled: dynamic, requireAuth: true },
          docs: dynamic,
        },
        docs_link: 'https://example.com',
      },
    })
    const i18n = createInstance()
    await i18n.init({
      lng: 'en',
      resources: {
        en: { translation: {} },
        zh: {
          translation: {
            'Model Square': '模型广场',
            模型广场: '重复翻译',
            Docs: '文档',
            文档: '重复翻译',
          },
        },
      },
    })
    render(
      <I18nextProvider i18n={i18n}>
        <PublicHeader
          showNotifications={false}
          showAuthButtons={false}
          showLanguageSwitcher={false}
          navLinks={[
            { title: 'Model Square', href: '/fallback', requiresAuth: true },
            { title: 'Docs', href: 'https://example.org', external: true },
          ]}
        />
      </I18nextProvider>
    )
    expect(screen.getAllByRole('link', { name: 'Model Square' })).toHaveLength(
      2
    )
    await act(() => i18n.changeLanguage('zh'))
    for (const label of ['模型广场', '文档']) {
      expect(screen.getAllByRole('link', { name: label })).toHaveLength(2)
      expect(screen.getByTitle(label)).toHaveTextContent(label)
    }
    const link = screen.getByTitle('模型广场')
    expect(link).toHaveAttribute('href', dynamic ? '/pricing' : '/fallback')
    fireEvent.click(link)
    expect(
      await screen.findByText('Please sign in to view 模型广场.')
    ).toBeInTheDocument()
  }
)
