import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { expect, it, vi } from 'vitest'

import { About } from '..'

const query = vi.hoisted(() => ({ data: { data: '' }, isLoading: false }))

vi.mock('@tanstack/react-query', () => ({ useQuery: () => query }))
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))
vi.mock('@/components/layout', () => ({
  PublicLayout: ({ children }: { children: ReactNode }) => children,
}))
vi.mock('@/components/rich-content', () => ({ RichContent: () => null }))
vi.mock('../api', () => ({ getAboutContent: vi.fn() }))

it.each(['', 'https://example.org/about', '<h1>About</h1>', '# About'])(
  'keeps the project attribution and license alongside content %j',
  (content) => {
    query.data.data = content
    render(<About />)
    expect(
      screen.getByRole('link', {
        name: 'footer.newapi.projectAttributionSuffix',
      })
    ).toHaveAttribute('href', 'https://github.com/QuantumNous/new-api')
    expect(
      screen.getByRole('link', { name: 'AGPL v3.0 License' })
    ).toHaveAttribute(
      'href',
      'https://github.com/QuantumNous/new-api/blob/main/LICENSE'
    )
  }
)
