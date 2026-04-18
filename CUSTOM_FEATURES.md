# 🎨 Custom Features (Fork Additions)

This fork adds personal tweaks on top of [rullerzhou-afk/clawd-on-desk](https://github.com/rullerzhou-afk/clawd-on-desk). All additions are **additive** — core logic is untouched, so pulling upstream updates stays clean.

## ✨ Added Interactions

| Action | Reaction |
|---|---|
| **Shift + Click** | Pet the crab → plays `happy` animation (2.5s) |
| **Rapid shake while dragging** (5 direction reversals in 0.8s) | Plays `annoyed` reaction |
| **Flick drag release** (velocity > 1.2 px/ms) | Parabola jump in flick direction (clamped to screen) |

Source: [`src/hit-renderer.js`](src/hit-renderer.js) (shake + shift-click + throw detection) and [`src/main.js`](src/main.js) (`throw-pet` IPC handler).

---

## 🕐 Auto-Reactions (Time / Weather / Work)

Runs silently in the background — no user action required. Source: [`src/user-extras.js`](src/user-extras.js).

### Time-of-day greetings
Fires **once per day**, only when Clawd is in `idle`/`sleeping`/`dozing` (won't interrupt active work):

| Time | State | Label |
|---|---|---|
| 09:00 | `happy` | Morning greeting |
| 12:00 | `attention` + sound | Lunch reminder |
| 18:00 | `sweeping` | End of day |

### Time-based sleep timing
Applied to `mouseIdleTimeout` and `mouseSleepTimeout`:

| Period | Multiplier | Effect |
|---|---|---|
| 22:00 – 06:00 | 0.4× | Falls asleep faster at night |
| 06:00 – 09:00 | 1.5× | Stays awake longer in the morning |
| Monday 06:00 – 12:00 | ×1.3 (extra) | Slow Monday morning |
| Friday 13:00 – 18:00 | ×0.8 (extra) | Active Friday afternoon |

### Weather reactivity
Polls [wttr.in](https://wttr.in) every hour for your city:

| Weather | Multiplier | Effect |
|---|---|---|
| Rain / snow / thunder | 0.7× | More sleepy |
| Sunny / clear | 1.1× | More alert |
| Other | 1.0× | Default |

**Change city** via env var:
```bash
CLAWD_WEATHER_CITY=Gwangju npm start
```
Defaults to `Seoul`.

### Long-work worry
After **2 hours of continuous `working`/`thinking`/`juggling`/`carrying` state**, Clawd triggers an `attention` alert (repeats every 30 minutes until you break). Suppressed during DND.

---

## 🔌 HTTP API Trigger Scripts

Shell scripts in [`user-scripts/`](user-scripts/) that hit `http://127.0.0.1:23333/state` — use these to tie Clawd reactions to external events (builds, cron, git hooks, etc.).

```bash
# Basic state trigger
./user-scripts/trigger.sh happy
./user-scripts/trigger.sh error
./user-scripts/trigger.sh attention

# Message-style notification (attention + sound, auto-returns to idle)
./user-scripts/notify.sh "Coffee time!"

# Wrap a command — happy on success, error on failure
./user-scripts/build-watch.sh npm test

# Git post-commit hook
ln -sf "$(pwd)/user-scripts/git-hook-sample.sh" .git/hooks/post-commit
chmod +x .git/hooks/post-commit
```

### Direct curl

```bash
PORT=$(jq -r .port ~/.clawd/runtime.json 2>/dev/null || echo 23333)
curl -X POST "http://127.0.0.1:$PORT/state" \
  -H "Content-Type: application/json" \
  -d '{"state":"happy","session_id":"my-script","event":"MyEvent"}'
```

### Available states

`idle` · `thinking` · `working` · `happy` · `error` · `attention` · `notification` · `sweeping` · `carrying` · `sleeping`

See [`user-scripts/README.md`](user-scripts/README.md) for more.

---

## 🔧 Tuning

Most thresholds live at the top of their file:

- **Greeting times / work-alert thresholds** → [`src/user-extras.js`](src/user-extras.js)
  - `GREETINGS`, `WORK_ALERT_MS`, `WORK_ALERT_REPEAT_MS`
- **Throw sensitivity / shake thresholds** → [`src/hit-renderer.js`](src/hit-renderer.js)
  - `THROW_MIN_VELOCITY`, `SHAKE_REVERSALS`, `SHAKE_WINDOW_MS`
- **Time-of-day / weekly multipliers** → [`src/tick.js`](src/tick.js)
  - `getTimeOfDayMultiplier()`

---

## ⚠️ Don't click "Check for Updates"

This is a fork — the original repo's auto-updater (`git pull origin main`) would overwrite these customizations. Pull upstream manually with rebase instead:

```bash
git fetch upstream
git rebase upstream/main
```

(assuming `upstream` remote points to the original repo)

---

## 🙏 Credits

All credit for the base project goes to [rullerzhou-afk](https://github.com/rullerzhou-afk) and the [upstream contributors](https://github.com/rullerzhou-afk/clawd-on-desk#contributors). This fork only adds personal tweaks; the core Electron app, hook system, animation engine, and theme infrastructure are all upstream work.

Character artwork is governed by [`assets/LICENSE`](assets/LICENSE) — Clawd is Anthropic property, Calico is 鹿鹿's work, and all rights remain with their original authors.
