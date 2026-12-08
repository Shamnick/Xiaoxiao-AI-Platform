// 最小 OpenAI 兼容 mock 上游，用于小小科技 AI 平台网关全链路冒烟测试
import http from 'node:http'

const PORT = Number(process.env.MOCK_PORT || 18080)

const server = http.createServer((req, res) => {
  let body = ''
  req.on('data', (c) => (body += c))
  req.on('end', () => {
    const send = (code, obj) => {
      const payload = JSON.stringify(obj)
      res.writeHead(code, { 'content-type': 'application/json' })
      res.end(payload)
    }

    if (req.url.startsWith('/v1/models')) {
      return send(200, {
        object: 'list',
        data: [{ id: 'gpt-4o-mini', object: 'model', owned_by: 'mock' }],
      })
    }

    if (req.url.startsWith('/v1/chat/completions')) {
      let payload = {}
      try {
        payload = JSON.parse(body || '{}')
      } catch {}
      return send(200, {
        id: 'chatcmpl-mock-001',
        object: 'chat.completion',
        created: Math.floor(Date.now() / 1000),
        model: payload.model || 'gpt-4o-mini',
        choices: [
          {
            index: 0,
            message: { role: 'assistant', content: 'Hello from mock upstream' },
            finish_reason: 'stop',
          },
        ],
        usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
      })
    }

    return send(404, { error: { message: `mock upstream: no route for ${req.url}` } })
  })
})

server.listen(PORT, '127.0.0.1', () => {
  console.log(`mock upstream listening on 127.0.0.1:${PORT}`)
})
