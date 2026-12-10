import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { expect, it, vi } from 'vitest'

import { Hero } from '../components/sections/hero'

vi.mock('@/hooks/use-status', () => ({ useStatus: () => ({ status: null }) }))
vi.mock('@tanstack/react-router', () => ({
  Link: (props: { to: string; children: ReactNode }) => (
    <a href={props.to}>{props.children}</a>
  ),
}))
vi.mock('../components/neural-network-canvas', () => ({
  NeuralNetworkCanvas: () => null,
}))

it('首页首屏展示文档入口且不展示常用应用支持区块', () => {
  render(<Hero />)

  expect(screen.getByRole('link', { name: 'Docs' })).toHaveAttribute('href', '/docs')
  for (const label of ['Supported Applications', 'Cherry Studio', 'CC Switch', 'More Apps']) {
    expect(screen.queryByText(label)).not.toBeInTheDocument()
  }
  expect(screen.queryByText(/^Supports one-click configuration/)).not.toBeInTheDocument()
})
