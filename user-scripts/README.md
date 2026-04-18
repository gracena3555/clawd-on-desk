# User Scripts — Clawd HTTP API 활용

Clawd는 `http://127.0.0.1:23333/state`로 POST 요청을 받으면 애니메이션을 재생합니다.
이 디렉터리의 스크립트들은 외부 이벤트(빌드, 테스트, 알림 등)를 Clawd 반응에 연결하는 예제입니다.

## 사용 가능한 상태 (state)

| state | 의미 | 비고 |
|---|---|---|
| `idle` | 대기 | 기본 상태 |
| `thinking` | 생각 | — |
| `working` | 작업 중 | 세션 수에 따라 typing/juggling/building |
| `happy` | 기쁨 | — |
| `error` | 오류 | 빨간 반응 (5초) |
| `attention` | 주목 | 효과음 (4초) |
| `notification` | 알림 | 효과음 (4초) |
| `sweeping` | 청소 | — |
| `carrying` | 운반 | — |
| `sleeping` | 수면 | — |

## 빠른 트리거

```bash
./user-scripts/trigger.sh happy
./user-scripts/trigger.sh error
./user-scripts/trigger.sh attention
```

## 예제 스크립트

- **`trigger.sh`** — state 이름만 주면 트리거
- **`notify.sh`** — 메시지 알림용 (attention + 자동 idle 복귀)
- **`build-watch.sh`** — `npm run build` 성공/실패에 따라 happy/error
- **`git-hook-sample.sh`** — git commit 성공 시 happy 반응 (`.git/hooks/post-commit`에 심볼릭 링크)

## 원리

Clawd의 HTTP 서버는 시작 시 `~/.clawd/runtime.json`에 포트를 기록합니다.
기본 포트는 `23333`이지만 충돌 시 `23334-23337`로 자동 이동합니다.

포트를 동적으로 읽으려면:
```bash
PORT=$(jq -r .port ~/.clawd/runtime.json 2>/dev/null || echo 23333)
curl -s -X POST "http://127.0.0.1:$PORT/state" \
  -H "Content-Type: application/json" \
  -d '{"state":"happy"}'
```
