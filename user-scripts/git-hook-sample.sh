#!/usr/bin/env bash
# Git hook 샘플 — 심볼릭 링크로 설치:
#   ln -s $(pwd)/user-scripts/git-hook-sample.sh .git/hooks/post-commit
#   chmod +x .git/hooks/post-commit
# 커밋 성공 시마다 Clawd가 happy 반응

PORT=$(jq -r .port ~/.clawd/runtime.json 2>/dev/null || echo 23333)

curl -sS -X POST "http://127.0.0.1:$PORT/state" \
  -H "Content-Type: application/json" \
  -d '{"state":"happy","session_id":"git-hook","event":"GitCommit"}' \
  > /dev/null 2>&1 &
