import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'

import { PlaygroundEmptyState } from '../playground-empty-state'

it('offers wrapping prompt shortcuts that start a chat from the keyboard', async () => {
  const user = userEvent.setup()
  const select = vi.fn()
  render(<PlaygroundEmptyState onSelectPrompt={select} />)
  const start = screen.getByRole('region', { name: 'Start a playground chat' })
  const code = within(start).getByRole('button', { name: 'Code' })
  expect(code.parentElement).toHaveClass('flex-wrap')
  code.focus()
  await user.keyboard('{Enter}')
  expect(select).toHaveBeenCalledWith('Code')
})
