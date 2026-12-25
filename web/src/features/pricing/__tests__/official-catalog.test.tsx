import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'

import { OfficialReferencePrice } from '../components/official-catalog'
import globalPrices from '../official/global.json'
import mediaPrices from '../official/media.json'
import textPrices from '../official/text.json'

it.each([...globalPrices, ...mediaPrices, ...textPrices])(
  'expands the official reference for $id',
  async (entry) => {
    render(<OfficialReferencePrice modelName={entry.id} />)
    const summary = screen.getByText('Official reference prices')
    expect(summary.closest('details')).not.toHaveAttribute('open')
    await userEvent.click(summary)
    expect(summary.closest('details')).toHaveAttribute('open')
    expect(screen.getByText(entry.checkedAt)).toBeVisible()
    for (const url of entry.sources) {
      expect(screen.getByRole('link', { name: url })).toHaveAttribute(
        'href',
        url
      )
    }
    for (const rate of entry.rates) {
      expect(screen.getByText(rate.label)).toBeVisible()
      expect(
        screen.getAllByText(
          `${entry.currency} ${rate.price}${rate.unit.replace(/^(元\/|每)/, '/')}`
        )[0]
      ).toBeVisible()
    }
    await userEvent.click(summary)
    expect(summary.closest('details')).not.toHaveAttribute('open')
  }
)

it('omits the reference for an unmatched model variant', () => {
  const { container } = render(
    <OfficialReferencePrice modelName={`${textPrices[0].id}-custom`} />
  )
  expect(container).toBeEmptyDOMElement()
})
