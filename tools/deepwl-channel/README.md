# DeepWL 图片渠道 CLI

该工具仅接入 DeepWL 文档列出的 OpenAI Images 兼容模型，并在运行时再次要求目标模型出现在 DeepWL 当前 API Key 的 `GET /v1/models` 响应中。它使用项目现有管理 API `GET /api/channel/` 和 `POST /api/channel/`，渠道类型为 OpenAI（1），图像端点由该渠道适配器路由。

视频、Gemini 原生图像、即梦、Seedream、Midjourney 等使用不同协议或任务路由，不能由一个 OpenAI Images 渠道类型准确表达；本工具拒绝自动接入这些模型。管理 API 按分页读取全部渠道，以类型、规范化上游 URL 和模型集合阻止重复创建。不会调用更新接口。

## 无凭据验证

```sh
cd tools/deepwl-channel
go test ./...
go run . --fixture fixture.example.json --models gpt-image-1
```

Fixture 模式只验证离线规划，不能证明 DeepWL 账号实际上开放了 fixture 中的模型，也不能检查真实管理 API 的既有渠道。

## 真实 dry-run

```sh
go run . --api http://127.0.0.1:3000 --models gpt-image-1
```

终端依次隐藏读取 DeepWL 上游 API Key 与已有管理员 session/access token。管理员 token 必须拥有渠道读取权限。CLI 先查询 DeepWL `GET /v1/models`，再完整分页读取管理 API 渠道列表；默认仅打印计划，不写入。

## 创建

```sh
go run . --api http://127.0.0.1:3000 --models gpt-image-1 --apply
```

输入 `CREATE` 才会通过管理 API 创建。管理员 token 还需要渠道敏感写权限。密钥只保存在进程内并随创建请求传给管理 API，不打印、不落盘。

媒体模型与价格以 DeepWL 账号及其官方文档为准。渠道创建不设置特殊计费值；网关按现有模型定价与渠道倍率规则计费，须由管理员在现有定价配置中核实。CLI 不推断或宣称 DeepWL 的实际单价。
