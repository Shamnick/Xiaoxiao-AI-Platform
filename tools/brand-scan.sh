#!/usr/bin/env bash
# 品牌残留扫描
#
# 目标：保证仓库里不出现「上游品牌 / 旧品牌」痕迹，但允许：
#   - 法定署名与许可（LICENSE / NOTICE / 版权头 / 页脚与关于页的原项目署名与链接）
#   - 指向原项目的法定署名链接（github.com/QuantumNous/new-api，仅用于署名与许可文件）
#   - 功能性标识符与协议字面量（NewAPIError、ChannelTypeNewAPI、new_api 上游类型等）
#   - 功能性第三方依赖与数据源（basellm 模型元数据、go-epay、支付渠道）
#   - 插件作者署名与功能性盐值
#
# 用法：
#   bash tools/brand-scan.sh            # 报告残留
#   bash tools/brand-scan.sh --quiet    # 只输出结论（CI 用）
#
# 退出码：0 = 干净；1 = 发现残留

set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

QUIET=0
[ "${1:-}" = "--quiet" ] && QUIET=1

# 需要拦截的品牌词
PATTERN='new-api|newapi|New API|NewAPI|QuantumNous|Calcium-Ion|CalciumIon|One API|one-api|OneAPI|Oneapi|oneapi-|New-Api|new_api_(error|refresh|has_session)|NEW_API_KEY|宇天|yutian|ytk'

# 允许清单：命中这些模式的行不算残留
ALLOW='github\.com/QuantumNous/new-api'
ALLOW="${ALLOW}|Frontend design and development by New API contributors"
ALLOW="${ALLOW}|New API contributors"
ALLOW="${ALLOW}|basellm\.github\.io"
ALLOW="${ALLOW}|llm-metadata/api/newapi"
ALLOW="${ALLOW}|newapi/(models|vendors)\.json"
ALLOW="${ALLOW}|/api/i18n/[^/]*/newapi/"
ALLOW="${ALLOW}|github\.com/QuantumNous/new-api-plugins/blob/main/docs/marketplace\.md"
ALLOW="${ALLOW}|github\.com/Calcium-Ion/go-epay"
ALLOW="${ALLOW}|Copyright \(C\) 2023-2026 QuantumNous"
ALLOW="${ALLOW}|support@quantumnous\.com"
ALLOW="${ALLOW}|For commercial licensing"
ALLOW="${ALLOW}|GNU Affero General Public License"
# 插件作者署名（法定保留）
ALLOW="${ALLOW}|author: \{ name: \"QuantumNous\" \}"
# 功能性盐值：改动会破坏已有产物 key
ALLOW="${ALLOW}|new-api:suno:artifact-key"
# 插件上游类型字面量（协议契约）
ALLOW="${ALLOW}|\bnew_api\b"
# 识别并隐藏上游网关（new-api / one-api）自报的响应头与错误类型
ALLOW="${ALLOW}|NewAPIRequestIdHeader|X-New-Api-Version|\"x-new-api-\"|X-Oneapi-Request-Id\", false|== \"new_api_error\"|Type: \"new_api_error\", Message"
# 内部标识符（类型/常量/函数名，非品牌展示）
ALLOW="${ALLOW}|NewAPI[A-Za-z]*"
ALLOW="${ALLOW}|newAPI[A-Za-z]*"
ALLOW="${ALLOW}|newApi[A-Za-z]*"
# 渠道图标 key（图标映射依赖的内部标识符）
ALLOW="${ALLOW}|icon: 'newapi'"
# 渠道连接信息 _type 标记（已保存/已复制的连接串依赖，改动会破坏解析）
ALLOW="${ALLOW}|newapi_channel_conn"
# 第三方客户端协议标识（Cherry Studio / AionUI / DeepChat 依赖这些值识别平台）
ALLOW="${ALLOW}|(id|platform): 'new-api'"
# AstrLink 一键导入协议的 kind 字面量（客户端内置预设名，改动会导致导入失败）
ALLOW="${ALLOW}|ASTRLINK_KIND_NEWAPI|get\('kind'\)\)\.toBe\('newapi'\)|newapi provider import link|built-in \`newapi\` preset"
# 法定署名使用的 i18n key
ALLOW="${ALLOW}|footer\.newapi\.projectAttributionSuffix"
# Fluent 注入脚本创建的容器 id（外部契约，改动会破坏集成）
ALLOW="${ALLOW}|fluent-new-api-container"
# 法定衍生声明（英文与各语言译文）
ALLOW="${ALLOW}|modified derivative version based on new-api"
ALLOW="${ALLOW}|基于 new-api 修改的衍生版本"
ALLOW="${ALLOW}|基於 new-api 修改的衍生版本"
ALLOW="${ALLOW}|new-api を基にした改変版"
ALLOW="${ALLOW}|basée sur new-api"
ALLOW="${ALLOW}|на основе new-api"
ALLOW="${ALLOW}|dựa trên new-api"
# 法定署名的中文译文（页脚署名）
ALLOW="${ALLOW}|前端设计与开发由 New API 贡献者完成"
# 上游祖先项目 one-api 的署名与来源引用（法定署名链 / 功能性引用）
ALLOW="${ALLOW}|songquanpeng/one-api"
# 仍存在于语言文件的专有名词 key（无 t() 调用点；删除会改变各语言 key 基线）

