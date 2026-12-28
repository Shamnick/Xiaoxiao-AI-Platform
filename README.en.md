<div align="center">

# Xiaoxiao AI Platform

**小小科技 AI 平台 · Enterprise-grade OpenAI-compatible AI gateway**

<p align="center">
  <a href="./README.md">简体中文</a> |
  <strong>English</strong>
</p>

<p align="center">
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-AGPLv3-brightgreen" alt="license"></a>
  <img src="https://img.shields.io/badge/version-v1.0.0-blue" alt="version">
</p>

</div>

---

## Derivative notice

> **This project is a modified derivative of [new-api](https://github.com/QuantumNous/new-api) (AGPLv3).** This repository is not the original project and has no official affiliation with or endorsement from it.
>
> **Frontend design and development by New API contributors.** This repository preserves that attribution, together with a visible link to the original project <https://github.com/QuantumNous/new-api>, in the footer and the About page of the user interface.
>
> **This repository keeps the engineering conventions from the upstream `AGENTS.md` and adapts them to this project.**
>
> Full attribution, license terms and modification notes are in [NOTICE](./NOTICE), [LICENSE](./LICENSE) and [THIRD-PARTY-LICENSES.md](./THIRD-PARTY-LICENSES.md).

---

## What it is

Xiaoxiao AI Platform is a self-hosted AI gateway. It puts many upstream model services (OpenAI, Anthropic, Google Gemini, Azure OpenAI, AWS Bedrock, Vertex AI, DeepSeek, Qwen and 40+ channel types in total) behind one consistent API, and manages channels, routing, users, tokens, quota and usage from a single console.

Typical uses:

- Share authorized model access across a team; clients only change the base URL and key
- Switch upstream providers without reconfiguring every client
- Run a private multi-model service with a web console and usage auditing

> [!IMPORTANT]
> This project is intended only for lawful, authorized AI API gateway, organization-level authentication, multi-model management, usage analytics and cost accounting scenarios. You must obtain upstream API keys and interface permissions lawfully and comply with upstream terms of service and applicable law. If you offer generative AI services to the public, you are responsible for the required filing, licensing, content safety, real-name verification, log retention and tax obligations in your jurisdiction.

## Features

### Gateway

- One entry point: OpenAI Chat Completions / Responses, Anthropic Messages and Gemini `generateContent` protocols are converted between each other; request, response and streaming conversion lives in `relaykit/`
- 40+ upstream channel types covering major international and domestic model services
- Streaming responses, tool calls, reasoning content and multimodal inputs where the channel and upstream model support them
- WebSocket Realtime and Responses channels (requires a compatible upstream and channel configuration)
- Asynchronous tasks: image, video and other long-running APIs can be extended with JavaScript task plugins, including task status and artifact retrieval

### Billing and quota

- User quota, token quota, subscriptions and top-ups (Stripe / Creem / Waffo payment configurations)
- Per-model and per-group prices and ratios; cache accounting and expression-based tiered pricing
- Pre-consume plus settlement/refund chain; quota conversion is centralized in `common/quota_math.go` to avoid overflow and negative charges
- Consumption logs, quota reminders and usage export

### Channels and routing

- Channel priority, weight, retries, channel affinity and multi-key rotation
- Model mapping and redirection, group authorization (user group ↔ channel group)
- Channel tests, automatic disable/enable and model request rate limiting

### Users and tokens

- Users, groups and fine-grained permissions (Casbin authorization in `service/authz/`)
- API tokens and personal access tokens: expiry, quota cap, model allowlist and group restrictions
- Sign-in options: password, GitHub / LinuxDO / Telegram / Discord / generic OIDC / WeChat auth; WebAuthn (passkeys), TOTP two-factor; session management and login session limits

### Operations console

- One console for channels, models, prices, users, tokens, logs and auditing
- Dashboard statistics, model square and an online playground
- Interface languages: English, Simplified Chinese, Traditional Chinese, French, Japanese, Russian, Vietnamese; backend messages returned to AI clients, emails and notifications support en / zh-CN / zh-TW

### Site capabilities

- First-run setup wizard that creates the administrator
- Registration switch, email verification, email domain and alias restrictions, Turnstile checks
- Self-use mode, demo site mode, announcements and About page content

## Page guide

| Task | Where to go |
| --- | --- |
| Learn about the platform and find integration examples | Home `/`, API docs `/docs`, About `/about` |
| Compare models, prices and rankings | Model catalog `/pricing` and rankings `/rankings`, subject to site settings |
| Call a model after signing in | Create an API key at `/keys` and try a model in `/playground` |
| Check usage and balance | Dashboard `/dashboard`, usage logs `/usage-logs`, wallet `/wallet` |
| Administer the gateway (requires the relevant permissions) | Channels `/channels`, users `/users`, task plugins `/task-plugins`, system settings `/system-settings` |

On first visit, the **xx-tech dark theme** highlights panels with cyan glows and luminous borders against a dark background. The **light theme** uses a pale background with subtle teal highlights. Use the theme menu in the public page header to choose Light, Dark or System. The browser remembers your choice for this site. System follows changes to your operating system’s appearance.

## Architecture

A single Go binary with an embedded frontend:

- **Entry**: `main.go` embeds the frontend build through `//go:embed web/dist`, so no separate static server is needed at runtime
- **`router/` + `middleware/` + `controller/`**: HTTP routes, auth / rate-limit / distribution middleware, management and relay handlers
- **`relay/`**: upstream channel adaptors and request routing; `relaykit/` is an independent Go module for protocol DTOs and conversions between the four text protocols
- **`service/` + `model/`**: business logic and the data layer (GORM); `model/` keeps SQLite / MySQL / PostgreSQL compatibility and migrations
- **`setting/`**: runtime configuration for system, billing, ratios, rate limits, console and task plugins
- **`tokenkit/` / `pluginkit/` / `plugins/`**: independent token-counting module, the plugin API v1 contract and JavaScript task plugins (executed by moejs; `plugins/tasks/` is embedded with `//go:embed`)
- **Cache and storage**: optional Redis (shared rate limits and cache) plus in-memory cache; SQLite / MySQL / PostgreSQL for the primary database, and an optionally separate log database that also supports ClickHouse

## Directory layout

```
.
├── main.go                 # entry point, embeds web/dist
├── router/                 # route registration (relay / api / plugin / task / video)
├── middleware/             # auth, rate limit, distribution, stats
├── controller/             # request handlers
├── service/                # business logic (incl. authz/, billing settlement)
├── model/                  # data layer and migrations
├── relay/                  # upstream channel adaptors and relay logic
├── relaykit/               # independent module: protocol DTOs and conversions
├── tokenkit/               # independent module: token counting and estimation
├── pluginkit/              # independent module: plugin API v1 contract and moejs runtime
├── plugins/tasks/          # JavaScript task plugins (go:embed)
├── setting/                # runtime configuration
├── common/ dto/ constant/ types/ logger/ i18n/ oauth/ pkg/
├── web/                    # React frontend (bun + rsbuild)
├── bin/                    # build output and migration scripts
├── tools/smoke/            # end-to-end gateway smoke test
├── tools/brand-scan.sh     # brand residue scan
├── Dockerfile / Dockerfile.dev / docker-compose*.yml / makefile
└── xiaoxiao-ai.service     # example systemd unit
```

## Quick start

### Docker Compose (recommended)

The bundled [docker-compose.yml](./docker-compose.yml) starts the **gateway + PostgreSQL + Redis** by default and keeps example configurations for MySQL and a separate ClickHouse log database.

Run these commands from the root of this Go source tree (containing `go.mod`, `main.go` and `web/`). Build the image locally, then set `image` for the `xiaoxiao-ai` service in `docker-compose.yml` to `xiaoxiao-ai:local`.

```bash
docker build -t xiaoxiao-ai:local .
```

Before starting, replace the example database and Redis passwords in `docker-compose.yml` and set a persistent random `SESSION_SECRET` (`openssl rand -hex 32`). For an HTTPS console, configure `SESSION_COOKIE_SECURE=true` and `SESSION_COOKIE_TRUSTED_URL`.

```bash
docker compose up -d
docker compose logs -f xiaoxiao-ai
```

Open <http://localhost:3000> and complete the setup wizard to create the administrator account.

### Single container with SQLite

```bash
docker build -t xiaoxiao-ai:local .
mkdir -p data
docker run --name xiaoxiao-ai -d --restart unless-stopped \
  -p 127.0.0.1:3000:3000 \
  -e TZ=Asia/Shanghai \
  -v "$(pwd)/data:/data" \
  xiaoxiao-ai:local
```

The `data` directory persists the SQLite database; SQLite is used when `SQL_DSN` is unset.

### Choosing a database

| Component | Options |
| --- | --- |
| Primary database | SQLite (default), MySQL ≥ 5.7.8, PostgreSQL ≥ 9.6 |
| Separate log database | Configured with `LOG_SQL_DSN`; also supports ClickHouse |
| Cache | Optional Redis plus in-memory cache; use one shared Redis when nodes must share rate limits |

### First request

1. Add a channel in the console with your upstream key, available models and group, then run a channel test
2. Make sure model pricing is configured and the user has quota
3. Create an API token in the console for the same group and models
4. Point your client's base URL to `http://localhost:3000/v1` and use the platform-issued key

```bash
export XX_AI_KEY="sk-..."

curl --fail-with-body http://localhost:3000/v1/models \
  -H "Authorization: Bearer ${XX_AI_KEY}"

curl --fail-with-body http://localhost:3000/v1/chat/completions \
  -H "Authorization: Bearer ${XX_AI_KEY}" \
  -H "Content-Type: application/json" \
  -d '{"model":"your-enabled-model","messages":[{"role":"user","content":"Hello!"}]}'
```

## Common environment variables

| Variable | Purpose |
| --- | --- |
| `SQL_DSN` | Primary database connection; unset uses SQLite |
| `SQLITE_PATH` | SQLite file path (default `xiaoxiao-ai.db`) |
| `LOG_SQL_DSN` | Optional separate log database connection |
| `REDIS_CONN_STRING` | Redis connection string; Redis is disabled when unset |
| `SESSION_SECRET` | Login session secret; all nodes must use the same value |
| `CRYPTO_SECRET` | Defaults to `SESSION_SECRET`; nodes sharing Redis must use the same effective value |
| `SESSION_COOKIE_SECURE` | Set to `true` for an HTTPS console; enables Secure cookies and strict refresh/logout origin checks |
| `SESSION_COOKIE_TRUSTED_URL` | Required in Secure mode: comma-separated exact HTTPS origins, no wildcards or paths |
| `TRUSTED_PROXIES` | Trusted reverse-proxy IPs/CIDRs, or `none` to trust no proxies |
| `TZ` | Time zone, for example `Asia/Shanghai` |
| `NODE_NAME` | Node name used to identify the node in audit logs |
| `DEFAULT_LANGUAGE` | Default language for backend logs and messages: `en`, `zh-CN`, `zh-TW` |
| `STREAMING_TIMEOUT` | Streaming no-response timeout in seconds, default 120 |
| `BATCH_UPDATE_ENABLED` | Whether batch update is enabled |
| `ERROR_LOG_ENABLED` | Whether error logging is enabled |

See [.env.example](./.env.example) for the full example. Configure container variables through Compose `environment` or `env_file`; copying `.env.example` alone does not inject variables into the container.

In production, put the console behind HTTPS and configure your reverse proxy for streaming and WebSocket upgrades. Multi-node deployments must share the primary database and authentication secrets.

**Existing Compose deployments** need `stop_grace_period: 3m` under the `xiaoxiao-ai` service in the local `docker-compose.yml`. Pulling a new image leaves this file unchanged. On the first upgrade, run `docker compose up -d --timeout 180 xiaoxiao-ai` to give the old container up to three minutes to finish active requests and write pending batch updates to the database.

## API overview

| Interface | Endpoints |
| --- | --- |
| OpenAI Chat Completions | `POST /v1/chat/completions`, `POST /v1/completions` |
| OpenAI Responses | `POST /v1/responses`, `GET /v1/responses` (WebSocket) |
| Anthropic Messages | `POST /v1/messages` |
| Gemini | `POST /v1beta/models/{model}:generateContent`, `POST /v1beta/models/{model}:streamGenerateContent` |
| Model list | `GET /v1/models`, `GET /v1/models/{model}` |
| Embeddings | `POST /v1/embeddings` |
| Rerank | `POST /v1/rerank` |
| Images | `POST /v1/images/generations`, `POST /v1/images/edits` |
| Audio | `POST /v1/audio/speech`, `POST /v1/audio/transcriptions`, `POST /v1/audio/translations` |
| Video | `POST /v1/videos`, `GET /v1/videos/{task_id}` |
| Realtime | `GET /v1/realtime` (WebSocket) |
| Task plugins | `POST /v1/tasks/{pluginKey}`, `GET /v1/tasks/{taskId}` plus routes declared by each plugin |

Available features depend on the channel type, upstream model and conversion path; protocol-specific tools and fields are not guaranteed to map one to one. Endpoints that are not implemented, such as `/v1/files`, `/v1/fine-tunes` and `/v1/images/variations`, return an explicit not-implemented response.

## Development

The backend is Go (Gin + GORM); the frontend is React 19 + TypeScript + Rsbuild + Tailwind CSS 4, with Bun as the package manager. **Build the frontend first**, because `web/dist` is embedded into the binary with `//go:embed`.

```bash
# frontend
cd web
bun install --frozen-lockfile
bun run build
cd ..

# backend (output bin/xx-ai)
make build
# or: go build -o bin/xx-ai .
```

Development mode:

```bash
make dev-api   # start backend + PostgreSQL + Redis from docker-compose.dev.yml
make dev-web   # run Rsbuild in the foreground (http://localhost:5173, API proxied to :3000)
```

In a separate terminal, run `make test` to test the root module, `relaykit`, `tokenkit` and `pluginkit`.

`relaykit/`, `tokenkit/` and `pluginkit/` must remain independently buildable: after changing them, run `GOWORK=off go build ./...` inside the module.

Engineering conventions (Go style, three-database compatibility, the billing read gate, frontend component reuse, plugin rules) are in [AGENTS.md](./AGENTS.md) and [web/AGENTS.md](./web/AGENTS.md).

## Smoke test and brand scan

### Smoke test

`tools/smoke/` contains an end-to-end gateway smoke test. It starts a mock upstream plus the gateway binary and verifies setup, login, channel creation, token creation, `/v1/models`, a real relay call, quota deduction and the consumption log.

```bash
# requires node, sqlite3 and an executable gateway binary (default bin/xx-ai; run make build first)
bash tools/smoke/run.sh
```

Ports default to 13000 (gateway) and 18080 (mock upstream) to avoid the production port 3000. The database is written to `tools/smoke/.data/smoke.db` and logs to `logs/smoke/`. The script cleans up its processes on exit and returns a non-zero status on failure.

Overridable environment variables:

| Variable | Default |
| --- | --- |
| `BIN` | `<repo>/bin/xx-ai` |
| `PORT` / `MOCK_PORT` | `13000` / `18080` |
| `BASE` | `http://127.0.0.1:$PORT` |
| `MOCK` | `http://127.0.0.1:$MOCK_PORT` |
| `DB` | `<repo>/tools/smoke/.data/smoke.db` |
| `LOG_DIR` | `<repo>/logs/smoke` |
| `SMOKE_USER` / `SMOKE_PASS` | `root` / `Xx2026!pass` |

```bash
PORT=13100 MOCK_PORT=18180 bash tools/smoke/run.sh
```

### Brand scan

```bash
bash tools/brand-scan.sh          # report residue
bash tools/brand-scan.sh --quiet  # conclusion only (for CI)
```

The scan reports upstream brand residue while allowing legal attribution, the Go module path and functional third-party dependencies. Exit code 0 means clean.

## License

This project is licensed under the [GNU Affero General Public License v3.0 (AGPLv3)](./LICENSE).

Additional terms under AGPLv3 Section 7 apply: modified versions must preserve the attribution `Frontend design and development by New API contributors.` in the appropriate legal notices and in any prominent about, legal, footer or attribution location presented by the user interface; modified versions that present a user interface must also preserve a visible link to the original project <https://github.com/QuantumNous/new-api>; modified versions must not misrepresent the origin of the software and must mark their changes in accordance with AGPLv3 Section 7(c).

How to obtain the source:

- The project's own repository is [Shamnick/Xiaoxiao-AI-Platform](https://github.com/Shamnick/Xiaoxiao-AI-Platform). Its current `main` contains a Node.js implementation. Use the source tree corresponding to the deployed Go build.
- Images built with this Dockerfile include `LICENSE`, `NOTICE` and `THIRD-PARTY-LICENSES.md` under `/licenses/`.
- Network services that deploy this software must offer the corresponding source to their users under AGPLv3

Third-party copyright and license notices are in [THIRD-PARTY-LICENSES.md](./THIRD-PARTY-LICENSES.md); attribution and modification notes are in [NOTICE](./NOTICE).
