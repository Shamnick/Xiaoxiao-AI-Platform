import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'

import { WalletStatsCard } from '../components/wallet-stats-card'

it('gives the balance a full row above secondary metrics on small screens', () => {
  render(<WalletStatsCard user={null} />)
  const balance = screen.getByText('Current Balance')
  const metric = balance.parentElement?.parentElement
  expect(metric).toHaveClass('first:col-span-2', 'sm:first:col-span-1')
  expect(balance).toAppearBefore(screen.getByText('Total Usage'))
  expect(balance).toAppearBefore(screen.getByText('API Requests'))
})
