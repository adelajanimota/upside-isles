// Boot, and the one loop. Input is read each frame, the rules advance in fixed 1/60 s steps and the
// painter shows the result. The five modes are title, play, paused, won and lost.
//
// ?seed=N pins the sky. ?shot=title|world|mine|flip|hud|fall|win (&seed=N) stages that scene
// instead of running the loop, paints it twice on a fixed clock and raises window.__shotReady for a
// screenshot. The first climb from the title plays the sky already on screen; a climb restarted
// from the win or loss screen grows a new one.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createGame, MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { ACTION_CONFIRM, ACTION_FLIP, ACTION_MUTE, ACTION_PAUSE, ACTION_REPAIR, createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';
import { createAudio } from './audio.js';
import { createSilentVoice, createVoice } from './voice.js';

const MAX_FRAME = 0.25;
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

/** The quiet stand-in used while a screenshot scene is staged. */
const silence = {
  unlock() {},
  mine() {},
  place() {},
  breakBlock() {},
  shard() {},
  jump() {},
  land() {},
  flip() {},
  repair() {},
  hurt() {},
  win() {},
};

const canvas = document.getElementById('game');
const audio = shotName ? silence : createAudio();
const voice = shotName ? createSilentVoice() : createVoice();
const game = createGame(createRandom(seed), audio, voice);
const renderer = createRenderer(canvas);

function loadBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function storeBest(score) {
  try {
    window.localStorage.setItem(BEST_KEY, String(score));
  } catch {
    // Storage may be off; then the best is only remembered for this visit.
  }
}

function showShot(name) {
  const staged = stageShot(name, game);
  let frames = 0;
  function paint() {
    renderer.draw(game, staged.mouse, staged.best, staged.time);
    frames += 1;
    if (frames < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function playLoop() {
  const input = createInput(canvas, game);
  window.__game = game;
  window.__input = input;
  let best = loadBest();
  let accumulator = 0;
  let last = performance.now();

  window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
  window.addEventListener('keydown', () => audio.unlock(), { once: true });

  function keepBest() {
    if (game.run.score > best) {
      best = game.run.score;
      storeBest(best);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    const actions = input.takeActions();
    const { run } = game;
    if (actions & ACTION_FLIP) game.flip();
    if (actions & ACTION_REPAIR) game.repairPick();
    if (actions & ACTION_MUTE) game.toggleVoice();
    if (actions & ACTION_CONFIRM) {
      if (run.mode === MODE_TITLE) {
        game.start(false);
        input.clearClicks();
      } else if (run.mode === MODE_WON || run.mode === MODE_LOST) {
        game.start(true);
        input.clearClicks();
      } else if (run.mode === MODE_PAUSED) {
        run.mode = MODE_PLAY;
        input.clearClicks();
      }
    }
    if (actions & ACTION_PAUSE) {
      if (run.mode === MODE_PLAY) {
        run.mode = MODE_PAUSED;
        input.clearClicks();
      } else if (run.mode === MODE_PAUSED) {
        run.mode = MODE_PLAY;
      }
    }

    while (accumulator >= STEP) {
      const before = run.mode;
      game.step(STEP, {
        move: input.move(),
        jump: input.jump(),
        slot: input.takeSlot(),
        dig: input.digging(),
        place: input.placing(),
        flip: false,
        mouse: input.mouse,
      });
      if (before === MODE_PLAY && run.mode !== MODE_PLAY) keepBest();
      accumulator -= STEP;
    }
    renderer.draw(game, input.mouse, best, now / 1000);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.run.mode === MODE_PLAY) {
      game.run.mode = MODE_PAUSED;
      input.clearClicks();
    }
  });
  requestAnimationFrame(frame);
}

if (shotName) showShot(shotName);
else playLoop();
