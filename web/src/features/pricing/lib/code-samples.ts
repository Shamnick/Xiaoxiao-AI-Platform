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
import type { BundledLanguage } from 'shiki/bundle/web'

// ---------------------------------------------------------------------------
// Code-sample registry
// ---------------------------------------------------------------------------
//
// Each sample is keyed by language and endpoint type. The endpoint type comes
// from the model's `supported_endpoint_types`; we render samples only for the
// types the model actually supports and that have a sample here. This keeps
// copy-pasted code accurate and provider-shaped (OpenAI vs Anthropic, etc.).

export type Lang = 'curl' | 'python' | 'typescript' | 'javascript'

export const LANG_LABELS: Record<Lang, string> = {
  curl: 'cURL',
  python: 'Python',
  typescript: 'TypeScript',
  javascript: 'JavaScript',
}

export const LANG_HIGHLIGHT: Record<Lang, BundledLanguage> = {
  curl: 'bash',
  python: 'python',
  typescript: 'typescript',
  javascript: 'javascript',
}

type SampleContext = {
  baseUrl: string
  apiKeyEnv: string
  modelName: string
  endpointType: string
  endpointPath: string
}

function buildChatSample(lang: Lang, ctx: SampleContext): string {
  const url = `${ctx.baseUrl}${ctx.endpointPath}`
  const isResponses = ctx.endpointType === 'openai-response'
  const isReasoning = /^o[1-4]|reasoning|thinking|deepseek-r/i.test(
    ctx.modelName
  )
  const userMessage = 'Explain quantum entanglement in one paragraph.'

  const bodyJson = isResponses
    ? JSON.stringify({ model: ctx.modelName, input: userMessage }, null, 2)
    : JSON.stringify(
        {
          model: ctx.modelName,
          messages: [{ role: 'user', content: userMessage }],
          ...(isReasoning ? {} : { temperature: 0.7 }),
        },
        null,
        2
      )

  const fnCall = isResponses ? 'responses.create' : 'chat.completions.create'

  if (lang === 'curl') {
    return [
      `curl ${url} \\`,
      `  -H "Authorization: Bearer $${ctx.apiKeyEnv}" \\`,
      `  -H "Content-Type: application/json" \\`,
      `  -d '${bodyJson.replaceAll('\n', '\n     ')}'`,
    ].join('\n')
  }

  if (lang === 'python') {
    return [
      'from openai import OpenAI',
      '',
      'client = OpenAI(',
      `    base_url="${ctx.baseUrl}/v1",`,
      `    api_key="<YOUR_API_KEY>",`,
      ')',
      '',
      isResponses
        ? `response = client.${fnCall}(\n    model="${ctx.modelName}",\n    input="${userMessage}",\n)\n\nprint(response.output_text)`
        : `completion = client.${fnCall}(\n    model="${ctx.modelName}",\n    messages=[\n        {"role": "user", "content": "${userMessage}"}\n    ],\n)\n\nprint(completion.choices[0].message.content)`,
    ].join('\n')
  }

  if (lang === 'typescript') {
    return [
      `import OpenAI from 'openai'`,
      '',
      `const client = new OpenAI({`,
      `  baseURL: '${ctx.baseUrl}/v1',`,
      `  apiKey: process.env.${ctx.apiKeyEnv},`,
      `})`,
      '',
      isResponses
        ? `const response = await client.${fnCall}({\n  model: '${ctx.modelName}',\n  input: '${userMessage}',\n})\n\nconsole.log(response.output_text)`
        : `const completion = await client.${fnCall}({\n  model: '${ctx.modelName}',\n  messages: [{ role: 'user', content: '${userMessage}' }],\n})\n\nconsole.log(completion.choices[0].message.content)`,
    ].join('\n')
  }

  return [
    `const response = await fetch('${url}', {`,
    `  method: 'POST',`,
    `  headers: {`,
    `    Authorization: \`Bearer \${process.env.${ctx.apiKeyEnv}}\`,`,
    `    'Content-Type': 'application/json',`,
    `  },`,
    `  body: JSON.stringify(${bodyJson}),`,
    `})`,
    '',
    `const data = await response.json()`,
    `console.log(data)`,
  ].join('\n')
}

