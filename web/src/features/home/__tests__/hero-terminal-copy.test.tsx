import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, expect, it, vi } from 'vitest'

import { HeroTerminalDemo } from '../components/hero-terminal-demo'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('copies only the displayed curl command after each protocol switch', async () => {
  const user = userEvent.setup()
  const success = vi.spyOn(toast, 'success')
  render(<HeroTerminalDemo />)

  for (const [protocol, endpoint, header, field, message] of [
    [
      'Chat',
      '/v1/chat/completions',
      'Authorization',
      'messages',
      'Chat request routed.',
    ],
    [
      'Responses',
      '/v1/responses',
      'Authorization',
      'input',
      'Response workflow ready.',
    ],
    [
      'Claude',
      '/v1/messages',
      'anthropic-version',
      'max_tokens',
      'Claude message routed.',
    ],
    [
      'Gemini',
      '/v1beta/models/{model}:generateContent',
      'x-goog-api-key',
      'parts',
      'Gemini request served.',
    ],
  ]) {
    await user.click(screen.getByRole('button', { name: protocol }))
    const path = within(screen.getByRole('list', { name: 'Request path' }))
    expect(
      path.getAllByRole('listitem').map((node) => node.textContent)
    ).toEqual(['curl', 'xx-gateway', protocol])
    expect(screen.getByRole('button', { pressed: true }).textContent).toBe(
      protocol
    )
    const request = within(screen.getByRole('region', { name: 'Request' }))
    expect(screen.getAllByRole('button', { name: /copy/i })).toHaveLength(1)
    await user.click(request.getByRole('button', { name: 'Copy cURL' }))
    const command = await navigator.clipboard.readText()
    expect(command).toBe(request.getByRole('code').textContent)
    expect(command.startsWith(`curl -X POST "${endpoint}" \\\n`)).toBe(true)
    expect(command).toContain(`  -H "${header}:`)
    expect(command).toContain(`"${field}":`)
    expect(command.endsWith("\n}'")).toBe(true)

    const response =
      within(screen.getByRole('region', { name: 'Response' })).getByRole('code')
        .textContent ?? ''
    expect(JSON.stringify(JSON.parse(response))).toContain(message)
    expect(response).not.toMatch(/<\w+>/)
  }
  expect(success).toHaveBeenCalledWith('Copied to clipboard')
})

it('reports failure when the clipboard and fallback are unavailable', async () => {
  const user = userEvent.setup()
  vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(
    new Error('denied')
  )
  const error = vi.spyOn(toast, 'error')
  render(<HeroTerminalDemo />)
  await user.click(screen.getByRole('button', { name: 'Copy cURL' }))
  expect(error).toHaveBeenCalledWith('Failed to copy to clipboard')
})
