<div align="center">

# 小小科技 AI 平台

**Xiaoxiao AI Platform · 企业级 OpenAI 兼容 AI 网关**

<p align="center">
  <strong>简体中文</strong> |
  <a href="./README.en.md">English</a>
</p>

<p align="center">
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-AGPLv3-brightgreen" alt="license"></a>
  <img src="https://img.shields.io/badge/version-v1.0.0-blue" alt="version">
</p>

</div>

---

## 衍生声明

> **本项目基于 [new-api](https://github.com/QuantumNous/new-api)（AGPLv3）修改，是其衍生版本。** 本仓库不是原始项目，与原项目不存在官方关联或背书。
>
> **前端设计与开发由 New API 贡献者完成。** 本仓库在界面页脚与关于页保留了上述署名，以及指向原项目 <https://github.com/QuantumNous/new-api> 的可见链接。
>
> **本仓库保留了上游 `AGENTS.md` 中的工程规范，并按本项目情况做了适配。**
>
> 完整的署名、许可条款与修改说明见 [NOTICE](./NOTICE)、[LICENSE](./LICENSE) 与 [THIRD-PARTY-LICENSES.md](./THIRD-PARTY-LICENSES.md)。

---

## 这是什么

小小科技 AI 平台是一个自托管的 AI 网关：把多家上游模型服务（OpenAI、Anthropic、Google Gemini、Azure OpenAI、AWS Bedrock、Vertex AI、DeepSeek、通义千问等 40+ 渠道类型）收敛到一套统一 API 后面，并在同一个后台里管理渠道、路由、用户、令牌、额度与用量。

典型用途：

- 给团队统一分发已获授权的模型访问权限，客户端只需改 base URL 与 key
- 在不改动客户端配置的前提下切换上游供应商
- 私有部署一套多模型服务，附带 Web 控制台与用量审计

> [!IMPORTANT]
> 本项目仅用于合法、已获授权的 AI API 网关、组织级鉴权、多模型管理、用量分析与成本核算场景。使用者必须自行合法取得上游 API key 与接口权限，并遵守上游服务条款与所在地法律法规；面向公众提供生成式 AI 服务时，需自行完成备案、许可、内容安全、实名、日志留存与税务等合规义务。

## 功能特性

### 网关能力

- 统一入口：OpenAI Chat Completions / Responses、Anthropic Messages、Gemini `generateContent` 等协议可互转，请求与响应（含流式）由 `relaykit/` 做协议转换
- 40+ 上游渠道类型，覆盖主流国际与国内模型服务
- 支持流式响应、工具调用、推理内容、多模态输入（具体取决于渠道与上游模型）
- 支持 WebSocket 形式的 Realtime 与 Responses 通道（需要上游与渠道配置匹配）
- 异步任务：图像、视频等长耗时接口可通过 JavaScript 任务插件扩展，并提供任务状态与产物查询

### 计费与额度

- 用户额度、令牌额度、订阅与充值（Stripe / Creem / Waffo 等支付配置）
- 按模型与分组配置价格、倍率；支持缓存计费与基于表达式的分档动态定价
- 预扣费 + 结算/差额退款的完整链路，额度换算集中在 `common/quota_math.go`，避免溢出与负值
- 消费日志、额度提醒、用量导出

### 渠道与路由

- 渠道优先级、权重、重试、渠道亲和、多 key 轮转
- 模型映射与模型重定向、分组（用户组 ↔ 渠道组）授权
- 渠道测试、自动禁用与自动恢复、模型请求限流

### 用户与令牌

- 用户、分组、细粒度权限（Casbin 授权位于 `service/authz/`）
- API 令牌与个人访问令牌：有效期、额度上限、模型白名单、分组限制
- 登录方式：账号密码、GitHub / LinuxDO / Telegram / Discord / 通用 OIDC / 微信认证；WebAuthn（Passkey）、TOTP 两步验证；会话管理与登录会话限制

### 运营后台

- 渠道、模型、价格、用户、令牌、日志、审计的统一控制台
- 仪表盘统计、模型广场、在线 Playground 试用
- 界面支持英文、简体中文、繁体中文、法语、日语、俄语、越南语；后端返回给 AI 客户端的错误、邮件与通知支持 en / zh-CN / zh-TW

### 站点能力

- 首次启动的初始化向导（创建管理员）
- 注册开关、邮箱验证、邮箱域名与别名限制、Turnstile 人机校验
- 自用模式、演示站点模式、公告与关于页等站点内容配置

## 页面导览

| 想做什么 | 页面入口 |
| --- | --- |
| 了解平台、查接入示例 | 首页 `/`、API 文档 `/docs`、关于 `/about` |
| 选模型、查看价格与排行 | 模型广场 `/pricing`、排行榜 `/rankings`，可见性取决于站点配置 |
| 登录后调用模型 | 在 `/keys` 创建 API 令牌，在 `/playground` 试用模型 |
| 查看用量与余额 | 仪表盘 `/dashboard`、使用日志 `/usage-logs`、钱包 `/wallet` |
| 管理网关（需相应权限） | 渠道 `/channels`、用户 `/users`、任务插件 `/task-plugins`、系统设置 `/system-settings` |

首次访问默认使用 **xx-tech 深色主题**，以深色背景、青色光晕和发光描边突出面板。**浅色主题**使用浅色背景和淡青绿光晕。打开公共页面页眉的主题菜单，可选浅色、深色或跟随系统。浏览器会记住该站点的选择，跟随系统时会响应系统外观变化。

## 架构概览

单个 Go 二进制 + 内嵌前端：

- **入口**：`main.go` 通过 `//go:embed web/dist` 把前端构建产物打进二进制，运行时不依赖单独的静态服务
- **`router/` + `middleware/` + `controller/`**：HTTP 路由、鉴权/限流/分发中间件、管理与中转接口处理
- **`relay/`**：各上游渠道的适配器与请求路由；`relaykit/` 是独立 Go module，负责协议 DTO 与四种文本协议之间的转换
- **`service/` + `model/`**：业务逻辑与数据层（GORM），`model/` 负责 SQLite / MySQL / PostgreSQL 的兼容与迁移
- **`setting/`**：系统、计费、倍率、限流、控制台、任务插件等运行期配置
- **`tokenkit/` / `pluginkit/` / `plugins/`**：独立的 token 计数 module、插件 API v1 契约与 JavaScript 任务插件（由 moejs 执行，`plugins/tasks/` 通过 `//go:embed` 内嵌）
- **缓存与存储**：可选 Redis（共享限流与缓存）+ 内存缓存；主库支持 SQLite / MySQL / PostgreSQL，日志库可单独配置并支持 ClickHouse

## 目录结构

```
.
├── main.go                 # 入口，内嵌 web/dist
├── router/                 # 路由注册（relay / api / plugin / task / video）
├── middleware/             # 鉴权、限流、分发、统计等中间件
├── controller/             # 接口处理
├── service/                # 业务逻辑（含 authz/ 授权、计费结算）
├── model/                  # 数据层与迁移
├── relay/                  # 上游渠道适配器与中转逻辑
├── relaykit/               # 独立 module：协议 DTO 与转换
├── tokenkit/               # 独立 module：token 计数与估算
├── pluginkit/              # 独立 module：插件 API v1 契约与 moejs 执行层
├── plugins/tasks/          # JavaScript 任务插件（被 go:embed 内嵌）
├── setting/                # 运行期配置
├── common/ dto/ constant/ types/ logger/ i18n/ oauth/ pkg/
├── web/                    # React 前端（bun + rsbuild）
├── bin/                    # 构建产物与迁移脚本
├── tools/smoke/            # 网关全链路冒烟测试
├── tools/brand-scan.sh     # 品牌残留扫描
├── Dockerfile / Dockerfile.dev / docker-compose*.yml / makefile
└── xiaoxiao-ai.service     # systemd 单元示例
```

## 快速开始

### Docker Compose（推荐）

仓库自带的 [docker-compose.yml](./docker-compose.yml) 默认启动 **网关 + PostgreSQL + Redis**，并保留了 MySQL 与独立 ClickHouse 日志库的示例配置。

以下命令从本版本的 Go 源码根目录执行（含 `go.mod`、`main.go` 和 `web/`）。先构建本地镜像，再把 `docker-compose.yml` 中 `xiaoxiao-ai` 服务的 `image` 改为 `xiaoxiao-ai:local`。

```bash
docker build -t xiaoxiao-ai:local .
```

启动前请修改 `docker-compose.yml` 中的数据库与 Redis 示例密码，并设置一个固定的随机 `SESSION_SECRET`（`openssl rand -hex 32`）；若控制台走 HTTPS，请配置 `SESSION_COOKIE_SECURE=true` 与 `SESSION_COOKIE_TRUSTED_URL`。

```bash
docker compose up -d
docker compose logs -f xiaoxiao-ai
```

打开 <http://localhost:3000>，按初始化向导创建管理员账号。

### 单容器 + SQLite

```bash
docker build -t xiaoxiao-ai:local .
mkdir -p data
docker run --name xiaoxiao-ai -d --restart unless-stopped \
  -p 127.0.0.1:3000:3000 \
  -e TZ=Asia/Shanghai \
  -v "$(pwd)/data:/data" \
  xiaoxiao-ai:local
```

`data` 目录持久化 SQLite 数据库；不设置 `SQL_DSN` 时默认使用 SQLite。

### 数据库选择

| 组件 | 可选项 |
| --- | --- |
| 主数据库 | SQLite（默认）、MySQL ≥ 5.7.8、PostgreSQL ≥ 9.6 |
| 独立日志库 | 通过 `LOG_SQL_DSN` 配置，另支持 ClickHouse |
| 缓存 | 可选 Redis + 内存缓存；多节点需要共享限流时使用同一个 Redis |

### 第一次调用

1. 在控制台新增渠道，填入上游 key、可用模型与分组，并执行渠道测试
2. 确认模型价格已配置、用户有可用额度
3. 在控制台创建 API 令牌（同一分组与模型范围）
4. 把客户端的 base URL 指向 `http://localhost:3000/v1`，使用平台签发的 key

```bash
export XX_AI_KEY="sk-..."

curl --fail-with-body http://localhost:3000/v1/models \
  -H "Authorization: Bearer ${XX_AI_KEY}"

curl --fail-with-body http://localhost:3000/v1/chat/completions \
  -H "Authorization: Bearer ${XX_AI_KEY}" \
  -H "Content-Type: application/json" \
  -d '{"model":"your-enabled-model","messages":[{"role":"user","content":"Hello!"}]}'
```

## 常用环境变量

| 变量 | 说明 |
| --- | --- |
| `SQL_DSN` | 主数据库连接串；不设置则使用 SQLite |
| `SQLITE_PATH` | SQLite 文件路径（默认 `xiaoxiao-ai.db`） |
| `LOG_SQL_DSN` | 可选的独立日志数据库连接串 |
| `REDIS_CONN_STRING` | Redis 连接串；不设置则不启用 Redis |
| `SESSION_SECRET` | 登录会话密钥，多节点必须一致 |
| `CRYPTO_SECRET` | 加密密钥，默认取 `SESSION_SECRET`；共享 Redis 的节点必须一致 |
| `SESSION_COOKIE_SECURE` | HTTPS 控制台设为 `true`，同时启用严格的 refresh/logout 来源校验 |
| `SESSION_COOKIE_TRUSTED_URL` | `Secure=true` 时必填：逗号分隔的精确 HTTPS Origin，不支持通配符与路径 |
| `TRUSTED_PROXIES` | 可信反代 IP/CIDR，或 `none` 表示不信任任何代理 |
| `TZ` | 时区，例如 `Asia/Shanghai` |
| `NODE_NAME` | 节点名称，用于在审计日志中标识节点 |
| `DEFAULT_LANGUAGE` | 后端日志与消息默认语言：`en`、`zh-CN`、`zh-TW` |
| `STREAMING_TIMEOUT` | 流式无响应超时（秒），默认 120 |
| `BATCH_UPDATE_ENABLED` | 是否启用批量更新 |
| `ERROR_LOG_ENABLED` | 是否记录错误日志 |

完整示例见 [.env.example](./.env.example)；容器内请通过 Compose 的 `environment` 或 `env_file` 注入，单纯复制 `.env.example` 不会生效。

生产环境请把控制台放在 HTTPS 之后，并为反代配置流式与 WebSocket 升级；多节点部署必须共享主数据库与鉴权密钥。

**已有的 Compose 部署**需要在本地 `docker-compose.yml` 的 `xiaoxiao-ai` 服务下加入 `stop_grace_period: 3m`，拉取新镜像不会改动这个文件。首次升级时执行 `docker compose up -d --timeout 180 xiaoxiao-ai`，让旧容器有最多三分钟处理完进行中的请求，并把待写入的批量更新写进数据库。

## API 概览

| 接口 | 端点 |
| --- | --- |
| OpenAI Chat Completions | `POST /v1/chat/completions`、`POST /v1/completions` |
| OpenAI Responses | `POST /v1/responses`、`GET /v1/responses`（WebSocket） |
| Anthropic Messages | `POST /v1/messages` |
| Gemini | `POST /v1beta/models/{model}:generateContent`、`POST /v1beta/models/{model}:streamGenerateContent` |
| 模型列表 | `GET /v1/models`、`GET /v1/models/{model}` |
| 向量 | `POST /v1/embeddings` |
| 重排序 | `POST /v1/rerank` |
| 图像 | `POST /v1/images/generations`、`POST /v1/images/edits` |
| 音频 | `POST /v1/audio/speech`、`POST /v1/audio/transcriptions`、`POST /v1/audio/translations` |
| 视频 | `POST /v1/videos`、`GET /v1/videos/{task_id}` |
| Realtime | `GET /v1/realtime`（WebSocket） |
| 任务插件 | `POST /v1/tasks/{pluginKey}`、`GET /v1/tasks/{taskId}` 及各插件自行声明的路由 |

可用能力取决于渠道类型、上游模型与所选转换路径；协议专有的工具与字段不保证逐一映射。`/v1/files`、`/v1/fine-tunes`、`/v1/images/variations` 等未实现的端点会明确返回未实现。

## 开发构建

后端使用 Go（Gin + GORM），前端使用 React 19 + TypeScript + Rsbuild + Tailwind CSS 4，包管理器为 Bun。**必须先构建前端**，因为 `web/dist` 会被 `//go:embed` 内嵌进二进制。

```bash
# 前端
cd web
bun install --frozen-lockfile
bun run build
cd ..

# 后端（产物 bin/xx-ai）
make build
# 或：go build -o bin/xx-ai .
```

开发模式：

```bash
make dev-api   # 用 docker-compose.dev.yml 起后端 + PostgreSQL + Redis
make dev-web   # 前台运行 Rsbuild（http://localhost:5173，API 代理到 :3000）
```

另开终端运行 `make test` 可测试根 module 与 `relaykit`、`tokenkit`、`pluginkit`。

`relaykit/`、`tokenkit/`、`pluginkit/` 必须保持可独立构建：改动它们后需在各自目录内执行 `GOWORK=off go build ./...`。

工程约定（Go 规范、三数据库兼容、计费 read gate、前端组件复用、插件规范）见 [AGENTS.md](./AGENTS.md) 与 [web/AGENTS.md](./web/AGENTS.md)。

## 冒烟测试与品牌扫描

### 冒烟测试

`tools/smoke/` 提供网关全链路冒烟测试：启动 mock 上游 + 网关二进制，然后依次验证初始化、登录、建渠道、建令牌、`/v1/models`、真实中转调用、额度扣减与消费日志。

```bash
# 需要 node、sqlite3 与可执行的网关二进制（默认 bin/xx-ai，可先 make build）
bash tools/smoke/run.sh
```

默认使用端口 13000（网关）与 18080（mock 上游），避开线上 3000；数据库落在 `tools/smoke/.data/smoke.db`，日志落在 `logs/smoke/`，脚本结束时清理进程，失败以非零码退出。

可覆盖的环境变量：

| 变量 | 默认值 |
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

### 品牌扫描

```bash
bash tools/brand-scan.sh          # 报告残留
bash tools/brand-scan.sh --quiet  # 只输出结论（CI 用）
```

扫描会在放行法定署名、Go module path 与功能性第三方依赖的前提下，报告上游品牌残留；退出码 0 表示干净。

## 许可证

本项目采用 [GNU Affero General Public License v3.0 (AGPLv3)](./LICENSE)。

AGPLv3 第 7 条附加条款同样适用：修改版必须在适当的法律声明位置，以及用户界面中显著的 about / legal / 页脚 / 署名位置保留署名 `Frontend design and development by New API contributors.`；展示用户界面的修改版还必须保留指向原项目 <https://github.com/QuantumNous/new-api> 的可见链接；修改版不得歪曲软件来源，并须按 AGPLv3 第 7(c) 条标明改动。

源码获取方式：

- 本项目自有仓库为 [Shamnick/Xiaoxiao-AI-Platform](https://github.com/Shamnick/Xiaoxiao-AI-Platform)，其当前 `main` 分支为 Node.js 实现。部署本 Go 版本时，请使用与构建产物对应的源码。
- 使用本项目 Dockerfile 构建的镜像在 `/licenses/` 中包含 `LICENSE`、`NOTICE` 和 `THIRD-PARTY-LICENSES.md`。
- 部署本服务的网络服务须按 AGPLv3 向使用者提供对应源码

第三方依赖的版权与许可见 [THIRD-PARTY-LICENSES.md](./THIRD-PARTY-LICENSES.md)，署名与修改说明见 [NOTICE](./NOTICE)。
