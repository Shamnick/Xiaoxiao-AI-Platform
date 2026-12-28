import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { expect, test } from 'vitest'

test('the public header paints its divider across the full bar', () => {
  // Vitest does not process CSS imports, so read the stylesheet itself.
  const gatewayStyles = readFileSync(
    resolve(import.meta.dirname, '../../../../styles/gateway-interior.css'),
    'utf8'
  )

  expect(gatewayStyles).toMatch(
    /\[data-gateway='public'\]\s*>\s*header\s*\{[^}]*box-shadow:\s*inset 0 -1px/s
  )
})

test('the ambient header blur stays behind the logo, links and buttons', () => {
  const styles = readFileSync(
    resolve(import.meta.dirname, '../../../../styles/index.css'),
    'utf8'
  )

  expect(styles).toMatch(
    /\.ambient-public-header::after\s*\{[^}]*z-index:\s*-1;[^}]*backdrop-filter/s
  )
})
