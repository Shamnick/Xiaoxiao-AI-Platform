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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { ModelDetailsApi } from '../components/model-details-api'
import { buildSample, hasSample } from '../lib/code-samples'
import type { PricingModel } from '../types'

const endpointMap = {
  openai: { path: '/v1/chat/completions', method: 'POST' },
  'openai-response-compact': { path: '/v1/responses/compact', method: 'POST' },
  anthropic: { path: '/v1/messages', method: 'POST' },
  'openai-video': { path: '/v1/videos', method: 'POST' },
  'audio-speech': { path: '/v1/audio/speech', method: 'POST' },
}

function renderApi(name: string, endpoints: string[]) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, enabled: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <ModelDetailsApi
        model={
          {
            model_name: name,
            supported_endpoint_types: endpoints,
          } as PricingModel
        }
        endpointMap={endpointMap}
      />
    </QueryClientProvider>
  )
}

function sample(lang: Parameters<typeof buildSample>[0], type: string) {
  return buildSample(lang, {
    baseUrl: 'https://site.example',
    apiKeyEnv: 'KEY',
    modelName: 'model-a',
    endpointType: type,
    // The Gemini path names the model; the other bodies do.
    endpointPath: type === 'gemini' ? '/gemini/model-a' : `/path/${type}`,
  })
}

afterEach(cleanup)

describe('API tab of a model', () => {
  it('shows a chat model its chat endpoints and parameters, without samples it has none for', () => {
    renderApi('gpt-5', ['openai', 'openai-response-compact', 'anthropic'])

    const endpoints = within(screen.getAllByRole('tablist')[0])
    expect(endpoints.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(
      ['openai', 'anthropic']
    )
    expect(screen.getByText('Supported parameters')).toBeInTheDocument()
  })

  it.each([
    ['kling-3.0-omni', 'openai-video', '/v1/videos'],
    ['eleven_v3', 'audio-speech', '/v1/audio/speech'],
  ])(
    'shows %s its own endpoint and no guessed parameters',
    (name, type, path) => {
      const { container } = renderApi(name, [type])

      expect(container).toHaveTextContent(path)
      expect(container).not.toHaveTextContent('/v1/chat/completions')
      expect(screen.queryByText('Supported parameters')).toBeNull()
    }
  )

  it('never shows rate limits, which the site does not publish', () => {
    renderApi('gpt-5', ['openai'])

    expect(screen.queryByText('Rate limits')).toBeNull()
  })
})

describe('code samples', () => {
  it.each(['curl', 'python', 'typescript', 'javascript'] as const)(
    'sends every %s request to this site',
    (lang) => {
      for (const type of [
        'openai',
        'openai-response',
        'anthropic',
        'gemini',
        'embeddings',
        'jina-rerank',
        'image-generation',
        'openai-video',
        'audio-speech',
        'audio-transcription',
      ]) {
        expect(hasSample(type)).toBe(true)
        expect(sample(lang, type), type).toContain('https://site.example')
        expect(sample(lang, type), type).toContain('model-a')
      }
    }
  )

  it('polls a video task and downloads the result', () => {
    const curl = sample('curl', 'openai-video')

    expect(curl).toContain('/path/openai-video/<VIDEO_ID> ')
    expect(curl).toContain('/path/openai-video/<VIDEO_ID>/content')
  })
})
