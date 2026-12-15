#!/usr/bin/env bash
# =============================================================================
# G12 后端 HPA 压测脚本（只读 GET，不产生写操作）
#
# 用法：
#   bash g12-load.sh [并发数] [时长秒]
#   默认：bash g12-load.sh 12 150
#
# 环境变量（可选覆盖）：
#   BACKEND_URL    后端地址，默认 http://g12-backend:8080（集群内 Service DNS）
#                  本机/VM 调试可指 http://127.0.0.1:8080 或 Ingress 域名
#   LOAD_USERNAME  压测账号，默认 emp01（模拟账号，密码 123456）
#   LOAD_PASSWORD  压测账号密码，默认 123456
#
# 流程：登录拿 JWT -> 起 N 个并发 worker -> 在时长内循环请求一组只读业务接口
#       （带 Bearer token）-> 结束后汇总成功/失败请求数。
#
# 依赖：curl、jq。集群内若无 jq，可用 busybox 副本循环 wget 健康接口制造基础
#       负载；本脚本用于 Linux VM / 云主机内对后端 Service 施压。
# =============================================================================
set -u

CONCURRENCY="${1:-12}"
DURATION="${2:-150}"
BACKEND_URL="${BACKEND_URL:-http://g12-backend:8080}"
LOAD_USERNAME="${LOAD_USERNAME:-emp01}"
LOAD_PASSWORD="${LOAD_PASSWORD:-123456}"

if ! command -v curl >/dev/null 2>&1; then echo "缺少 curl"; exit 1; fi
if ! command -v jq >/dev/null 2>&1; then echo "缺少 jq"; exit 1; fi

# 只读 GET 接口清单（压测不触发新增/审核/入场离场等写操作）
ENDPOINTS=(
  "/api/auth/me"
  "/api/applies/mine"
  "/api/departments"
  "/api/records"
  "/api/stats/overview"
  "/api/stats/trend"
  "/api/stats/department"
)

echo "[g12-load] 后端=$BACKEND_URL 并发=$CONCURRENCY 时长=${DURATION}s 账号=$LOAD_USERNAME"

# 1) 登录拿 token
LOGIN_BODY="{\"username\":\"${LOAD_USERNAME}\",\"password\":\"${LOAD_PASSWORD}\"}"
TOKEN=$(curl -s -X POST "${BACKEND_URL}/api/auth/login" \
  -H 'Content-Type: application/json' \
  -d "${LOGIN_BODY}" | jq -r '.data.token // empty')

if [ -z "${TOKEN}" ]; then
  echo "[g12-load] 登录失败，检查后端地址/账号密码"
  exit 1
fi
echo "[g12-load] 登录成功，token 已获取"

DEADLINE=$(( $(date +%s) + DURATION ))
export TOKEN BACKEND_URL ENDPOINTS DEADLINE
WORKER_DIR="$(mktemp -d /tmp/g12-load.XXXXXX)"

# 2) 单个 worker：在截止时间前轮询接口列表发请求，计数写临时文件
worker() {
  local idx="$1" ok=0 fail=0 code ep
  while [ "$(date +%s)" -lt "${DEADLINE}" ]; do
    for ep in "${ENDPOINTS[@]}"; do
      code=$(curl -s -o /dev/null -w "%{http_code}" \
        -H "Authorization: Bearer ${TOKEN}" \
        "${BACKEND_URL}${ep}")
      if [ "${code}" = "200" ]; then ok=$((ok+1)); else fail=$((fail+1)); fi
    done
  done
  echo "${ok}" > "${WORKER_DIR}/${idx}.ok"
  echo "${fail}" > "${WORKER_DIR}/${idx}.fail"
}

# 3) 起并发 worker 并等待
pids=()
for i in $(seq 1 "${CONCURRENCY}"); do
  worker "$i" &
  pids+=($!)
done
for p in "${pids[@]}"; do wait "${p}"; done

# 4) 汇总
TOTAL_OK=0; TOTAL_FAIL=0
for i in $(seq 1 "${CONCURRENCY}"); do
  TOTAL_OK=$((TOTAL_OK + $(cat "${WORKER_DIR}/${i}.ok")))
  TOTAL_FAIL=$((TOTAL_FAIL + $(cat "${WORKER_DIR}/${i}.fail")))
done
echo "[g12-load] 完成：成功=${TOTAL_OK} 失败=${TOTAL_FAIL}（失败非 200 计数）"
echo "[g12-load] 观察：kubectl get hpa -n enterprise-g12 -w；kubectl top pod -l app=g12-backend"
