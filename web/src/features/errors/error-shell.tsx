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

import { AccessPage } from '@/features/auth/components/access-page'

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
    <AccessPage variant='errors' className={props.className}>
      <div>
        {props.code !== undefined && (
          <p className='text-primary font-mono text-5xl leading-none font-bold tracking-tight sm:text-7xl'>
            {props.code}
          </p>
        )}
        <h1 className='mt-4 text-2xl font-semibold tracking-tight'>
          {props.title}
        </h1>
        <div className='text-muted-foreground mt-2 text-sm leading-relaxed'>
          {props.description}
        </div>
        {props.hint && (
          <div className='text-muted-foreground mt-3 text-sm'>{props.hint}</div>
        )}
        {props.actions && (
          <div className='mt-6 flex flex-col gap-2 border-t pt-5 sm:flex-row sm:flex-wrap [&>*]:min-h-11'>
            {props.actions}
          </div>
        )}
      </div>
    </AccessPage>
  )
}