function buildAnthropicSample(lang: Lang, ctx: SampleContext): string {
  const url = `${ctx.baseUrl}${ctx.endpointPath}`
  const userMessage = 'Explain quantum entanglement in one paragraph.'

  if (lang === 'curl') {
    const body = JSON.stringify(
      {
        model: ctx.modelName,
        max_tokens: 1024,
        messages: [{ role: 'user', content: userMessage }],
      },
      null,
      2
    )
    return [
      `curl ${url} \\`,
      `  -H "x-api-key: $${ctx.apiKeyEnv}" \\`,
      `  -H "anthropic-version: 2023-06-01" \\`,
      `  -H "Content-Type: application/json" \\`,
      `  -d '${body.replaceAll('\n', '\n     ')}'`,
    ].join('\n')
  }
  if (lang === 'python') {
    return [
      'import anthropic',
      '',
      'client = anthropic.Anthropic(',
      `    base_url="${ctx.baseUrl}",`,
      `    api_key="<YOUR_API_KEY>",`,
      ')',
      '',
      `message = client.messages.create(`,
      `    model="${ctx.modelName}",`,
      `    max_tokens=1024,`,
      `    messages=[{"role": "user", "content": "${userMessage}"}],`,
      ')',
      '',
      'print(message.content[0].text)',
    ].join('\n')
  }
  if (lang === 'typescript') {
    return [
      `import Anthropic from '@anthropic-ai/sdk'`,
      '',
      `const client = new Anthropic({`,
      `  baseURL: '${ctx.baseUrl}',`,
      `  apiKey: process.env.${ctx.apiKeyEnv},`,
      `})`,
      '',
      `const message = await client.messages.create({`,
      `  model: '${ctx.modelName}',`,
      `  max_tokens: 1024,`,
      `  messages: [{ role: 'user', content: '${userMessage}' }],`,
      `})`,
      '',
      `console.log(message.content[0].text)`,
    ].join('\n')
  }
  return [
    `const response = await fetch('${url}', {`,
    `  method: 'POST',`,
    `  headers: {`,
    `    'x-api-key': process.env.${ctx.apiKeyEnv},`,
    `    'anthropic-version': '2023-06-01',`,
    `    'Content-Type': 'application/json',`,
    `  },`,
    `  body: JSON.stringify({`,
    `    model: '${ctx.modelName}',`,
    `    max_tokens: 1024,`,
    `    messages: [{ role: 'user', content: '${userMessage}' }],`,
    `  }),`,
    `})`,
    '',
    `const data = await response.json()`,
    `console.log(data.content[0].text)`,
  ].join('\n')
}

function buildGeminiSample(lang: Lang, ctx: SampleContext): string {
  const userMessage = 'Explain quantum entanglement in one paragraph.'

  if (lang === 'python') {
    return [
      'from google import genai',
      '',
      'client = genai.Client(',
      `    api_key="<YOUR_API_KEY>",`,
      `    http_options={"base_url": "${ctx.baseUrl}"},`,
      ')',
      '',
      'response = client.models.generate_content(',
      `    model="${ctx.modelName}",`,
      `    contents="${userMessage}",`,
      ')',
      '',
      'print(response.text)',
    ].join('\n')
  }
  if (lang === 'typescript') {
    return [
      `import { GoogleGenAI } from '@google/genai'`,
      '',
      'const client = new GoogleGenAI({',
      `  apiKey: process.env.${ctx.apiKeyEnv},`,
      `  httpOptions: { baseUrl: '${ctx.baseUrl}' },`,
      '})',
      '',
      'const response = await client.models.generateContent({',
      `  model: '${ctx.modelName}',`,
      `  contents: '${userMessage}',`,
      '})',
      '',
      'console.log(response.text)',
    ].join('\n')
  }
  return buildJsonSample(
    lang,
    ctx,
    { contents: [{ parts: [{ text: userMessage }] }] },
    'data.candidates[0].content.parts[0].text'
  )
}

