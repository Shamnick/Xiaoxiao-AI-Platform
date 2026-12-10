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
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
} from 'react'

import { THEME_STORAGE_KEYS, writeThemePreference } from '@/lib/theme-storage'

// The product ships a single dark theme. The interface below keeps the
// shape consumers already use, but no light or system mode can be selected.
type Theme = 'dark'
type ResolvedTheme = 'dark'

const DEFAULT_THEME: Theme = 'dark'

type ThemeProviderProps = {
  children: React.ReactNode
  defaultTheme?: Theme
  storageKey?: string
}

type ThemeProviderState = {
  defaultTheme: Theme
  resolvedTheme: ResolvedTheme
  theme: Theme
  setTheme: (theme: Theme) => void
  resetTheme: () => void
}

const initialState: ThemeProviderState = {
  defaultTheme: DEFAULT_THEME,
  resolvedTheme: DEFAULT_THEME,
  theme: DEFAULT_THEME,
  setTheme: () => null,
  resetTheme: () => null,
}

const ThemeContext = createContext<ThemeProviderState>(initialState)

export function ThemeProvider({
  children,
  storageKey = THEME_STORAGE_KEYS.mode,
  ...props
}: ThemeProviderProps) {
  useEffect(() => {
    const root = window.document.documentElement
    root.classList.remove('light')
    root.classList.add(DEFAULT_THEME)

    // Drop legacy mode preferences so `light`/`system` never come back.
    let stored: string | null = null
    try {
      stored = window.localStorage.getItem(storageKey)
    } catch {
      stored = null
    }
    if (stored !== null && stored !== DEFAULT_THEME) {
      writeThemePreference(storageKey, null)
    }
  }, [storageKey])

  const setTheme = useCallback(() => {
    writeThemePreference(storageKey, DEFAULT_THEME)
  }, [storageKey])

  const resetTheme = useCallback(() => {
    writeThemePreference(storageKey, null)
  }, [storageKey])

  const contextValue = useMemo(
    () => ({
      defaultTheme: DEFAULT_THEME,
      resolvedTheme: DEFAULT_THEME,
      resetTheme,
      theme: DEFAULT_THEME,
      setTheme,
    }),
    [resetTheme, setTheme]
  )

  return (
    <ThemeContext value={contextValue} {...props}>
      {children}
    </ThemeContext>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useTheme = () => {
  const context = useContext(ThemeContext)

  if (!context) throw new Error('useTheme must be used within a ThemeProvider')

  return context
}
