#!/usr/bin/env bash
# Usage: ./notify.sh "메시지 내용"
# attention 상태로 전환 (4초 후 자동 idle 복귀 + 효과음)

PORT=$(jq -r .port ~/.clawd/runtime.json 2>/dev/null || echo 23333)
MSG="${1:-알림}"

curl -sS -X POST "http://127.0.0.1:$PORT/state" \
  -H "Content-Type: application/json" \
  -d "{\"state\":\"attention\",\"session_id\":\"notify\",\"event\":\"Notification\",\"message\":\"$MSG\"}" \
  > /dev/null

echo "🔔 $MSG"