function buildEmbeddingSample(lang: Lang, ctx: SampleContext): string {
  const url = `${ctx.baseUrl}${ctx.endpointPath}`
  const text = 'The food was delicious and the waiter…'

  if (lang === 'curl') {
    const body = JSON.stringify({ model: ctx.modelName, input: text }, null, 2)
    return [
      `curl ${url} \\`,
      `  -H "Authorization: Bearer $${ctx.apiKeyEnv}" \\`,
      `  -H "Content-Type: application/json" \\`,
      `  -d '${body.replaceAll('\n', '\n     ')}'`,
    ].join('\n')
  }
  if (lang === 'python') {
    return [
      'from openai import OpenAI',
      '',
      `client = OpenAI(base_url="${ctx.baseUrl}/v1", api_key="<YOUR_API_KEY>")`,
      '',
      'response = client.embeddings.create(',
      `    model="${ctx.modelName}",`,
      `    input="${text}",`,
      ')',
      '',
      'print(response.data[0].embedding[:8])',
    ].join('\n')
  }
  if (lang === 'typescript') {
    return [
      `import OpenAI from 'openai'`,
      '',
      `const client = new OpenAI({`,
      `  baseURL: '${ctx.baseUrl}/v1',`,
      `  apiKey: process.env.${ctx.apiKeyEnv},`,
      `})`,
      '',
      `const response = await client.embeddings.create({`,
      `  model: '${ctx.modelName}',`,
      `  input: '${text}',`,
      `})`,
      '',
      `console.log(response.data[0].embedding.slice(0, 8))`,
    ].join('\n')
  }
  return [
    `const response = await fetch('${url}', {`,
    `  method: 'POST',`,
    `  headers: {`,
    `    Authorization: \`Bearer \${process.env.${ctx.apiKeyEnv}}\`,`,
    `    'Content-Type': 'application/json',`,
    `  },`,
    `  body: JSON.stringify({`,
    `    model: '${ctx.modelName}',`,
    `    input: '${text}',`,
    `  }),`,
    `})`,
    '',
    `const data = await response.json()`,
    `console.log(data.data[0].embedding.slice(0, 8))`,
  ].join('\n')
}

function buildImageSample(lang: Lang, ctx: SampleContext): string {
  const url = `${ctx.baseUrl}${ctx.endpointPath}`
  const prompt = 'A serene koi pond at sunset, ukiyo-e style.'

  if (lang === 'curl') {
    const body = JSON.stringify(
      { model: ctx.modelName, prompt, size: '1024x1024', n: 1 },
      null,
      2
    )
    return [
      `curl ${url} \\`,
      `  -H "Authorization: Bearer $${ctx.apiKeyEnv}" \\`,
      `  -H "Content-Type: application/json" \\`,
      `  -d '${body.replaceAll('\n', '\n     ')}'`,
    ].join('\n')
  }
  if (lang === 'python') {
    return [
      'from openai import OpenAI',
      '',
      `client = OpenAI(base_url="${ctx.baseUrl}/v1", api_key="<YOUR_API_KEY>")`,
      '',
      'response = client.images.generate(',
      `    model="${ctx.modelName}",`,
      `    prompt="${prompt}",`,
      `    size="1024x1024",`,
      `    n=1,`,
      ')',
      '',
      'print(response.data[0].url)',
    ].join('\n')
  }
  if (lang === 'typescript') {
    return [
      `import OpenAI from 'openai'`,
      '',
      `const client = new OpenAI({`,
      `  baseURL: '${ctx.baseUrl}/v1',`,
      `  apiKey: process.env.${ctx.apiKeyEnv},`,
      `})`,
      '',
      `const response = await client.images.generate({`,
      `  model: '${ctx.modelName}',`,
      `  prompt: '${prompt}',`,
      `  size: '1024x1024',`,
      `  n: 1,`,
      `})`,
      '',
      `console.log(response.data[0].url)`,
    ].join('\n')
  }
  return [
    `const response = await fetch('${url}', {`,
    `  method: 'POST',`,
    `  headers: {`,
    `    Authorization: \`Bearer \${process.env.${ctx.apiKeyEnv}}\`,`,
    `    'Content-Type': 'application/json',`,
    `  },`,
    `  body: JSON.stringify({`,
    `    model: '${ctx.modelName}',`,
    `    prompt: '${prompt}',`,
    `    size: '1024x1024',`,
    `    n: 1,`,
    `  }),`,
    `})`,
    '',
    `const data = await response.json()`,
    `console.log(data.data[0].url)`,
  ].join('\n')
}

