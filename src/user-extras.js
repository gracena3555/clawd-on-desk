// src/user-extras.js — 로컬 사용자 커스텀 기능
// (1) 시간대 인사  (2) 장시간 근무 걱정  (3) 날씨 반응
// init(ctx) 로 연결. 어떤 것도 core 로직을 변경하지 않음.

const https = require("https");

module.exports = function initUserExtras(ctx) {
  // ─────────────────────────────────────────────────────────────
  // (1) 시간대 인사
  // ─────────────────────────────────────────────────────────────
  const GREETINGS = [
    { hour: 9,  minute: 0, state: "happy",      label: "출근" },
    { hour: 12, minute: 0, state: "attention",  label: "점심" },
    { hour: 18, minute: 0, state: "sweeping",   label: "퇴근" },
  ];

  const firedToday = new Set(); // "dateKey:slot"
  function dateKey() {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  }
  function slotKey(g) { return `${dateKey()}:${g.hour}:${g.minute}`; }

  function checkGreetings() {
    if (ctx.doNotDisturb) return;
    const now = new Date();
    for (const g of GREETINGS) {
      const k = slotKey(g);
      if (firedToday.has(k)) continue;
      if (now.getHours() !== g.hour) continue;
      if (Math.abs(now.getMinutes() - g.minute) > 2) continue; // 2분 윈도우
      firedToday.add(k);
      // idle/sleeping 일 때만 — 작업 중이면 방해 안함
      const cs = ctx.currentState;
      if (cs === "idle" || cs === "sleeping" || cs === "dozing") {
        try {
          if (typeof ctx.setState === "function") {
            ctx.setState(g.state);
          }
        } catch (err) {
          console.warn(`[user-extras] greeting ${g.label} failed:`, err.message);
        }
        console.log(`[user-extras] ${g.label} 인사 (${g.state})`);
      }
    }
    // Midnight reset — 다음 날 다시 fire
    for (const k of Array.from(firedToday)) {
      if (!k.startsWith(dateKey())) firedToday.delete(k);
    }
  }

  // ─────────────────────────────────────────────────────────────
  // (2) 장시간 근무 걱정
  //   - currentState === "working" 이 WORK_ALERT_MS 연속 이어지면
  //     1회 attention 트리거. non-working 진입 시 리셋.
  // ─────────────────────────────────────────────────────────────
  const WORK_ALERT_MS = 2 * 60 * 60 * 1000; // 2h
  const WORK_ALERT_REPEAT_MS = 30 * 60 * 1000; // 30분마다 반복
  let workSince = null;
  let lastWorkAlertAt = 0;

  function checkLongWork() {
    if (ctx.doNotDisturb) return;
    const cs = ctx.currentState;
    const isWorking = cs === "working" || cs === "thinking" ||
                      cs === "juggling" || cs === "carrying";
    if (!isWorking) {
      workSince = null;
      return;
    }
    if (workSince === null) {
      workSince = Date.now();
      lastWorkAlertAt = 0;
      return;
    }
    const elapsed = Date.now() - workSince;
    if (elapsed < WORK_ALERT_MS) return;
    const sinceLastAlert = Date.now() - lastWorkAlertAt;
    if (lastWorkAlertAt > 0 && sinceLastAlert < WORK_ALERT_REPEAT_MS) return;
    lastWorkAlertAt = Date.now();
    const mins = Math.round(elapsed / 60000);
    console.log(`[user-extras] 장시간 근무 감지 (${mins}분) → attention`);
    try {
      if (typeof ctx.setState === "function") ctx.setState("attention");
    } catch (err) {
      console.warn("[user-extras] long-work alert failed:", err.message);
    }
  }

  // ─────────────────────────────────────────────────────────────
  // (3) 날씨 반응
  //   - wttr.in 에서 도시 날씨 fetch
  //   - 비/눈 → 수면 타이머를 0.7x (더 자주 잠듦)
  //   - 맑음 → 1.1x (활발)
  //   - 그 외 → 1.0x
  //   - 실패 시 무시 (네트워크 없어도 앱은 정상 동작)
  // ─────────────────────────────────────────────────────────────
  const WEATHER_CITY = process.env.CLAWD_WEATHER_CITY || "Seoul";
  ctx.weatherSleepMultiplier = 1.0;

  function fetchWeather() {
    return new Promise((resolve) => {
      const req = https.get({
        hostname: "wttr.in",
        path: `/${encodeURIComponent(WEATHER_CITY)}?format=%C`,
        headers: { "User-Agent": "curl/8.0" },
        timeout: 5000,
      }, (res) => {
        let data = "";
        res.on("data", (c) => data += c);
        res.on("end", () => resolve(String(data).trim()));
      });
      req.on("error", () => resolve(null));
      req.on("timeout", () => { req.destroy(); resolve(null); });
    });
  }

  async function checkWeather() {
    const desc = await fetchWeather();
    if (!desc) return;
    const d = desc.toLowerCase();
    let mult = 1.0;
    if (/rain|shower|drizzle|snow|sleet|thunder/.test(d)) mult = 0.7;
    else if (/sunny|clear/.test(d)) mult = 1.1;
    if (ctx.weatherSleepMultiplier !== mult) {
      console.log(`[user-extras] 날씨: ${desc} → sleep multiplier ${mult}`);
      ctx.weatherSleepMultiplier = mult;
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 루프
  // ─────────────────────────────────────────────────────────────
  const greetingTimer = setInterval(checkGreetings, 60 * 1000);
  const workTimer = setInterval(checkLongWork, 60 * 1000);
  // 날씨는 1시간마다 (+ 시작 직후 3초 뒤 한 번)
  setTimeout(checkWeather, 3000);
  const weatherTimer = setInterval(checkWeather, 60 * 60 * 1000);

  console.log("[user-extras] initialized (greetings + long-work + weather)");

  return {
    cleanup() {
      clearInterval(greetingTimer);
      clearInterval(workTimer);
      clearInterval(weatherTimer);
    },
    _test: { checkGreetings, checkLongWork, checkWeather },
  };
};
