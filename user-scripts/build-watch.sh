#!/usr/bin/env bash
# Usage: ./build-watch.sh <command...>
# Example: ./build-watch.sh npm run build
# 명령 실행 후 종료 코드에 따라 happy/error 재생

set -u

PORT=$(jq -r .port ~/.clawd/runtime.json 2>/dev/null || echo 23333)

post_state() {
  curl -sS -X POST "http://127.0.0.1:$PORT/state" \
    -H "Content-Type: application/json" \
    -d "{\"state\":\"$1\",\"session_id\":\"build-watch\",\"event\":\"BuildWatch\"}" \
    > /dev/null
}

post_state "working"

"$@"
CODE=$?

if [ $CODE -eq 0 ]; then
  post_state "happy"
  echo "✅ 빌드 성공"
else
  post_state "error"
  echo "❌ 빌드 실패 (exit $CODE)"
fi

exit $CODE