/** A plain HTTP request, for endpoints that the common SDKs do not cover. */
function buildJsonSample(
  lang: Lang,
  ctx: SampleContext,
  body: Record<string, unknown>,
  result: string
): string {
  const url = `${ctx.baseUrl}${ctx.endpointPath}`
  const json = JSON.stringify(body, null, 2)
  if (lang === 'curl') {
    return [
      `curl ${url} \\`,
      `  -H "Authorization: Bearer $${ctx.apiKeyEnv}" \\`,
      `  -H "Content-Type: application/json" \\`,
      `  -d '${json.replaceAll('\n', '\n     ')}'`,
    ].join('\n')
  }
  if (lang === 'python') {
    return [
      'import requests',
      '',
      'response = requests.post(',
      `    "${url}",`,
      '    headers={"Authorization": "Bearer <YOUR_API_KEY>"},',
      `    json=${json.replaceAll('\n', '\n    ')},`,
      ')',
      'data = response.json()',
      '',
      `print(${result.replaceAll(/\.(\w+)/g, '["$1"]')})`,
    ].join('\n')
  }
  return [
    `const response = await fetch('${url}', {`,
    `  method: 'POST',`,
    `  headers: {`,
    `    Authorization: \`Bearer \${process.env.${ctx.apiKeyEnv}}\`,`,
    `    'Content-Type': 'application/json',`,
    `  },`,
    `  body: JSON.stringify(${json.replaceAll('\n', '\n  ')}),`,
    `})`,
    `const data = await response.json()`,
    '',
    `console.log(${result})`,
  ].join('\n')
}

function buildRerankSample(lang: Lang, ctx: SampleContext): string {
  return buildJsonSample(
    lang,
    ctx,
    {
      model: ctx.modelName,
      query: 'What is the capital of France?',
      documents: ['Paris is the capital of France.', 'Berlin is in Germany.'],
    },
    'data.results'
  )
}

/** Videos take minutes: submit the task, ask until it ends, then download. */
function buildVideoSample(lang: Lang, ctx: SampleContext): string {
  const body = {
    model: ctx.modelName,
    prompt: 'A paper boat drifts down a rainy street, slow tracking shot.',
  }
  const submit = buildJsonSample(lang, ctx, body, 'data.id')
  const url = `${ctx.baseUrl}${ctx.endpointPath}`
  if (lang === 'curl') {
    const auth = `-H "Authorization: Bearer $${ctx.apiKeyEnv}"`
    return [
      submit,
      '',
      '# "status" becomes "completed" or "failed". Use the "id" from above.',
      `curl ${url}/<VIDEO_ID> ${auth}`,
      '',
      `curl -L ${url}/<VIDEO_ID>/content ${auth} -o video.mp4`,
    ].join('\n')
  }
  if (lang === 'python') {
    return [
      'import time',
      submit,
      '',
      `url = f"${url}/{data['id']}"`,
      'headers = {"Authorization": "Bearer <YOUR_API_KEY>"}',
      'while data["status"] not in ("completed", "failed"):',
      '    time.sleep(10)',
      '    data = requests.get(url, headers=headers).json()',
      '',
      'if data["status"] == "completed":',
      '    video = requests.get(f"{url}/content", headers=headers)',
      '    open("video.mp4", "wb").write(video.content)',
    ].join('\n')
  }
  return [
    `import { writeFile } from 'node:fs/promises'`,
    '',
    submit,
    '',
    `const url = \`${url}/\${data.id}\``,
    `const headers = { Authorization: \`Bearer \${process.env.${ctx.apiKeyEnv}}\` }`,
    'let video = data',
    `while (!['completed', 'failed'].includes(video.status)) {`,
    '  await new Promise((resolve) => setTimeout(resolve, 10_000))',
    '  video = await (await fetch(url, { headers })).json()',
    '}',
    '',
    `if (video.status === 'completed') {`,
    '  const file = await fetch(`${url}/content`, { headers })',
    `  await writeFile('video.mp4', Buffer.from(await file.arrayBuffer()))`,
    '}',
  ].join('\n')
}

