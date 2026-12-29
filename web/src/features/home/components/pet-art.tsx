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
import type { PetKind } from '../hooks/use-pet-motion'

export function PetArt(props: {
  kind: PetKind
  happy: boolean
  sleeping: boolean
}) {
  let crabEyes = (
    <g className='xx-pet-pupils' fill='#1b2431'>
      <rect x='45' y='56' width='11' height='20' />
      <rect x='84' y='56' width='11' height='20' />
    </g>
  )
  if (props.sleeping) {
    crabEyes = (
      <g fill='#1b2431' opacity='.85'>
        <rect x='40' y='62' width='20' height='7' />
        <rect x='80' y='62' width='20' height='7' />
      </g>
    )
  }
  if (props.happy) {
    crabEyes = (
      <g fill='#1b2431'>
        <path d='M38 68h9v-8h8v-8h9v8h-8v8h-9v8h-9z' />
        <path d='M77 68h9v-8h8v-8h9v8h-8v8h-9v8h-9z' />
      </g>
    )
  }
  let robotEyes = (
    <g className='xx-pet-pupils'>
      <circle cx='56' cy='47' r='7.5' fill='#22d3ee' />
      <circle cx='84' cy='47' r='7.5' fill='#ff4df6' />
      <circle cx='58.5' cy='44.5' r='2.4' fill='#e0faff' />
      <circle cx='86.5' cy='44.5' r='2.4' fill='#ffe0fc' />
    </g>
  )
  if (props.sleeping) {
    robotEyes = (
      <g stroke='#22d3ee' strokeWidth='4' strokeLinecap='round' opacity='.8'>
        <line x1='48' y1='47' x2='63' y2='47' />
        <line x1='77' y1='47' x2='92' y2='47' />
      </g>
    )
  }
  if (props.happy) {
    robotEyes = (
      <g fill='none' strokeWidth='4' strokeLinecap='round'>
        <path d='M48 50q8-9 16 0' stroke='#22d3ee' />
        <path d='M76 50q8-9 16 0' stroke='#ff4df6' />
      </g>
    )
  }
  if (props.kind === 'crab') {
    return (
      <svg
        className='xx-pet-art'
        viewBox='0 0 140 170'
        shapeRendering='crispEdges'
        aria-hidden='true'
      >
        <g className='xx-pet-rock'>
          <g fill='#ed8b5f'>
            <rect
              className='xx-pet-leg'
              x='34'
              y='108'
              width='10'
              height='14'
            />
            <rect
              className='xx-pet-leg'
              x='54'
              y='108'
              width='10'
              height='14'
            />
            <rect
              className='xx-pet-leg'
              x='76'
              y='108'
              width='10'
              height='14'
            />
            <rect
              className='xx-pet-leg'
              x='96'
              y='108'
              width='10'
              height='14'
            />
          </g>
          <g className='xx-pet-arm-left' fill='#ed8b5f'>
            <rect x='0' y='62' width='22' height='12' />
            <rect x='0' y='50' width='10' height='12' />
          </g>
          <g className='xx-pet-arm-right' fill='#ed8b5f'>
            <rect x='118' y='62' width='22' height='12' />
            <rect x='130' y='50' width='10' height='12' />
          </g>
          <rect x='38' y='28' width='12' height='10' fill='#ed8b5f' />
          <rect x='90' y='28' width='12' height='10' fill='#ed8b5f' />
          <rect x='30' y='38' width='80' height='10' fill='#ed8b5f' />
          <rect x='20' y='48' width='100' height='50' fill='#ed8b5f' />
          <rect x='30' y='98' width='80' height='12' fill='#d0704a' />
          <g className='xx-pet-eyes'>{crabEyes}</g>
        </g>
      </svg>
    )
  }

  return (
    <svg className='xx-pet-art' viewBox='0 0 140 170' aria-hidden='true'>
      <defs>
        <linearGradient id='xx-pet-robot-body' x1='0' y1='0' x2='0' y2='1'>
          <stop offset='0' stopColor='#9db1c9' />
          <stop offset='1' stopColor='#46566e' />
        </linearGradient>
      </defs>
      <g className='xx-pet-rock'>
        <line
          x1='70'
          y1='21'
          x2='70'
          y2='13'
          stroke='#8ea3bd'
          strokeWidth='3'
          strokeLinecap='round'
        />
        <circle cx='70' cy='9' r='4.4' fill='#ff4df6' />
        <rect
          className='xx-pet-leg'
          x='52'
          y='118'
          width='11'
          height='26'
          rx='5.5'
          fill='url(#xx-pet-robot-body)'
        />
        <rect
          className='xx-pet-leg'
          x='77'
          y='118'
          width='11'
          height='26'
          rx='5.5'
          fill='url(#xx-pet-robot-body)'
        />
        <g className='xx-pet-arm-left'>
          <rect
            x='26'
            y='86'
            width='11'
            height='26'
            rx='5.5'
            fill='url(#xx-pet-robot-body)'
          />
        </g>
        <g className='xx-pet-arm-right'>
          <rect
            x='103'
            y='86'
            width='11'
            height='26'
            rx='5.5'
            fill='url(#xx-pet-robot-body)'
          />
        </g>
        <rect
          x='42'
          y='79'
          width='56'
          height='44'
          rx='20'
          fill='url(#xx-pet-robot-body)'
        />
        <circle
          cx='70'
          cy='100'
          r='11'
          fill='none'
          stroke='rgba(34,211,238,.5)'
          strokeWidth='2'
        />
        <circle
          className='xx-pet-core'
          cx='70'
          cy='100'
          r='6.5'
          fill='#22d3ee'
        />
        <rect
          x='29'
          y='19'
          width='82'
          height='60'
          rx='28'
          fill='url(#xx-pet-robot-body)'
        />
        <rect x='22' y='38' width='8' height='20' rx='4' fill='#2f3d52' />
        <rect x='110' y='38' width='8' height='20' rx='4' fill='#2f3d52' />
        <rect x='40' y='29' width='60' height='40' rx='17' fill='#020617' />
        <rect
          x='40'
          y='29'
          width='60'
          height='40'
          rx='17'
          fill='none'
          stroke='rgba(34,211,238,.4)'
          strokeWidth='1.5'
        />
        <g className='xx-pet-eyes'>{robotEyes}</g>
        <rect
          x='64'
          y='58'
          width='12'
          height='3.5'
          rx='1.75'
          fill='#22d3ee'
          opacity='.85'
        />
      </g>
    </svg>
  )
}
