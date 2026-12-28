// 网关全链路冒烟测试：初始化 → 登录 → 建渠道 → 建 Key → 调用 → 扣额度 → 查日志
import { execSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))

const BASE = process.env.BASE || 'http://127.0.0.1:13000'
const DB = process.env.DB || path.join(HERE, '.data', 'smoke.db')
const MOCK = process.env.MOCK || 'http://127.0.0.1:18080'
const USER = process.env.SMOKE_USER || 'root'
const PASS = process.env.SMOKE_PASS || 'Xx2026!pass'
const MODEL = 'gpt-4o-mini'

let step = 0
const ok = (msg) => console.log(`  ✓ [${String(++step).padStart(2, '0')}] ${msg}`)
const fail = (msg, extra) => {
  console.error(`  ✗ [${String(++step).padStart(2, '0')}] ${msg}`)
  if (extra !== undefined) console.error('      ', typeof extra === 'string' ? extra : JSON.stringify(extra))
  process.exit(1)
}

async function api(path, { method = 'GET', body, token } = {}) {
  const headers = {}
  if (body !== undefined) headers['content-type'] = 'application/json'
  if (token) headers.authorization = `Bearer ${token}`
  const res = await fetch(BASE + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  let json = null
  try {
    json = JSON.parse(text)
  } catch {}
  return { status: res.status, json, text }
}

const assertOk = (r, what) => {
  if (r.status !== 200) fail(`${what} HTTP ${r.status}`, r.text.slice(0, 400))
  if (!r.json || r.json.success !== true) fail(`${what} 返回失败`, r.json ?? r.text.slice(0, 400))
  return r.json
}

async function waitForStatus() {
  for (let i = 0; i < 90; i++) {
    try {
      const r = await api('/api/status')
      if (r.status === 200 && r.json?.success) return r.json
    } catch {}
    await new Promise((r) => setTimeout(r, 1000))
  }
  fail('网关未在 90s 内就绪')
}

// 结算与写日志在响应返回后异步完成，轮询到结果出现为止；超时返回最后一次的值，由调用方报错
async function poll(read, done) {
  let value = await read()
  for (let i = 0; i < 50 && !done(value); i++) {
    await new Promise((r) => setTimeout(r, 100))
    value = await read()
  }
  return value
}

const pickItems = (data) => {
  if (Array.isArray(data)) return data
  if (Array.isArray(data?.items)) return data.items
  if (Array.isArray(data?.data)) return data.data
  return []
}

async function main() {
  console.log(`\n== 冒烟测试 ${BASE} (mock: ${MOCK}) ==`)

  const status = await waitForStatus()
  ok(`网关就绪 version=${status.data?.version || '(空)'} setup=${status.data?.setup}`)

  // 1) 初始化
  const setup = await api('/api/setup')
  if (!setup.json?.data?.status) {
    const r = await api('/api/setup', {
      method: 'POST',
      body: {
        username: USER,
        password: PASS,
        confirmPassword: PASS,
        SelfUseModeEnabled: false,
        DemoSiteEnabled: false,
      },
    })
    assertOk(r, '初始化')
    ok('系统初始化完成（root 已创建）')
  } else {
    ok('系统已初始化，跳过')
  }

  // 2) 登录
  const login = assertOk(
    await api('/api/user/login', { method: 'POST', body: { username: USER, password: PASS } }),
    '登录'
  )
  const accessToken = login.data?.access_token
  if (!accessToken) fail('登录未返回 access_token', login)
  ok('登录成功，拿到 access_token')

  // 3) 用户信息 + 初始额度
  const self0 = assertOk(await api('/api/user/self', { token: accessToken }), '查询用户信息')
  const quotaBefore = self0.data?.quota
  if (typeof quotaBefore !== 'number') fail('用户额度字段异常', self0.data)
  ok(`用户 ${self0.data.username} role=${self0.data.role} 初始额度=${quotaBefore}`)

  // 4) 建渠道（指向 mock 上游）
  const channelBody = {
    mode: 'single',
    channel: {
      type: 1,
      name: 'smoke-mock',
      key: 'mock-key',
      base_url: MOCK,
      models: MODEL,
      group: 'default',
      status: 1,
      priority: 0,
      weight: 0,
    },
  }
  const ch = await api('/api/channel', { method: 'POST', body: channelBody, token: accessToken })
  if (ch.json?.success !== true) {
    const retry = await api('/api/channel', {
      method: 'POST',
      body: { channel: channelBody.channel },
      token: accessToken,
    })
    assertOk(retry, '创建渠道')
  }
  ok('渠道创建成功（type=1 OpenAI 兼容 → mock 上游）')

  // 5) 建令牌
  assertOk(
    await api('/api/token', {
      method: 'POST',
      body: {
        name: 'smoke',
        remain_quota: 500000,
        unlimited_quota: false,
        expired_time: -1,
        model_limits_enabled: false,
        group: 'default',
      },
      token: accessToken,
    }),
    '创建令牌'
  )
  ok('令牌创建成功')

  // 6) 从数据库取明文 key（列表接口返回脱敏 key）
  const key = execSync(
    `sqlite3 "${DB}" "select key from tokens where name='smoke' and deleted_at is null order by id desc limit 1"`,
    { encoding: 'utf8' }
  ).trim()
  if (!key) fail('数据库中未找到 smoke 令牌')
  const sk = `sk-${key}`
  ok(`取到令牌明文 key（长度 ${key.length}）`)

  // 7) /v1/models
  const models = await api('/v1/models', { token: sk })
  if (models.status !== 200) fail('/v1/models 失败', models.text.slice(0, 300))
  ok(`/v1/models 返回 ${pickItems(models.json?.data ?? models.json).length} 个模型`)

  // 8) 真实中转调用
  const chat = await api('/v1/chat/completions', {
    method: 'POST',
    token: sk,
    body: { model: MODEL, messages: [{ role: 'user', content: 'hi' }] },
  })
  if (chat.status !== 200) fail('中转调用失败', chat.text.slice(0, 500))
  const content = chat.json?.choices?.[0]?.message?.content
  if (content !== 'Hello from mock upstream') fail('中转返回内容不符', chat.json)
  if (chat.json?.usage?.total_tokens !== 30) fail('usage 未透传', chat.json?.usage)
  ok(`中转调用成功：${content}（usage=${chat.json.usage.total_tokens} tokens）`)

  // 9) 额度扣减
  const quotaAfter = await poll(
    async () => assertOk(await api('/api/user/self', { token: accessToken }), '复查用户信息').data?.quota,
    (quota) => quota < quotaBefore
  )
  if (!(quotaAfter < quotaBefore)) {
    fail(`额度未扣减 before=${quotaBefore} after=${quotaAfter}`)
  }
  ok(`额度已扣减 ${quotaBefore - quotaAfter}（${quotaBefore} → ${quotaAfter}）`)

  // 10) 日志
  const isHit = (l) => l.model_name === MODEL || l.model === MODEL
  const items = await poll(
    async () => pickItems(assertOk(await api('/api/log/self?p=0&size=10', { token: accessToken }), '查询日志').data),
    (list) => list.some(isHit)
  )
  const hit = items.find(isHit)
  if (!hit) fail('日志中未找到本次调用记录', items.slice(0, 3))
  ok(`日志已记录：model=${hit.model_name ?? hit.model} quota=${hit.quota} tokens=${hit.prompt_tokens}+${hit.completion_tokens}`)

  console.log('\n== 全部通过：网关闭环可用 ==\n')
}

main().catch((e) => {
  console.error('冒烟测试异常：', e)
  process.exit(1)
})