/** Each vendor names its voices differently. */
function exampleVoice(modelName: string): string {
  if (/^eleven/i.test(modelName)) return 'EXAVITQu4vr4xnSDxMaL'
  if (/^speech-/i.test(modelName)) return 'female-shaonv'
  return 'alloy'
}

function buildSpeechSample(lang: Lang, ctx: SampleContext): string {
  const input = 'Hello! Nice to meet you.'
  const voice = exampleVoice(ctx.modelName)
  if (lang === 'curl') {
    const body = JSON.stringify({ model: ctx.modelName, input, voice }, null, 2)
    return [
      `curl ${ctx.baseUrl}${ctx.endpointPath} \\`,
      `  -H "Authorization: Bearer $${ctx.apiKeyEnv}" \\`,
      `  -H "Content-Type: application/json" \\`,
      `  -d '${body.replaceAll('\n', '\n     ')}' \\`,
      '  -o speech.mp3',
    ].join('\n')
  }
  if (lang === 'python') {
    return [
      'from openai import OpenAI',
      '',
      `client = OpenAI(base_url="${ctx.baseUrl}/v1", api_key="<YOUR_API_KEY>")`,
      '',
      'response = client.audio.speech.create(',
      `    model="${ctx.modelName}",`,
      `    voice="${voice}",`,
      `    input="${input}",`,
      ')',
      'response.write_to_file("speech.mp3")',
    ].join('\n')
  }
  return [
    `import { writeFile } from 'node:fs/promises'`,
    `import OpenAI from 'openai'`,
    '',
    `const client = new OpenAI({`,
    `  baseURL: '${ctx.baseUrl}/v1',`,
    `  apiKey: process.env.${ctx.apiKeyEnv},`,
    `})`,
    '',
    `const speech = await client.audio.speech.create({`,
    `  model: '${ctx.modelName}',`,
    `  voice: '${voice}',`,
    `  input: '${input}',`,
    `})`,
    `await writeFile('speech.mp3', Buffer.from(await speech.arrayBuffer()))`,
  ].join('\n')
}

function buildTranscriptionSample(lang: Lang, ctx: SampleContext): string {
  if (lang === 'curl') {
    return [
      `curl ${ctx.baseUrl}${ctx.endpointPath} \\`,
      `  -H "Authorization: Bearer $${ctx.apiKeyEnv}" \\`,
      `  -F model="${ctx.modelName}" \\`,
      '  -F file=@speech.mp3',
    ].join('\n')
  }
  if (lang === 'python') {
    return [
      'from openai import OpenAI',
      '',
      `client = OpenAI(base_url="${ctx.baseUrl}/v1", api_key="<YOUR_API_KEY>")`,
      '',
      'transcript = client.audio.transcriptions.create(',
      `    model="${ctx.modelName}",`,
      `    file=open("speech.mp3", "rb"),`,
      ')',
      '',
      'print(transcript.text)',
    ].join('\n')
  }
  return [
    `import { createReadStream } from 'node:fs'`,
    `import OpenAI from 'openai'`,
    '',
    `const client = new OpenAI({`,
    `  baseURL: '${ctx.baseUrl}/v1',`,
    `  apiKey: process.env.${ctx.apiKeyEnv},`,
    `})`,
    '',
    `const transcript = await client.audio.transcriptions.create({`,
    `  model: '${ctx.modelName}',`,
    `  file: createReadStream('speech.mp3'),`,
    `})`,
    '',
    `console.log(transcript.text)`,
  ].join('\n')
}

const SAMPLE_BUILDERS: Record<
  string,
  (lang: Lang, ctx: SampleContext) => string
> = {
  openai: buildChatSample,
  'openai-response': buildChatSample,
  anthropic: buildAnthropicSample,
  gemini: buildGeminiSample,
  embeddings: buildEmbeddingSample,
  'jina-rerank': buildRerankSample,
  'image-generation': buildImageSample,
  'openai-video': buildVideoSample,
  'audio-speech': buildSpeechSample,
  'audio-transcription': buildTranscriptionSample,
}

/** Endpoints without a sample are left out rather than shown a wrong one. */
export function hasSample(endpointType: string): boolean {
  return endpointType in SAMPLE_BUILDERS
}

export function buildSample(lang: Lang, ctx: SampleContext): string {
  return SAMPLE_BUILDERS[ctx.endpointType](lang, ctx)
}
