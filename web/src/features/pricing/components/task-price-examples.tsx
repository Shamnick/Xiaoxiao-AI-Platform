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
import type { CardExamplePrice } from '../lib/dynamic-price'

export function TaskPriceExamples(props: {
  examples: CardExamplePrice[]
  className?: string
}) {
  return (
    <span className={props.className}>
      {props.examples.map((example) => (
        <span
          key={example.label}
          className='flex min-w-0 flex-wrap items-baseline gap-x-1.5'
        >
          <span className='text-muted-foreground text-xs break-words'>
            {example.label}
          </span>
          <span className='font-mono text-sm tabular-nums'>
            ≈ {example.formatted}
          </span>
        </span>
      ))}
    </span>
  )
}
