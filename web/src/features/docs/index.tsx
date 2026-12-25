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
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { PublicLayout } from '@/components/layout'
import { cn } from '@/lib/utils'

import {
  curlSample,
  ENDPOINTS,
  ERROR_SAMPLE,
  ERRORS,
  JS_SAMPLE,
  PARAMS,
  PYTHON_SAMPLE,
  SECTIONS,
  STREAM_SAMPLE,
} from './content'

function CodeBlock(props: { label: string; code: string }) {
  return (
    <div className='xx-terminal overflow-hidden'>
      <div className='xx-terminal-bar'>
        <i aria-hidden='true' />
        <i aria-hidden='true' />
        <i aria-hidden='true' />
        <span className='ml-2'>{props.label}</span>
        <CopyButton
          value={props.code}
          size='icon'
          variant='ghost'
          className='ml-auto'
        />
      </div>
      <pre className='overflow-x-auto p-4 text-xs leading-relaxed'>
        <code>{props.code}</code>
      </pre>
    </div>
  )
}

function Section(props: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={props.id} className='scroll-mt-24'>
      <h2 className='text-xl font-semibold tracking-tight'>{props.title}</h2>
      <div className='mt-4 space-y-4'>{props.children}</div>
    </section>
  )
}

export function DocsPage() {
  const { t } = useTranslation()
  const origin =
    typeof window === 'undefined' ? 'https://your-gateway' : window.location.origin
  const baseUrl = `${origin}/v1`

  return (
    <PublicLayout showMainContainer={false}>
      <div className='mx-auto w-full max-w-6xl px-4 pt-24 pb-16 md:px-6'>
        <header>
          <span className='xx-badge'>
            <span className='xx-badge-dot' aria-hidden='true' />
            {t('API Reference')}
          </span>
          <h1 className='xx-gradient-text mt-4 text-3xl font-bold tracking-tight md:text-5xl'>
            {t('API Documentation')}
          </h1>
          <p className='text-muted-foreground mt-3 max-w-2xl text-sm md:text-base'>
            {t(
              'One key for chat, embeddings, images, audio and rerank across every upstream channel, through an OpenAI-compatible gateway.'
            )}
          </p>
        </header>

        <div className='mt-8 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10'>
          <nav
            aria-label={t('API Documentation')}
            className='bg-card rounded-xl border border-cyan-500/25 p-2 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:self-start lg:overflow-y-auto'
          >
            <ul className='flex gap-1 overflow-x-auto text-sm lg:flex-col'>
              {SECTIONS.map((section) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    className='text-muted-foreground hover:text-primary block rounded-lg px-3 py-2 whitespace-nowrap hover:bg-cyan-500/10 focus-visible:outline-offset-[-2px] lg:whitespace-normal'
                  >
                    {t(section.titleKey)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className='min-w-0 space-y-12 [overflow-wrap:anywhere]'>
            <Section id='quick-start' title={t('Quick start')}>
              <p className='text-muted-foreground text-sm'>
                {t(
                  'Create an API key in the console, point your client at this gateway, then call it with any OpenAI-compatible SDK.'
                )}
              </p>
              <div className='xx-glass rounded-lg p-4'>
                <div className='text-muted-foreground text-xs uppercase tracking-wider'>
                  {t('Base URL')}
                </div>
                <div className='mt-2 flex items-center gap-2'>
                  <code className='font-mono text-sm'>{baseUrl}</code>
                  <CopyButton value={baseUrl} size='icon' variant='ghost' />
                </div>
              </div>
              <CodeBlock label='curl' code={curlSample(origin)} />
              <CodeBlock label='Python' code={PYTHON_SAMPLE} />
              <CodeBlock label='JavaScript' code={JS_SAMPLE} />
            </Section>

            <Section id='authentication' title={t('Authentication')}>
              <p className='text-muted-foreground text-sm'>
                {t(
                  'Send your key in the Authorization header. The Anthropic and Gemini entries also accept their own key headers.'
                )}
              </p>
              <ul className='space-y-2 text-sm'>
                <li className='xx-glass rounded-lg px-4 py-3'>
                  <span className='font-medium'>
                    {t('OpenAI-compatible entry')}
                  </span>
                  <code className='text-muted-foreground ml-2 font-mono text-xs'>
                    Authorization: Bearer sk-your-key
                  </code>
                </li>
                <li className='xx-glass rounded-lg px-4 py-3'>
                  <span className='font-medium'>
                    {t('Anthropic Messages entry')}
                  </span>
                  <code className='text-muted-foreground ml-2 font-mono text-xs'>
                    x-api-key: sk-your-key
                  </code>
                </li>
                <li className='xx-glass rounded-lg px-4 py-3'>
                  <span className='font-medium'>{t('Gemini native entry')}</span>
                  <code className='text-muted-foreground ml-2 font-mono text-xs'>
                    x-goog-api-key: sk-your-key
                  </code>
                </li>
              </ul>
            </Section>

            <Section id='endpoints' title={t('Endpoints')}>
              <div className='xx-glass overflow-x-auto rounded-lg'>
                <table className='w-full text-sm'>
                  <thead>
                    <tr className='border-border/60 border-b'>
                      <th className='px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wider'>
                        {t('Method')}
                      </th>
                      <th className='px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wider'>
                        {t('Path')}
                      </th>
                      <th className='px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wider'>
                        {t('Description')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {ENDPOINTS.map((endpoint) => (
                      <tr
                        key={`${endpoint.method} ${endpoint.path}`}
                        className='border-border/40 border-b last:border-b-0'
                      >
                        <td className='px-4 py-2.5'>
                          <span
                            className={cn(
                              'xx-chip font-mono',
                              endpoint.method === 'GET' && 'opacity-80'
                            )}
                          >
                            {endpoint.method}
                          </span>
                        </td>
                        <td className='px-4 py-2.5 font-mono text-xs'>
                          {endpoint.path}
                        </td>
                        <td className='text-muted-foreground px-4 py-2.5'>
                          {t(endpoint.descKey)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className='text-muted-foreground text-xs'>
                {t('Availability depends on the upstream channels bound to your group.')}
              </p>
            </Section>

            <Section id='streaming' title={t('Streaming')}>
              <p className='text-muted-foreground text-sm'>
                {t(
                  'Set stream to true to receive Server-Sent Events. The final chunk carries token usage when the upstream reports it.'
                )}
              </p>
              <CodeBlock label='SSE' code={STREAM_SAMPLE} />
            </Section>

            <Section id='parameters' title={t('Request parameters')}>
              <div className='xx-glass overflow-x-auto rounded-lg'>
                <table className='w-full text-sm'>
                  <thead>
                    <tr className='border-border/60 border-b'>
                      <th className='px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wider'>
                        {t('Parameter')}
                      </th>
                      <th className='px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wider'>
                        {t('Description')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {PARAMS.map((param) => (
                      <tr
                        key={param.name}
                        className='border-border/40 border-b last:border-b-0'
                      >
                        <td className='px-4 py-2.5 font-mono text-xs'>
                          {param.name}
                          <span className='text-muted-foreground ml-2 text-[10px] uppercase'>
                            {param.required ? t('Required') : t('Optional')}
                          </span>
                        </td>
                        <td className='text-muted-foreground px-4 py-2.5'>
                          {t(param.descKey)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>

            <Section id='errors' title={t('Error codes')}>
              <p className='text-muted-foreground text-sm'>
                {t('Errors follow the OpenAI error shape.')}
              </p>
              <div className='xx-glass overflow-x-auto rounded-lg'>
                <table className='w-full text-sm'>
                  <tbody>
                    {ERRORS.map((error) => (
                      <tr
                        key={error.code}
                        className='border-border/40 border-b last:border-b-0'
                      >
                        <td className='w-28 px-4 py-2.5 font-mono text-xs'>
                          {error.code}
                        </td>
                        <td className='text-muted-foreground px-4 py-2.5'>
                          {t(error.descKey)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <CodeBlock label='JSON' code={ERROR_SAMPLE} />
            </Section>

            <Section id='billing' title={t('Billing')}>
              <p className='text-muted-foreground text-sm'>
                {t(
                  'Usage is billed per token: input and output prices per model, cache-hit pricing where the upstream reports it, plus your group ratio.'
                )}
              </p>
              <p className='text-muted-foreground text-sm'>
                {t(
                  'The gateway reserves quota before the call and settles against the real usage afterwards; failed calls release the reservation.'
                )}
              </p>
            </Section>

            <Section id='clients' title={t('Client setup')}>
              <p className='text-muted-foreground text-sm'>
                {t('Any OpenAI-compatible client works: set the Base URL and paste your key.')}
              </p>
              <ul className='space-y-2 text-sm'>
                <li className='xx-glass rounded-lg px-4 py-3'>
                  <span className='font-medium'>Claude Code</span>
                  <code className='text-muted-foreground ml-2 font-mono text-xs'>
                    ANTHROPIC_BASE_URL={origin}
                  </code>
                </li>
                <li className='xx-glass rounded-lg px-4 py-3'>
                  <span className='font-medium'>
                    {t('OpenAI-compatible clients')}
                  </span>
                  <code className='text-muted-foreground ml-2 font-mono text-xs'>
                    {baseUrl}
                  </code>
                </li>
              </ul>
            </Section>

            <Section id='limits' title={t('Rate limits')}>
              <p className='text-muted-foreground text-sm'>
                {t(
                  'Each key can carry its own quota, expiry, model allowlist, IP allowlist and RPM/TPM limits. Failed requests are retried on another channel automatically.'
                )}
              </p>
            </Section>
          </div>
        </div>
      </div>
    </PublicLayout>
  )
}
