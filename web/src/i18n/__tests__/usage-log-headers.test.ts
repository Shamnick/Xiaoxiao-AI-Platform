/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { describe, expect, test } from 'vitest'

import i18n, { i18nReady } from '../config'
import { INTERFACE_LANGUAGE_OPTIONS } from '../languages'

describe('common usage log table headers', () => {
  test.each(INTERFACE_LANGUAGE_OPTIONS)(
    '$code gives the Time and Timing columns different headers',
    async ({ code }) => {
      await i18nReady
      // The shared test setup bundles empty resources, which stops the loader.
      i18n.options.resources = undefined
      await i18n.changeLanguage(code)
      expect(i18n.hasResourceBundle(code, 'translation')).toBe(true)
      expect(i18n.t('Timing')).not.toBe(i18n.t('Time'))
    }
  )
})
