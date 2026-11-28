// Keyboard and pointer. Held keys walk and jump; G or the round on-screen button flips gravity;
// the mouse buttons are held to mine and place; 1-4 or a hotbar click chooses a block; E spends a
// shard on the pick; M quiets the voice. Momentary presses are queued as flags and taken once per
// frame, so a tap is never lost between two animation frames.
import { PICK_LOW, UI, VIEW } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_FLIP = 4;
export const ACTION_REPAIR = 8;
export const ACTION_MUTE = 16;

/** Where a pointer event lands on the fixed 1024x640 surface, honouring object-fit: contain. */
function toView(canvas, event) {
  const box = canvas.getBoundingClientRect();
  const scale = Math.max(0.0001, Math.min(box.width / VIEW.width, box.height / VIEW.height));
  const width = VIEW.width * scale;
  const height = VIEW.height * scale;
  const left = box.left + (box.width - width) / 2;
  const top = box.top + (box.height - height) / 2;
  return { x: (event.clientX - left) / scale, y: (event.clientY - top) / scale };
}

const inCircle = (x, y, circle) => Math.hypot(x - circle.x, y - circle.y) <= circle.r;
const inRect = (x, y, rect) => x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;

/** Which hotbar slot a point falls in, or -1. */
function slotAt(x, y) {
  const { size, gap, y: top } = UI.hotbar;
  const span = 4 * size + 3 * gap;
  const left = VIEW.width / 2 - span / 2;
  if (y < top || y > top + size) return -1;
  for (let i = 0; i < 4; i += 1) {
    const edge = left + i * (size + gap);
    if (x >= edge && x <= edge + size) return i;
  }
  return -1;
}

export function createInput(canvas, game) {
  const held = new Set();
  let actions = 0;
  let slot = -1;
  let digging = false;
  let placing = false;
  const mouse = { x: VIEW.width / 2, y: VIEW.height / 2 };

  const repairShown = () => Boolean(game)
    && game.run.mode === 'play'
    && game.run.pick <= PICK_LOW
    && game.run.shards > 0;

  window.addEventListener('keydown', (event) => {
    if ((event.code === 'Space' || event.code === 'Enter') && !event.repeat) actions |= ACTION_CONFIRM;
    if ((event.code === 'KeyP' || event.code === 'Escape') && !event.repeat) actions |= ACTION_PAUSE;
    if (event.code === 'KeyG' && !event.repeat) actions |= ACTION_FLIP;
    if (event.code === 'KeyE' && !event.repeat) actions |= ACTION_REPAIR;
    if (event.code === 'KeyM' && !event.repeat) actions |= ACTION_MUTE;
    if (event.code === 'KeyR' && !event.repeat) actions |= ACTION_CONFIRM;
    if (/^Digit[1-4]$/.test(event.code)) slot = Number(event.code.slice(5)) - 1;
    held.add(event.code);
    if (event.code.startsWith('Arrow') || event.code === 'Space') event.preventDefault();
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => {
    held.clear();
    digging = false;
    placing = false;
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('pointermove', (event) => {
    const p = toView(canvas, event);
    mouse.x = Math.max(0, Math.min(VIEW.width, p.x));
    mouse.y = Math.max(0, Math.min(VIEW.height, p.y));
  });
  canvas.addEventListener('pointerdown', (event) => {
    const p = toView(canvas, event);
    mouse.x = Math.max(0, Math.min(VIEW.width, p.x));
    mouse.y = Math.max(0, Math.min(VIEW.height, p.y));
    canvas.setPointerCapture?.(event.pointerId);

    // Every button in the sky is a one-shot: never also a swing of the pick.
    if (inCircle(mouse.x, mouse.y, UI.flip)) {
      if (event.button === 0) actions |= ACTION_FLIP;
      return;
    }
    if (inRect(mouse.x, mouse.y, UI.voice)) {
      if (event.button === 0) actions |= ACTION_MUTE;
      return;
    }
    if (game && game.run.mode === 'play') {
      if (repairShown() && inRect(mouse.x, mouse.y, UI.repair)) {
        if (event.button === 0) actions |= ACTION_REPAIR;
        return;
      }
      const chosen = slotAt(mouse.x, mouse.y);
      if (chosen >= 0 && event.button === 0) {
        slot = chosen;
        return;
      }
    }
    if (inRect(mouse.x, mouse.y, UI.restart)) {
      if (event.button === 0) actions |= ACTION_CONFIRM;
      return;
    }
    if (event.button === 0) {
      digging = true;
      actions |= ACTION_CONFIRM;
    }
    if (event.button === 2) placing = true;
  });
  window.addEventListener('pointerup', (event) => {
    if (event.button === 0) digging = false;
    if (event.button === 2) placing = false;
  });
  window.addEventListener('pointercancel', () => {
    digging = false;
    placing = false;
  });

  return {
    mouse,
    move() {
      const left = held.has('KeyA') || held.has('ArrowLeft');
      const right = held.has('KeyD') || held.has('ArrowRight');
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    jump() {
      return held.has('KeyW') || held.has('ArrowUp') || held.has('Space');
    },
    digging: () => digging,
    placing: () => placing,
    clearClicks() {
      digging = false;
      placing = false;
    },
    takeSlot() {
      const taken = slot;
      slot = -1;
      return taken;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
