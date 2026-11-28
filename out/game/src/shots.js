// The scenes behind ?shot=title|world|mine|flip|hud|fall|win. Each one starts from a cleared run
// on the seed's sky, then either plays the real rules forward (walking, hanging under an isle,
// mining) or sets the run's counters, so one seed always yields one frame at a fixed clock.
// Coordinates are tiles, or 1024x640 view pixels where a point is wanted.
import {
  AIR,
  AIR_MAX,
  ISLANDS,
  PICK_MAX,
  PLAYER,
  SHARD_MISSIONS,
  SHARD_TOTAL,
  SPAWN_X,
  STEP,
  TILE,
  VIEW,
} from './config.js';
import { MODE_LOST, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';

/** Let the real simulation run for `seconds` with the given controls held. */
function play(game, seconds, controls = {}) {
  for (let t = 0; t < seconds; t += STEP) {
    game.step(STEP, {
      move: 0,
      jump: false,
      slot: -1,
      dig: false,
      place: false,
      flip: false,
      mouse: { x: VIEW.width / 2, y: VIEW.height / 2 },
      ...controls,
    });
  }
}

/** The screen point in the middle of a cell. */
function centreOf(game, cx, cy) {
  return {
    x: cx * TILE - game.camera.x + TILE / 2,
    y: cy * TILE - game.camera.y + TILE / 2,
  };
}

function put(game, cx, cy) {
  const point = centreOf(game, cx, cy);
  return game.placeAt(point.x, point.y);
}

/** Centre the camera on a tile, kept inside the sky. */
function look(game, cx, cy) {
  const maxX = game.world.width * TILE - VIEW.width;
  const maxY = game.world.height * TILE - VIEW.height;
  game.camera.x = Math.max(0, Math.min(maxX, cx * TILE - VIEW.width / 2));
  game.camera.y = Math.max(0, Math.min(maxY, cy * TILE - VIEW.height / 2));
}

/** Set the run's visible counters; the scene only needs the frame, not a played history. */
function dress(game, options = {}) {
  const {
    hearts = 3,
    shards = 0,
    score = 0,
    time = 0,
    flips = 0,
    pick = PICK_MAX,
    air = AIR_MAX,
    missions = 0,
    spent = 0,
    message = '',
    messageTime = 0,
    slot = 0,
  } = options;
  game.run.mode = MODE_PLAY;
  game.run.hearts = hearts;
  game.run.shards = shards;
  game.run.score = score;
  game.run.time = time;
  game.run.flips = flips;
  game.run.pick = pick;
  game.run.air = air;
  game.run.shardsSpent = spent;
  game.run.slot = slot;
  game.run.missions.fill(false);
  for (let i = 0; i < Math.min(missions, SHARD_TOTAL); i += 1) game.run.missions[i] = true;
  game.run.message = message;
  game.run.messageTime = messageTime;
}

/** A little worked platform on the Hearth, shared by the world, mine and hud scenes. */
function raisePlatform(game) {
  const base = game.world.state.spawn.top;
  const lay = (slot, cx, cy) => {
    game.run.slot = slot;
    put(game, cx, cy);
  };
  lay(0, 49, base - 1);
  lay(1, 50, base - 1);
  lay(2, 50, base - 2);
  lay(3, 51, base - 2);
  game.run.slot = 0;
  return base;
}

/** Drop the climber under an isle with gravity already up, and let it settle on the underside. */
function settleUnder(game, islandIndex, offset) {
  const isle = ISLANDS[islandIndex];
  const x = Math.round(isle.x + offset);
  const row = game.world.islandRow(islandIndex, x, 'bottom');
  const bottom = row ? row.y : game.world.bottomAt(x);
  const body = game.player.body;
  body.x = x + 0.5 - PLAYER.width / 2;
  body.y = bottom + 3.5;
  body.vx = 0;
  body.vy = 0;
  body.gravity = -1;
  game.run.gravity = -1;
  play(game, 1.6);
  return { x, bottom, body };
}

/** A clear cell just below the climber, for the placement ghost. */
function placeTargetUnder(game) {
  const body = game.player.body;
  for (let dy = 1; dy <= 3; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      const tx = Math.round(body.x) + dx;
      const ty = Math.floor(body.y) + dy;
      if (game.world.get(tx, ty) === AIR && game.player.reaches(tx, ty) && !game.player.overlaps(tx, ty)) {
        return { x: tx, y: ty };
      }
    }
  }
  return { x: Math.round(body.x) + 1, y: Math.floor(body.y) + 2 };
}