# 整文件跳过（法务文件 / 本脚本 / 版权头模板 / 依赖锁文件 / 模块定义 /
# 插件与模块契约文档（内含功能性标识符与来源说明））
SKIP_PATHS='^\./(LICENSE|NOTICE|THIRD-PARTY-LICENSES\.md|\.gitignore|tools/brand-scan\.sh|web/scripts/(add-copyright|format-with-protected-headers)\.mjs|go\.mod|go\.sum|web/bun\.lock|relaykit/go\.(mod|sum)|tokenkit/go\.(mod|sum)|pluginkit/go\.(mod|sum)|relaykit/README\.md|tokenkit/README\.md):'

# 跳过的目录
SKIP_DIRS=(node_modules dist .git bin build coverage .rsbuild .turbo logs data)

EXCLUDES=()
for d in "${SKIP_DIRS[@]}"; do
  EXCLUDES+=(--exclude-dir="$d")
done

RAW="$(grep -rInE "$PATTERN" . "${EXCLUDES[@]}" 2>/dev/null || true)"

if [ -z "$RAW" ]; then
  [ "$QUIET" -eq 1 ] || echo "✓ 未发现品牌残留"
  exit 0
fi

HITS="$(printf '%s\n' "$RAW" \
  | grep -vE "$ALLOW" \
  | grep -vE "$SKIP_PATHS" \
  | grep -v '^$' \
  | sed 's/^\.\///' || true)"

if [ -z "$HITS" ]; then
  [ "$QUIET" -eq 1 ] || echo "✓ 未发现品牌残留（仅存在法定署名、模块路径与功能性标识符）"
  exit 0
fi

COUNT="$(printf '%s\n' "$HITS" | wc -l | tr -d ' ')"
if [ "$QUIET" -eq 1 ]; then
  echo "✗ 品牌残留 $COUNT 处"
  exit 1
fi

echo "== 品牌残留扫描 =="
echo "仓库：$ROOT"
echo
echo "✗ 发现 $COUNT 处疑似品牌残留："
echo
printf '%s\n' "$HITS" | sed 's/^/  /'
echo
echo "处理建议："
echo "  - 用户可见文案 / 外链 / 镜像名 / 默认设置 → 换成小小科技 AI 平台"
echo "  - 内部标识符与协议字面量 → 保留（已在允许清单）"
echo "  - 法定署名与 module path → 保留（已在允许清单）"
exit 1
