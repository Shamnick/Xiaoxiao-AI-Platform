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
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import './hero-terminal-demo.css'

const messages = [{ role: 'user', content: '...' }]
const bearer = 'Authorization: Bearer sk-••••'
const API_DEMOS = [
  {
    label: 'Chat',
    endpoint: '/v1/chat/completions',
    headers: [bearer],
    body: { model: 'your-model', messages },
    response: {
      choices: [{ message: { content: 'Chat request routed.' } }],
      usage: { total_tokens: 27 },
    },
    tokens: 27,
    latency: 142,
  },
  {
    label: 'Responses',
    endpoint: '/v1/responses',
    headers: [bearer],
    body: { model: 'your-model', input: '...' },
    response: {
      output: [{ type: 'output_text', text: 'Response workflow ready.' }],
      usage: { total_tokens: 31 },
    },
    tokens: 31,
    latency: 168,
  },
  {
    label: 'Claude',
    endpoint: '/v1/messages',
    headers: ['x-api-key: sk-••••', 'anthropic-version: 2023-06-01'],
    body: { model: 'your-model', max_tokens: 1024, messages },
    response: {
      content: [{ type: 'text', text: 'Claude message routed.' }],
      usage: { input_tokens: 11, output_tokens: 18 },
    },
    tokens: 29,
    latency: 156,
  },
  {
    label: 'Gemini',
    endpoint: '/v1beta/models/{model}:generateContent',
    headers: ['x-goog-api-key: sk-••••'],
    body: { contents: [{ role: 'user', parts: [{ text: '...' }] }] },
    response: {
      candidates: [
        { content: { parts: [{ text: 'Gemini request served.' }] } },
      ],
      usageMetadata: { totalTokenCount: 25 },
    },
    tokens: 25,
    latency: 93,
  },
]

function inlineJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(inlineJson).join(', ')}]`
  if (value && typeof value === 'object') {
    return `{ ${Object.entries(value)
      .map(([key, field]) => `${JSON.stringify(key)}: ${inlineJson(field)}`)
      .join(', ')} }`
  }
  return JSON.stringify(value)
}

function formatExample(value: object, expandArrays = false) {
  return [
    '{',
    Object.entries(value)
      .map(([key, field]) => {
        const formatted =
          expandArrays && Array.isArray(field)
            ? `[\n    ${field.map(inlineJson).join(',\n    ')}\n  ]`
            : inlineJson(field)
        return `  "${key}": ${formatted}`
      })
      .join(',\n'),
    '}',
  ].join('\n')
}

function highlight(source: string, response = false) {
  const tokens = source.split(
    /("(?:\\.|[^"\\])*"|\bcurl\b|-X|-H|-d|\bPOST\b|\b\d+\b|')/g
  )
  let offset = 0
  return tokens.map((token, index) => {
    offset += token.length
    if (index % 2 === 0) return token
    let color = 'text-sky-400'
    if (token.startsWith('"')) {
      color = response ? 'text-[var(--signal)]' : 'text-amber-300'
      if (tokens[index + 1]?.startsWith(':')) color = 'text-cyan-300'
    } else if (token === 'curl') color = 'text-emerald-400'
    else if (token === "'") color = 'text-amber-300'
    else if (/^\d/.test(token)) color = 'text-violet-300'
    return (
      <span key={offset} className={color}>
        {token}
      </span>
    )
  })
}

export function HeroTerminalDemo({ className }: { className?: string }) {
  const { t } = useTranslation()
  const [activeIndex, setActiveIndex] = useState(0)
  const demo = API_DEMOS[activeIndex]
  const command = [
    `curl -X POST "${demo.endpoint}"`,
    ...demo.headers.map((header) => `  -H "${header}"`),
    `  -d '${formatExample(demo.body, true)}'`,
  ].join(' \\\n')
  const copyLabel = `${t('Copy')} cURL`

  return (
    <section
      aria-label='xx-gateway protocol demo'
      data-protocol={demo.label}
      className={cn(
        'xx-protocol mx-auto w-full min-w-0 max-w-2xl overflow-hidden rounded-2xl font-mono text-slate-100',
        className
      )}
    >
      <header className='flex flex-wrap items-center justify-between gap-2 px-4 pt-3 pb-3'>
        <strong className='text-lg'>
          <span aria-hidden className='text-[var(--signal)]'>
            ›_{' '}
          </span>
          xx-gateway
        </strong>
        <span className='xx-protocol-label'>{t('Protocol demo')}</span>
      </header>
      <div role='group' aria-label='Protocol' className='xx-protocol-selector'>
        {API_DEMOS.map((item, index) => (
          <Button
            variant='outline'
            type='button'
            key={item.label}
            aria-pressed={activeIndex === index}
            onClick={() => setActiveIndex(index)}
            className='min-h-11 min-w-0 rounded-xl px-1 text-xs font-bold'
          >
            {item.label}
          </Button>
        ))}
      </div>
      <div className='xx-protocol-path p-4'>
        <span className='xx-protocol-label'>{t('Request path')}</span>
        <ol
          aria-label={t('Request path')}
          className='mt-2 grid grid-cols-3 gap-5 text-center text-xs font-bold'
        >
          {['curl', 'xx-gateway', demo.label].map((node) => (
            <li key={node}>{node}</li>
          ))}
        </ol>
      </div>
      <div className='flex items-center gap-2.5 border-y border-white/10 px-5 py-3 text-xs'>
        <b className='xx-protocol-method'>POST</b>
        <code className='min-w-0 wrap-anywhere'>{demo.endpoint}</code>
      </div>
      <section aria-label='Request' className='px-5 py-3'>
        <div className='flex items-center justify-between gap-2'>
          <h3 className='xx-protocol-label'>{t('Request')}</h3>
          <CopyButton
            notify
            value={command}
            size='sm'
            aria-label={copyLabel}
            className='min-h-11 text-xs hover:bg-slate-800 hover:text-white'
          >
            {copyLabel}
          </CopyButton>
        </div>
        <pre>
          <code>{highlight(command)}</code>
        </pre>
      </section>
      <section
        aria-label='Response'
        className='border-t border-white/10 bg-white/[.025] px-5 py-4'
      >
        <h3 className='mb-2 flex items-center justify-between'>
          <span className='xx-protocol-label'>{t('Response')}</span>
          <span className='text-xs text-[var(--signal)]'>200 OK</span>
        </h3>
        <pre>
          <code>{highlight(formatExample(demo.response), true)}</code>
        </pre>
      </section>
      <footer className='flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/10 bg-white/[.035] px-5 py-2.5 text-[10px] text-slate-400 uppercase'>
        <span>{demo.latency} ms</span>
        <span>{demo.tokens} tokens</span>
        <span>
          cost{' '}
          <b className='text-[var(--signal)]'>
            ${(demo.tokens * 0.00003).toFixed(5)}
          </b>
        </span>
        <span className='ms-auto'>{t('Sample metrics')}</span>
      </footer>
    </section>
  )
}
