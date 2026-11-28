// The rules of a climb. Owns the sky and the climber, the pack, the shard missions, the hearts,
// the air, the pick, the clock and the score. Each step advances gravity, the body, a held pick or
// placement, the camera and the chips in the air. The void costs a heart and the third ends the
// climb; so does an empty air tank. A shard can be spent to bring the pick back to full, and that
// light scatters into a fresh pocket so the beacon stays reachable.
import {
  AIR,
  AIR_DRAIN,
  AIR_MAX,
  AIR_RECOVER,
  AIR_REFILL,
  BLOCKS,
  FLIP_ANIM,
  FLIP_EVERY,
  FLIP_PULSE,
  FLOAT_TIME,
  HEART_TOTAL,
  HOTBAR,
  MESSAGE_TIME,
  PICK_BARE,
  PICK_COST_BLOCK,
  PICK_COST_SHARD,
  PICK_MAX,
  PLACE_EVERY,
  PLAYER,
  SCORE,
  SHAKE_FLIP,
  SHAKE_HURT,
  SHARD,
  SHARD_MISSIONS,
  SHARD_TOTAL,
  SPAWN_X,
  START_STOCK,
  TILE,
  VIEW,
} from './config.js';
import { createPlayer } from './player.js';
import { createWorld } from './world.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_WON = 'won';
export const MODE_LOST = 'lost';

const MAX_PARTICLES = 260;

const SILENT_VOICE = { say() {}, toggle() { return true; }, muted: true, available: false };

/** What the isle says after each named shard, in mission order. */
const SHARD_LINES = [
  'First light. The isle remembers you.',
  "Skiff's edge. Two lights now.",
  'Lantern run. The sky is listening.',
  'Beneath Drift. You walk where no one walks.',
  'Crown ascent. The high air is thin.',
  'Sump below. Even the deep keeps a light.',
  'The last ember. Wake the beacon.',
];

