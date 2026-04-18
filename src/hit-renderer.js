// --- Input window: pointer capture, drag, click detection ---
// This is the "controller" — all input decisions happen here.
// Render window is pure "view" — receives reaction commands via IPC relay.

const area = document.getElementById("hit-area");

// ── Theme config (injected via preload-hit.js additionalArguments) ──
let tc = window.hitThemeConfig || {};
let _reactions = (tc && tc.reactions) || {};

// Theme switch: IPC push overrides additionalArguments
if (window.hitAPI && window.hitAPI.onThemeConfig) {
  window.hitAPI.onThemeConfig((cfg) => {
    tc = cfg || {};
    _reactions = (tc && tc.reactions) || {};
  });
}

// --- State synced from main ---
let currentSvg = null;
let currentState = null;
let miniMode = false;
let dndEnabled = false;

window.hitAPI.onStateSync((data) => {
  if (data.currentSvg !== undefined) currentSvg = data.currentSvg;
  if (data.currentState !== undefined) currentState = data.currentState;
  if (data.miniMode !== undefined) {
    miniMode = data.miniMode;
    area.style.cursor = miniMode ? "default" : "";
  }
  if (data.dndEnabled !== undefined) dndEnabled = data.dndEnabled;
});

// --- Drag state ---
let isDragging = false;
let didDrag = false;
let mouseDownX, mouseDownY;
let dragMoveRAF = null;
const DRAG_THRESHOLD = 3;

// --- Shake detection during drag ---
// Track direction reversals: if user flips horizontal direction >= SHAKE_REVERSALS times
// within SHAKE_WINDOW_MS, trigger annoyed reaction.
const SHAKE_WINDOW_MS = 800;
const SHAKE_REVERSALS = 5;
const SHAKE_MIN_DX = 8;
const SHAKE_COOLDOWN_MS = 4000;
let lastDragX = null;
let lastDragDir = 0;
let dragReversals = [];
let lastShakeAt = 0;

// --- Throw detection: track last N (x, y, t) samples during drag ---
const THROW_SAMPLE_MS = 120;
const THROW_MIN_VELOCITY = 1.2; // px/ms
let dragSamples = [];

// --- Reaction state (tracked here to gate input) ---
let isReacting = false;
let isDragReacting = false;

// Cancel signal from main (e.g. state change)
window.hitAPI.onCancelReaction(() => {
  if (clickTimer) { clearTimeout(clickTimer); clickTimer = null; clickCount = 0; firstClickDir = null; }
  isReacting = false;
  isDragReacting = false;
});

function queueDragMove() {
  if (dragMoveRAF !== null) return;
  dragMoveRAF = requestAnimationFrame(() => {
    dragMoveRAF = null;
    if (!isDragging) return;
    window.hitAPI.dragMove();
  });
}

function clearQueuedDragMove() {
  if (dragMoveRAF === null) return;
  cancelAnimationFrame(dragMoveRAF);
  dragMoveRAF = null;
}

// --- Pointer handlers ---
area.addEventListener("pointerdown", (e) => {
  if (e.button === 0) {
    if (miniMode) { didDrag = false; return; }
    area.setPointerCapture(e.pointerId);
    isDragging = true;
    didDrag = false;
    mouseDownX = e.clientX;
    mouseDownY = e.clientY;
    lastDragX = null;
    lastDragDir = 0;
    dragReversals = [];
    window.hitAPI.dragLock(true);
    area.classList.add("dragging");
  }
});

document.addEventListener("pointermove", (e) => {
  if (isDragging) {
    if (!didDrag) {
      const totalDx = e.clientX - mouseDownX;
      const totalDy = e.clientY - mouseDownY;
      if (Math.abs(totalDx) > DRAG_THRESHOLD || Math.abs(totalDy) > DRAG_THRESHOLD) {
        didDrag = true;
        startDragReaction();
      }
    }
    detectShake(e.clientX);
    // Track samples for throw-velocity detection at release.
    const now = Date.now();
    dragSamples.push({ x: e.screenX, y: e.screenY, t: now });
    // Trim to the last THROW_SAMPLE_MS worth of samples.
    while (dragSamples.length > 1 && now - dragSamples[0].t > THROW_SAMPLE_MS) {
      dragSamples.shift();
    }
    queueDragMove();
  }
});

function detectShake(x) {
  if (lastDragX === null) { lastDragX = x; return; }
  const dx = x - lastDragX;
  if (Math.abs(dx) < SHAKE_MIN_DX) return;
  const dir = dx > 0 ? 1 : -1;
  lastDragX = x;
  if (lastDragDir !== 0 && dir !== lastDragDir) {
    const now = Date.now();
    dragReversals.push(now);
    dragReversals = dragReversals.filter(t => now - t < SHAKE_WINDOW_MS);
    if (dragReversals.length >= SHAKE_REVERSALS && now - lastShakeAt > SHAKE_COOLDOWN_MS) {
      lastShakeAt = now;
      dragReversals = [];
      const annoyed = _getReaction("annoyed");
      if (annoyed) window.hitAPI.playClickReaction(annoyed.file, annoyed.duration || 3500);
    }
  }
  lastDragDir = dir;
}

