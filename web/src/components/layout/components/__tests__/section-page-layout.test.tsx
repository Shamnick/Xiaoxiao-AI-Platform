import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'

import { PageFooterPortal } from '../page-footer'
import { SectionPageLayout } from '../section-page-layout'

it.each([
  [true, 'overflow-hidden'],
  [false, 'overflow-auto'],
] as const)('keeps pagination outside the content scroll area when fixedContent is %s', (fixedContent, overflow) => {
  render(
    <main>
      <SectionPageLayout scene='logs' fixedContent={fixedContent}>
        <SectionPageLayout.Title>Audit logs</SectionPageLayout.Title>
        <SectionPageLayout.Content>
          <p>Records</p>
          <PageFooterPortal>Pagination</PageFooterPortal>
        </SectionPageLayout.Content>
      </SectionPageLayout>
    </main>
  )

  const content = screen.getByText('Records').parentElement
  expect(content).toHaveClass(overflow)
  expect(content).not.toContainElement(screen.getByText('Pagination'))
  expect(screen.getByRole('main')).toContainElement(screen.getByText('Pagination'))
})
