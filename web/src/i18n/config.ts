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
import i18n, { type BackendModule } from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { initReactI18next } from 'react-i18next'

import {
  convertDetectedLanguage,
  type InterfaceLanguageCode,
} from './languages'

type LocaleFile = { translation: Record<string, string> }

// Every locale is about 1 MB of text, so each one is its own chunk, fetched
// when its language is selected.
const localeLoaders: Record<
  InterfaceLanguageCode,
  () => Promise<{ default: LocaleFile }>
> = {
  en: () => import('./locales/en.json'),
  zhCN: () => import('./locales/zh.json'),
  fr: () => import('./locales/fr.json'),
  ru: () => import('./locales/ru.json'),
  ja: () => import('./locales/ja.json'),
  vi: () => import('./locales/vi.json'),
  zhTW: () => import('./locales/zh-TW.json'),
}

const localeBackend: BackendModule = {
  type: 'backend',
  init: () => undefined,
  read: async (language, _namespace, callback) => {
    let locale: { default: LocaleFile }
    try {
      locale = await localeLoaders[language as keyof typeof localeLoaders]()
    } catch {
      try {
        locale = await localeLoaders.en()
      } catch (error) {
        callback(error as Error, null)
        return
      }
    }
    callback(null, locale.default.translation)
  },
}

/**
 * Resolves once the detected language can be displayed. It also resolves when
 * that language fails to load: the interface then shows English.
 */
export const i18nReady = i18n
  .use(localeBackend)
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    // English is the choice for a browser in an unsupported language. It does
    // not back the other languages, which would download it for everyone: they
    // hold every key, and a key is itself the English text.
    fallbackLng: (code?: string) => (code ? [] : ['en']),
    supportedLngs: ['en', 'zhCN', 'fr', 'ru', 'ja', 'vi', 'zhTW'],
    load: 'currentOnly',
    nsSeparator: false, // Allow literal colons in keys (e.g., URLs, labels)
    debug: import.meta.env.DEV,
    interpolation: {
      escapeValue: false, // not needed for react as it escapes by default
    },
    detection: {
      order: ['localStorage', 'navigator'],
      caches: ['localStorage'],
      // Browsers report `zh-CN`/`zh-TW`/`zh`; map them onto our `zhCN`/`zhTW`
      // codes (non-Chinese codes pass through for normal supportedLngs matching).
      convertDetectedLanguage,
    },
  })

export default i18n