function stopDrag() {
  if (!isDragging) return;
  clearQueuedDragMove();
  isDragging = false;
  window.hitAPI.dragLock(false);
  area.classList.remove("dragging");
  if (didDrag) {
    // Velocity from last sample window → if above threshold, treat as throw.
    const thrown = maybeThrow();
    if (!thrown) window.hitAPI.dragEnd();
  }
  endDragReaction();
  dragSamples = [];
}

function maybeThrow() {
  if (dragSamples.length < 2) return false;
  const first = dragSamples[0];
  const last = dragSamples[dragSamples.length - 1];
  const dt = last.t - first.t;
  if (dt < 20) return false;
  const vx = (last.x - first.x) / dt;
  const vy = (last.y - first.y) / dt;
  const speed = Math.sqrt(vx * vx + vy * vy);
  if (speed < THROW_MIN_VELOCITY) return false;
  window.hitAPI.throwPet(vx, vy);
  return true;
}

document.addEventListener("pointerup", (e) => {
  if (e.button === 0) {
    const wasDrag = didDrag;
    stopDrag();
    if (!wasDrag) {
      if (e.ctrlKey || e.metaKey) {
        window.hitAPI.showSessionMenu();
      } else if (e.shiftKey) {
        // Shift+Click → pet reaction (plays happy SVG one-shot)
        if (!isReacting && !isDragReacting && !miniMode) {
          playReaction("clawd-happy.svg", 2500);
        }
      } else {
        handleClick(e.clientX);
      }
    }
  }
});

area.addEventListener("pointercancel", () => stopDrag());
area.addEventListener("lostpointercapture", () => { if (isDragging) stopDrag(); });
window.addEventListener("blur", stopDrag);

// --- Click reaction logic (2-click = poke, 4-click = flail) ---
const CLICK_WINDOW_MS = 400;

let clickCount = 0;
let clickTimer = null;
let firstClickDir = null;

function _getReaction(name) {
  return _reactions[name] || null;
}

function handleClick(clientX) {
  if (miniMode) {
    window.hitAPI.exitMiniMode();
    return;
  }
  if (isReacting || isDragReacting) return;

  // Non-idle: focus terminal, no reaction
  if (currentState !== "idle") {
    window.hitAPI.focusTerminal();
    return;
  }

  clickCount++;
  if (clickCount === 1) {
    firstClickDir = clientX < area.offsetWidth / 2 ? "left" : "right";
    window.hitAPI.focusTerminal();
  }

  if (clickTimer) { clearTimeout(clickTimer); clickTimer = null; }

  const doubleReact = _getReaction("double");
  const annoyedReact = _getReaction("annoyed");
  const leftReact = _getReaction("clickLeft");
  const rightReact = _getReaction("clickRight");

  if (clickCount >= 4 && doubleReact) {
    clickCount = 0;
    firstClickDir = null;
    const files = doubleReact.files || [doubleReact.file];
    const file = files[Math.floor(Math.random() * files.length)];
    playReaction(file, doubleReact.duration || 3500);
  } else if (clickCount >= 2) {
    clickTimer = setTimeout(() => {
      clickTimer = null;
      clickCount = 0;
      if (annoyedReact && Math.random() < 0.5) {
        firstClickDir = null;
        playReaction(annoyedReact.file, annoyedReact.duration || 3500);
      } else if (leftReact && rightReact) {
        const react = firstClickDir === "left" ? leftReact : rightReact;
        firstClickDir = null;
        playReaction(react.file, react.duration || 2500);
      } else {
        firstClickDir = null;
      }
    }, CLICK_WINDOW_MS);
  } else {
    clickTimer = setTimeout(() => {
      clickTimer = null;
      clickCount = 0;
      firstClickDir = null;
    }, CLICK_WINDOW_MS);
  }
}

function playReaction(svg, duration) {
  if (!svg) return;
  isReacting = true;
  window.hitAPI.playClickReaction(svg, duration);
  // Local timer to ungate input after duration
  setTimeout(() => { isReacting = false; }, duration);
}

// --- Drag reaction ---
function startDragReaction() {
  if (isDragReacting) return;
  if (dndEnabled) return;

  if (isReacting) {
    isReacting = false;
  }

  isDragReacting = true;
  window.hitAPI.startDragReaction();
}

function endDragReaction() {
  if (!isDragReacting) return;
  isDragReacting = false;
  window.hitAPI.endDragReaction();
}

// --- Right-click context menu ---
document.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  window.hitAPI.showContextMenu();
});