export function stageShot(name, game) {
  game.reset();
  let best = 2480;
  const fallback = name === 'start' ? 'world' : name === 'play' ? 'flip' : name === 'end' ? 'fall' : 'title';
  const scene = ['title', 'world', 'mine', 'flip', 'hud', 'fall', 'win'].includes(name) ? name : fallback;

  if (scene === 'title') {
    game.run.mode = MODE_TITLE;
    look(game, 44, 55);
    return { best, mouse: { x: VIEW.width / 2, y: VIEW.height / 2 }, time: 6.2 };
  }

  game.run.mode = MODE_PLAY;

  if (scene === 'world') {
    game.player.spawn(SPAWN_X);
    look(game, 44, 56);
    dress(game, {
      shards: 3,
      missions: 3,
      score: 720,
      time: 64,
      flips: 2,
      pick: 84,
      air: 86,
      slot: 2,
      message: `Mission 4 — ${SHARD_MISSIONS[3]}`,
      messageTime: 3.2,
    });
    raisePlatform(game);
    game.player.body.facing = 1;
    look(game, 44, 56);
    return { best, mouse: centreOf(game, 50, game.world.state.spawn.top - 3), time: 8.4 };
  }

  if (scene === 'mine') {
    game.player.spawn(SPAWN_X);
    look(game, 44, 57);
    const base = raisePlatform(game);
    dress(game, {
      shards: 2,
      missions: 2,
      score: 640,
      time: 88,
      flips: 1,
      pick: 58,
      air: 74,
      slot: 0,
      message: `Mission 3 — ${SHARD_MISSIONS[2]}`,
      messageTime: 3.2,
    });
    // One block already opened to the left, and the pick mid-swing on the next.
    game.finishMine(44, base);
    game.spark(44, base, '#8fd67c', 12, 4.5);
    game.run.mine = { x: 45, y: base, progress: 0.62, tick: 0 };
    game.spark(45, base, '#8fd67c', 4, 3);
    game.float('+5', 44, base - 0.2, '#d9e8ff', 13);
    game.player.body.facing = 1;
    look(game, 44, 57);
    return { best, mouse: centreOf(game, 48, base - 1), time: 9.4 };
  }

  if (scene === 'flip') {
    const { x, body } = settleUnder(game, 3, 5);
    dress(game, {
      hearts: 2,
      shards: 3,
      missions: 3,
      score: 980,
      time: 132,
      flips: 3,
      pick: 66,
      air: 44,
      slot: 3,
      message: 'Falling up — the underside is your floor',
      messageTime: 3.2,
    });
    body.gravity = -1;
    game.run.gravity = -1;
    game.run.flipPulse = 0.42;
    game.run.flipAnim = 0;
    game.run.mine = null;
    game.player.body.facing = -1;
    const shard = game.world.state.shards.find((s) => s.mission === 3);
    if (shard) game.spark(shard.x, shard.y, '#ffe792', 12, 4);
    const target = placeTargetUnder(game);
    // Frame a little above the climber so the shard pocket on the isle's underside stays clear of
    // the message ribbon and reads at a glance.
    look(game, body.x + PLAYER.width / 2, body.y + PLAYER.height / 2 - 2.4);
    void x;
    return { best, mouse: centreOf(game, target.x, target.y), time: 12.5 };
  }

  if (scene === 'hud') {
    game.player.spawn(SPAWN_X);
    look(game, 44, 57);
    const base = raisePlatform(game);
    dress(game, {
      hearts: 2,
      shards: 5,
      missions: 5,
      score: 1675,
      time: 148,
      flips: 4,
      pick: 22,
      air: 32,
      slot: 2,
      message: `Mission 6 — ${SHARD_MISSIONS[5]}`,
      messageTime: 4,
    });
    game.run.mine = { x: 45, y: base, progress: 0.38, tick: 0 };
    game.spark(45, base, '#8fd67c', 4, 3);
    game.player.body.facing = 1;
    look(game, 44, 57);
    return { best, mouse: centreOf(game, 48, base - 2), time: 14.5 };
  }

  if (scene === 'win') {
    dress(game, {
      hearts: 2,
      shards: SHARD_TOTAL,
      missions: SHARD_TOTAL,
      score: 2818,
      time: 204,
      flips: 9,
      pick: 78,
      air: 61,
      spent: 1,
      slot: 0,
    });
    game.run.mode = MODE_WON;
    game.run.beaconLit = true;
    game.run.shake = 0;
    game.player.body.gravity = 1;
    game.run.gravity = 1;
    look(game, 42, 54);
    return { best, mouse: { x: VIEW.width / 2, y: VIEW.height / 2 }, time: 22.6 };
  }

  // fall: the loss screen, with the sky still visible behind it.
  game.player.spawn(SPAWN_X);
  dress(game, {
    hearts: 0,
    shards: 3,
    missions: 3,
    score: 940,
    time: 214,
    flips: 5,
    pick: 12,
    air: 0,
    slot: 1,
  });
  game.run.mode = MODE_LOST;
  game.run.beaconLit = false;
  look(game, 42, 56);
  best = Math.max(best, game.run.score);
  return { best, mouse: { x: VIEW.width / 2, y: VIEW.height / 2 }, time: 18.4 };
}
