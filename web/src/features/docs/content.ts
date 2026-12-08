/*
 * API 文档页内容数据（端点、参数、错误码、代码示例）。
 * 文案统一走 i18n：descKey / titleKey 即英文原文 key。
 */

export type DocEndpoint = {
  method: 'GET' | 'POST'
  path: string
  descKey: string
}

export const SECTIONS = [
  { id: 'quick-start', titleKey: 'Quick start' },
  { id: 'authentication', titleKey: 'Authentication' },
  { id: 'endpoints', titleKey: 'Endpoints' },
  { id: 'streaming', titleKey: 'Streaming' },
  { id: 'parameters', titleKey: 'Request parameters' },
  { id: 'errors', titleKey: 'Error codes' },
  { id: 'billing', titleKey: 'Billing' },
  { id: 'clients', titleKey: 'Client setup' },
  { id: 'limits', titleKey: 'Rate limits' },
] as const

export const ENDPOINTS: DocEndpoint[] = [
  { method: 'POST', path: '/v1/chat/completions', descKey: 'Chat completions' },
  { method: 'POST', path: '/v1/completions', descKey: 'Legacy text completions' },
  { method: 'POST', path: '/v1/messages', descKey: 'Anthropic Messages API' },
  { method: 'POST', path: '/v1/responses', descKey: 'OpenAI Responses API' },
  { method: 'POST', path: '/v1/embeddings', descKey: 'Embeddings' },
  { method: 'POST', path: '/v1/images/generations', descKey: 'Image generation' },
  { method: 'POST', path: '/v1/audio/speech', descKey: 'Speech synthesis' },
  {
    method: 'POST',
    path: '/v1/audio/transcriptions',
    descKey: 'Speech recognition',
  },
  { method: 'POST', path: '/v1/rerank', descKey: 'Rerank' },
  { method: 'POST', path: '/v1/moderations', descKey: 'Moderations' },
  { method: 'GET', path: '/v1/models', descKey: 'Model list' },
  { method: 'GET', path: '/v1beta/models', descKey: 'Gemini model list' },
]

export const PARAMS = [
  {
    name: 'model',
    required: true,
    descKey: 'Model name, as listed in the model square',
  },
  { name: 'messages', required: true, descKey: 'Conversation messages' },
  {
    name: 'stream',
    required: false,
    descKey: 'Stream the response as Server-Sent Events',
  },
  { name: 'temperature', required: false, descKey: 'Sampling temperature' },
  { name: 'top_p', required: false, descKey: 'Nucleus sampling' },
  { name: 'max_tokens', required: false, descKey: 'Maximum tokens to generate' },
  {
    name: 'tools',
    required: false,
    descKey: 'Tool definitions for function calling',
  },
  {
    name: 'response_format',
    required: false,
    descKey: 'Force a response format such as JSON',
  },
  { name: 'stop', required: false, descKey: 'Stop sequences' },
] as const

export const ERRORS = [
  { code: '401', descKey: 'Invalid or missing API key' },
  { code: '402', descKey: 'Insufficient quota' },
  {
    code: '403',
    descKey: 'The key is not allowed to use this model or group',
  },
  { code: '404', descKey: 'Model or endpoint not found' },
  { code: '429', descKey: 'Rate limit or upstream capacity reached' },
  { code: '500 / 503', descKey: 'Gateway or upstream failure' },
] as const

export function curlSample(origin: string) {
  return `curl ${origin}/v1/chat/completions \\
  -H "Authorization: Bearer sk-your-key" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "gpt-4o-mini",
    "messages": [{ "role": "user", "content": "Hello" }],
    "stream": false
  }'`
}

export const PYTHON_SAMPLE = `from openai import OpenAI

client = OpenAI(
    base_url="https://your-gateway/v1",
    api_key="sk-your-key",
)

resp = client.chat.completions.create(
    model="gpt-4o-mini",
    messages=[{"role": "user", "content": "Hello"}],
)
print(resp.choices[0].message.content)`

export const JS_SAMPLE = `import OpenAI from 'openai'

const client = new OpenAI({
  baseURL: 'https://your-gateway/v1',
  apiKey: 'sk-your-key',
})

const resp = await client.chat.completions.create({
  model: 'gpt-4o-mini',
  messages: [{ role: 'user', content: 'Hello' }],
})
console.log(resp.choices[0].message.content)`

export const STREAM_SAMPLE = `data: {"id":"chatcmpl-1","object":"chat.completion.chunk","choices":[{"delta":{"content":"Hel"}}]}

data: {"id":"chatcmpl-1","choices":[{"delta":{"content":"lo"}}]}

data: {"id":"chatcmpl-1","choices":[],"usage":{"prompt_tokens":10,"completion_tokens":20,"total_tokens":30}}

data: [DONE]`

export const ERROR_SAMPLE = `{
  "error": {
    "message": "Invalid API key",
    "type": "invalid_request_error",
    "code": "invalid_api_key"
  }
}`
