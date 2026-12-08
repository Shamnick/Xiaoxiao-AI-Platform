#!/usr/bin/env bash
# 小小科技 AI 平台 · 网关全链路冒烟测试一键脚本
#
# 用法：
#   bash tools/smoke/run.sh
#
# 可覆盖的环境变量：
#   BIN        网关二进制路径，默认 <repo>/bin/xx-ai
#   PORT       网关监听端口，默认 13000（避开线上 3000）
#   MOCK_PORT  mock 上游端口，默认 18080
#   BASE       网关访问地址，默认 http://127.0.0.1:$PORT
#   MOCK       mock 上游地址，默认 http://127.0.0.1:$MOCK_PORT
#   DB         SQLite 数据库文件，默认 <repo>/tools/smoke/.data/smoke.db
#   LOG_DIR    网关日志目录，默认 <repo>/logs/smoke
#   SMOKE_USER 初始化管理员用户名，默认 root
#   SMOKE_PASS 初始化管理员密码，默认 Xx2026!pass
#
# 退出码：0 = 全部通过；非 0 = 失败

set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

BIN="${BIN:-$ROOT/bin/xx-ai}"
PORT="${PORT:-13000}"
MOCK_PORT="${MOCK_PORT:-18080}"
BASE="${BASE:-http://127.0.0.1:$PORT}"
MOCK="${MOCK:-http://127.0.0.1:$MOCK_PORT}"
DB="${DB:-$ROOT/tools/smoke/.data/smoke.db}"
LOG_DIR="${LOG_DIR:-$ROOT/logs/smoke}"
SMOKE_USER="${SMOKE_USER:-root}"
SMOKE_PASS="${SMOKE_PASS:-Xx2026!pass}"

MOCK_PID=""
GW_PID=""

cleanup() {
  [ -n "$GW_PID" ] && kill "$GW_PID" 2>/dev/null
  [ -n "$MOCK_PID" ] && kill "$MOCK_PID" 2>/dev/null
  wait 2>/dev/null
}
trap cleanup EXIT INT TERM

die() {
  echo "✗ $*" >&2
  exit 1
}

command -v node >/dev/null 2>&1 || die "未找到 node，请先安装 Node.js"
command -v sqlite3 >/dev/null 2>&1 || die "未找到 sqlite3，冒烟测试需要它读取令牌明文 key"
[ -x "$BIN" ] || die "未找到可执行的网关二进制：$BIN（可先执行 make build，或用 BIN=路径 指定）"

mkdir -p "$(dirname "$DB")" "$LOG_DIR"
rm -f "$DB" "$DB-wal" "$DB-shm"

echo "== 启动 mock 上游 ($MOCK) =="
MOCK_PORT="$MOCK_PORT" node "$ROOT/tools/smoke/mock-upstream.mjs" >"$LOG_DIR/mock.log" 2>&1 &
MOCK_PID=$!

echo "== 启动网关 ($BASE, db: $DB) =="
SQLITE_PATH="$DB" "$BIN" --port "$PORT" --log-dir "$LOG_DIR" >"$LOG_DIR/gateway.log" 2>&1 &
GW_PID=$!

BASE="$BASE" DB="$DB" MOCK="$MOCK" SMOKE_USER="$SMOKE_USER" SMOKE_PASS="$SMOKE_PASS" \
  node "$ROOT/tools/smoke/smoke.mjs"
STATUS=$?

if [ "$STATUS" -ne 0 ]; then
  echo
  echo "== 失败，gateway 日志尾部 ==" >&2
  tail -n 40 "$LOG_DIR/gateway.log" >&2 2>/dev/null
fi

exit "$STATUS"
