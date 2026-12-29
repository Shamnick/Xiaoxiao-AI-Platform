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
import { afterEach, describe, expect, test, vi } from 'vitest'

const NAMESPACE = 'translation'

// Starts the application's language setup from scratch, as a page load does.
async function startWith(language: string) {
  vi.resetModules()
  localStorage.setItem('i18nextLng', language)
  // The shared test setup fixes the language and bundles empty resources; a
  // browser detects the language and fetches its text.
  const { default: i18next } = await import('i18next')
  i18next.options.lng = undefined
  i18next.options.resources = undefined
  const config = await import('../config')
  await config.i18nReady
  return config.default
}

afterEach(() => {
  vi.doUnmock('../locales/fr.json')
  localStorage.clear()
})

describe('interface languages', () => {
  test('are translated once startup finishes, without loading the unused ones', async () => {
    const i18n = await startWith('zhCN')

    expect(i18n.t('Language Preferences')).toBe('语言偏好')
    expect(i18n.hasResourceBundle('ja', NAMESPACE)).toBe(false)
    expect(i18n.hasResourceBundle('en', NAMESPACE)).toBe(false)
  })

  test('use English when the browser language is not supported', async () => {
    const i18n = await startWith('de')

    expect(i18n.resolvedLanguage).toBe('en')
    expect(i18n.t('footer.columns.docs.title')).toBe('Documentation')
  })

  test.each([
    ['zhCN', '语言偏好'],
    ['zhTW', '語言偏好'],
    ['ja', '言語設定'],
  ])('load when the user switches to %s', async (language, title) => {
    const i18n = await startWith('en')
    expect(i18n.hasResourceBundle(language, NAMESPACE)).toBe(false)

    await i18n.changeLanguage(language)

    expect(i18n.t('Language Preferences')).toBe(title)
  })

  test('fall back to complete English text when a language fails to load', async () => {
    vi.doMock('../locales/fr.json', () => {
      throw new Error('chunk not found')
    })

    const i18n = await startWith('fr')

    expect(i18n.language).toBe('fr')
    // A key that differs from its text proves the English file is used.
    expect(i18n.t('footer.columns.docs.title')).toBe('Documentation')
  })
})
