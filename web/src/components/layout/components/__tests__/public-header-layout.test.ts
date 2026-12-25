import { expect, test } from 'vitest'

import gatewayStyles from '@/styles/gateway-interior.css?inline'

test('the public header paints its divider across the full bar', () => {
  expect(gatewayStyles).toMatch(
    /\[data-gateway='public'\]\s*>\s*header\s*\{[^}]*box-shadow:\s*inset 0 -1px/s
  )
})
