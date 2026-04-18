#!/usr/bin/env bash
# Usage: ./trigger.sh <state>
# Example: ./trigger.sh happy

set -e

STATE="${1:-}"
if [ -z "$STATE" ]; then
  echo "Usage: $0 <state>"
  echo "States: idle thinking working happy error attention notification sweeping carrying sleeping"
  exit 1
fi

PORT=$(jq -r .port ~/.clawd/runtime.json 2>/dev/null || echo 23333)

curl -sS -X POST "http://127.0.0.1:$PORT/state" \
  -H "Content-Type: application/json" \
  -d "{\"state\":\"$STATE\",\"session_id\":\"user-script\",\"event\":\"UserTrigger\"}" \
  > /dev/null

echo "→ Clawd: $STATE"