export function createGame(random, audio, voice = SILENT_VOICE) {
  const world = createWorld(random);
  const player = createPlayer(world);
  const camera = { x: 0, y: 0 };

  /** The run's mutable state, in one object the painter can read without reaching further. */
  function freshRun(mode) {
    return {
      mode,
      hearts: HEART_TOTAL,
      shards: 0,
      shardsSpent: 0,
      missions: new Array(SHARD_TOTAL).fill(false),
      score: 0,
      time: 0,
      flips: 0,
      gravity: 1,
      slot: 0,
      stock: { ...START_STOCK },
      air: AIR_MAX,
      pick: PICK_MAX,
      voiceMuted: voice.muted,
      voiceAvailable: voice.available,
      message: '',
      messageTime: 0,
      mine: null,
      particles: [],
      floaters: [],
      flash: 0,
      placeClock: 0,
      flipClock: 0,
      flipPulse: 0,
      flipAnim: 0,
      shake: 0,
      beaconLit: false,
    };
  }

  const run = freshRun(MODE_TITLE);

  /** Ease the camera to the climber, never past the sky's edge. */
  function follow(rate) {
    const b = player.body;
    const wantX = (b.x + PLAYER.width / 2) * TILE - VIEW.width / 2;
    const wantY = (b.y + PLAYER.height / 2) * TILE - VIEW.height / 2;
    camera.x += (wantX - camera.x) * rate;
    camera.y += (wantY - camera.y) * rate;
    camera.x = Math.max(0, Math.min(world.width * TILE - VIEW.width, camera.x));
    camera.y = Math.max(0, Math.min(world.height * TILE - VIEW.height, camera.y));
  }

  function snapCamera() {
    follow(1);
  }

  function say(text, seconds = MESSAGE_TIME) {
    run.message = text;
    run.messageTime = seconds;
  }

  /** Clear a run in place. The sky stays; a restart after a finished climb grows a new one. */
  function reset() {
    Object.assign(run, freshRun(MODE_TITLE));
    player.spawn(SPAWN_X);
    snapCamera();
  }

  /**
   * Begin a climb: from the title, the sky already on screen is the one played; after a win or a
   * loss a brand new isle field is grown, so every restart really is a fresh sky.
   */
  function start(freshSky = false) {
    if (freshSky) world.generate();
    reset();
    run.mode = MODE_PLAY;
    say(`Mission 1 — ${SHARD_MISSIONS[0]} · gather all ${SHARD_TOTAL} shards`, 3.4);
  }

  /** The grid cell under a point of the screen. */
  function cellAt(px, py) {
    return { x: Math.floor((px + camera.x) / TILE), y: Math.floor((py + camera.y) / TILE) };
  }

  function spark(cx, cy, color, count = 8, speed = 5) {
    for (let i = 0; i < count && run.particles.length < MAX_PARTICLES; i += 1) {
      const angle = random() * Math.PI * 2;
      const force = (0.35 + random()) * speed;
      run.particles.push({
        x: cx + 0.5,
        y: cy + 0.5,
        vx: Math.cos(angle) * force,
        vy: Math.sin(angle) * force - 1.5,
        life: 0.35 + random() * 0.5,
        max: 0.85,
        color,
        size: 2 + random() * 4,
      });
    }
  }

  /** A word or number that drifts up from a cell. */
  function float(text, cx, cy, color = '#f4f7ff', size = 15) {
    run.floaters.push({ text, x: cx + 0.5, y: cy + 0.1, color, size, life: FLOAT_TIME, max: FLOAT_TIME });
  }

  function loseHeart(cause = 'void') {
    if (run.mode !== MODE_PLAY) return;
    run.hearts -= 1;
    run.flash = 0.55;
    run.mine = null;
    run.shake = SHAKE_HURT;
    audio.hurt();
    if (run.hearts <= 0) {
      run.mode = MODE_LOST;
      run.message = '';
      run.messageTime = 0;
      run.flipPulse = 0;
      return;
    }
    player.spawn(SPAWN_X);
    run.gravity = 1;
    run.flipClock = 0;
    run.flipPulse = 0;
    run.air = AIR_MAX;
    spark(SPAWN_X, player.body.y, '#ff9aa8', 12, 4);
    float('HEART LOST', SPAWN_X, player.body.y - 1, '#ff9aa8', 15);
    say(cause === 'air'
      ? `Out of air — the sky takes a heart (${run.hearts} left)`
      : `The void takes a heart — ${run.hearts} left`, 2.6);
    snapCamera();
  }

  function wakeBeacon() {
    if (run.mode !== MODE_PLAY) return;
    run.beaconLit = true;
    run.mode = MODE_WON;
    run.score += run.hearts * SCORE.heart;
    run.score += Math.max(0, SCORE.timeCap - Math.floor(run.time)) * SCORE.timeRate;
    run.score += run.flips * SCORE.flip;
    run.message = '';
    run.messageTime = 0;
    run.mine = null;
    run.shake = 0.4;
    float('BEACON LIT', world.state.beacon.x, world.state.beacon.top - 1, '#ffe9a6', 18);
    audio.win();
    voice.say('The beacon wakes. Upfall Isle is lit.');
  }

  function finishMine(cx, cy) {
    const shard = world.shardAt(cx, cy);
    const id = world.dig(cx, cy);
    if (id === AIR) return false;
    if (run.pick > 0) run.pick = Math.max(0, run.pick - (id === SHARD ? PICK_COST_SHARD : PICK_COST_BLOCK));
    if (id === SHARD) {
      run.shards += 1;
      run.score += SCORE.shard;
      if (shard && shard.mission >= 0) run.missions[shard.mission] = true;
      spark(cx, cy, '#ffe792', 16, 7);
      float(`+${SCORE.shard}`, cx, cy, '#ffe792', 18);
      audio.shard();
      if (shard) {
        const line = run.shards > SHARD_TOTAL
          ? 'A scattered shard returns.'
          : `${SHARD_MISSIONS[shard.mission]}. ${SHARD_LINES[shard.mission]}`;
        voice.say(line);
      }
      if (run.shards >= SHARD_TOTAL) wakeBeacon();
      else say(`Shard ${run.shards} of ${SHARD_TOTAL}`, 2.2);
      return true;
    }
    const block = BLOCKS[id];
    if (block.yields) run.stock[block.yields] = (run.stock[block.yields] ?? 0) + 1;
    run.score += SCORE.mine;
    spark(cx, cy, block.chip, 9, 4.5);
    float(`+${SCORE.mine}`, cx, cy, '#d9e8ff', 13);
    audio.breakBlock();
    if (run.pick === 0) say('Pick spent — bare hands are slow', 2.2);
    return true;
  }

  /** Hold the pick against the cell under a screen point. */
  function mineAt(dt, px, py) {
    const { x, y } = cellAt(px, py);
    const id = world.get(x, y);
    if (id === AIR || !BLOCKS[id].mine || !player.reaches(x, y)) {
      run.mine = null;
      return false;
    }
    if (!run.mine || run.mine.x !== x || run.mine.y !== y) {
      run.mine = { x, y, progress: 0, tick: 0 };
      audio.mine(0);
    }
    const slow = run.pick <= 0 ? PICK_BARE : 1;
    run.mine.progress += dt / (BLOCKS[id].hardness * slow);
    run.mine.tick -= dt;
    if (run.mine.tick <= 0) {
      spark(x + random() * 0.8, y + random() * 0.8, BLOCKS[id].chip, 1, 2.2);
      run.mine.tick = 0.17;
    }
    if (run.mine.progress >= 1) {
      finishMine(x, y);
      run.mine = null;
    }
    return true;
  }

  /** Set the chosen block in the cell under a screen point, if the pack has one there. */
  function placeAt(px, py) {
    const id = HOTBAR[run.slot];
    if ((run.stock[id] ?? 0) <= 0) {
      say(`No ${BLOCKS[id].name} left — mine some`, 1.4);
      return false;
    }
    const { x, y } = cellAt(px, py);
    if (!player.reaches(x, y) || player.overlaps(x, y)) return false;
    if (!world.place(x, y, id)) return false;
    run.stock[id] -= 1;
    run.score += SCORE.place;
    spark(x, y, BLOCKS[id].chip, 5, 3);
    float(`+${SCORE.place}`, x, y, '#c9f5d2', 12);
    audio.place();
    return true;
  }

  /** Turn gravity over, if a climb is running and the flip has cooled. */
  function flip() {
    if (run.mode !== MODE_PLAY || run.flipClock > 0) return false;
    player.flip();
    run.gravity = player.body.gravity;
    run.flips += 1;
    run.flipClock = FLIP_EVERY;
    run.flipAnim = FLIP_ANIM;
    run.flipPulse = FLIP_PULSE;
    run.shake = Math.max(run.shake, SHAKE_FLIP);
    audio.flip();
    spark(Math.floor(player.body.x), Math.floor(player.body.y), '#9fd8ff', 14, 5);
    const up = run.gravity < 0;
    float(up ? 'UP' : 'DOWN', player.body.x, player.body.y, up ? '#9fe3ff' : '#ffc98a', 16);
    say(up ? 'Falling up — the underside is your floor' : 'Gravity down — mind the fall', 1.6);
    return true;
  }

  /** Whether the repair offer is on screen and can be taken. */
  function canRepair() {
    return run.mode === MODE_PLAY && run.pick < PICK_MAX && run.shards > 0;
  }

  /** Spend a shard for a full pick; the light is scattered back into the sky. */
  function repairPick() {
    if (!canRepair()) return false;
    run.shards -= 1;
    run.shardsSpent += 1;
    run.pick = PICK_MAX;
    const spot = world.restoreShard({ x: player.body.x, y: player.body.y, w: PLAYER.width, h: PLAYER.height });
    audio.repair();
    spark(Math.floor(player.body.x), Math.floor(player.body.y), '#9fe8ff', 14, 4);
    float('PICK REPAIRED', player.body.x, player.body.y - 1, '#9fe8ff', 14);
    if (spot) {
      spark(spot.x, spot.y, '#ffe792', 12, 4);
      say('Pick repaired — the spent shard glimmers elsewhere', 2.8);
      voice.say('The shard scatters. A new light waits elsewhere.');
    } else {
      say('Pick repaired — the shard is gone', 2.4);
      voice.say('The pick holds. The shard is gone.');
    }
    return true;
  }

  /** Flip the spoken lines; returns the new muted state. */
  function toggleVoice() {
    run.voiceMuted = voice.toggle();
    run.voiceAvailable = Boolean(voice.available);
    say(run.voiceMuted ? 'Voice off' : 'Voice on', 1.2);
    return run.voiceMuted;
  }

  function ageEffects(dt) {
    for (let i = run.particles.length - 1; i >= 0; i -= 1) {
      const p = run.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        run.particles.splice(i, 1);
        continue;
      }
      p.vy += 20 * player.body.gravity * dt;
      p.vx *= 1 - dt * 1.4;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (let i = run.floaters.length - 1; i >= 0; i -= 1) {
      const f = run.floaters[i];
      f.life -= dt;
      if (f.life <= 0) {
        run.floaters.splice(i, 1);
        continue;
      }
      f.y -= 1.05 * dt;
    }
  }

  function step(dt, controls) {
    if (run.mode === MODE_PAUSED) return;
    if (run.mode !== MODE_PLAY) {
      ageEffects(dt);
      return;
    }
    run.time += dt;
    run.flipClock = Math.max(0, run.flipClock - dt);
    run.placeClock = Math.max(0, run.placeClock - dt);
    run.flash = Math.max(0, run.flash - dt);
    run.flipPulse = Math.max(0, run.flipPulse - dt);
    run.flipAnim = Math.max(0, run.flipAnim - dt);
    run.shake = Math.max(0, run.shake - dt);
    if (run.messageTime > 0) run.messageTime = Math.max(0, run.messageTime - dt);

    if (controls.flip) flip();
    if (controls.slot >= 0) run.slot = controls.slot;

    const events = player.update(dt, controls.move, controls.jump);
    if (events.jumped) audio.jump();
    if (events.landed && events.impact > 9) {
      run.shake = Math.max(run.shake, Math.min(0.22, events.impact * 0.012));
      spark(Math.floor(player.body.x), Math.floor(player.body.y + PLAYER.height), '#c8d6f2', 4, 2);
      audio.land();
    }
    if (events.voidSide) {
      loseHeart('void');
    } else if (run.mode === MODE_PLAY) {
      if (player.body.onGround) run.air = Math.min(AIR_MAX, run.air + AIR_REFILL * dt);
      else run.air = Math.max(0, run.air - AIR_DRAIN * dt);
      if (run.air <= 0) {
        run.air = AIR_RECOVER;
        loseHeart('air');
      }
    }

    if (run.mode === MODE_PLAY) {
      if (controls.dig) mineAt(dt, controls.mouse.x, controls.mouse.y);
      else run.mine = null;
      if (controls.place && run.placeClock <= 0) {
        run.placeClock = placeAt(controls.mouse.x, controls.mouse.y) ? PLACE_EVERY : 0.1;
      }
      run.gravity = player.body.gravity;
      follow(0.14);
    }
    ageEffects(dt);
  }

  reset();
  return {
    world,
    player,
    run,
    camera,
    reset,
    start,
    step,
    flip,
    loseHeart,
    finishMine,
    mineAt,
    placeAt,
    cellAt,
    follow,
    snapCamera,
    say,
    spark,
    float,
    canRepair,
    repairPick,
    toggleVoice,
  };
}
