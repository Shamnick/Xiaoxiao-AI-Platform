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
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

type ErrorShellProps = {
  /** HTTP status rendered as the gradient headline. Omitted when unknown. */
  code?: number | string
  title: string
  description: ReactNode
  hint?: ReactNode
  actions?: ReactNode
  className?: string
}

/**
 * Branded error surface: centered glass card with a gradient status code,
 * the message and the recovery actions. Purely presentational — callers keep
 * owning navigation, retries and every other behavior.
 */
export function ErrorShell(props: ErrorShellProps) {
  return (
    <div className={cn('h-svh w-full px-6', props.className)}>
      <div className='m-auto flex h-full w-full flex-col items-center justify-center'>
        <div className='xx-card w-full max-w-lg rounded-2xl px-6 py-10 text-center md:px-10 md:py-12'>
          {props.code !== undefined && (
            <h1 className='xx-status-code text-[4.5rem] leading-none font-bold md:text-[6.5rem]'>
              {props.code}
            </h1>
          )}
          <p className='mt-4 text-lg font-semibold'>{props.title}</p>
          <div className='text-muted-foreground mt-2 text-sm leading-relaxed'>
            {props.description}
          </div>
          {props.hint && (
            <div className='text-muted-foreground mt-3 text-sm'>
              {props.hint}
            </div>
          )}
          {props.actions && (
            <div className='mt-8 flex flex-wrap justify-center gap-3'>
              {props.actions}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
