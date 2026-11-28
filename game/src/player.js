// The climber: an axis-aligned box moved through the grid one axis at a time, stopped by solid
// cells. Gravity has a sign (1 is down, -1 is up), and a jump always pushes away from the surface
// underfoot, so an upside-down climber hops off its ceiling. Walking over a one-tile lip needs no
// jump, and a short coyote window keeps a jump alive just past a ledge. Leaving the sky at either
// end is the void.
import { COYOTE_TIME, FLIP_BOOST, JUMP_CUT, PLAYER, WORLD } from './config.js';

export function createPlayer(world) {
  const body = { x: 0, y: 0, vx: 0, vy: 0, onGround: false, facing: 1, gravity: 1 };
  let coyote = 0;
  let jumpHeld = false;
  let rising = 0;

  function spawn(column) {
    body.x = column + 0.5 - PLAYER.width / 2;
    body.y = world.spawnTop(column) - PLAYER.height - 0.01;
    body.vx = 0;
    body.vy = 0;
    body.gravity = 1;
    body.onGround = true;
    coyote = 0;
    jumpHeld = false;
    rising = 0;
  }

  function blocked(x, y) {
    const left = Math.floor(x);
    const right = Math.floor(x + PLAYER.width - 1e-4);
    const top = Math.floor(y);
    const bottom = Math.floor(y + PLAYER.height - 1e-4);
    for (let cy = top; cy <= bottom; cy += 1) {
      for (let cx = left; cx <= right; cx += 1) if (world.solid(cx, cy)) return true;
    }
    return false;
  }

  /** Turn which way is down, shoving the body gently toward its new floor. */
  function flip() {
    body.gravity *= -1;
    body.vy = body.gravity * FLIP_BOOST;
    body.onGround = false;
    coyote = 0;
    rising = 0;
  }

  /**
   * One step. Returns the events the rules care about: a jump started, a landing and its impact,
   * and which side of the sky (if either) the body left through.
   */
  function update(dt, move, jump) {
    body.vx = move * PLAYER.speed;
    if (move !== 0) body.facing = move;
    coyote = body.onGround ? COYOTE_TIME : Math.max(0, coyote - dt);

    let jumped = false;
    if (jump && (body.onGround || coyote > 0) && !jumpHeld) {
      body.vy = -PLAYER.jump * body.gravity;
      body.onGround = false;
      coyote = 0;
      jumpHeld = true;
      rising = 0.18;
      jumped = true;
    }
    if (!jump) {
      jumpHeld = false;
      if (rising > 0 && body.vy * body.gravity < 0) {
        body.vy *= JUMP_CUT;
        rising = 0;
      }
    }
    rising = Math.max(0, rising - dt);

    body.vy += PLAYER.gravity * body.gravity * dt;
    body.vy = Math.max(-PLAYER.maxFall, Math.min(PLAYER.maxFall, body.vy));

    // Sideways first, stepping over a lip when the body is on a floor.
    const nx = body.x + body.vx * dt;
    if (!blocked(nx, body.y)) {
      body.x = nx;
    } else if (body.onGround) {
      const lifted = body.y - body.gravity * PLAYER.step;
      if (!blocked(nx, lifted)) {
        body.x = nx;
        body.y = lifted;
        body.vy = 0;
      } else {
        body.vx = 0;
      }
    } else {
      body.vx = 0;
    }

    // Then along gravity: land on the face it pulls toward, or bump the opposite one.
    const drop = body.vy;
    const ny = body.y + body.vy * dt;
    body.onGround = false;
    let landed = false;
    if (!blocked(body.x, ny)) {
      body.y = ny;
    } else if (body.vy * body.gravity > 0) {
      body.y = body.gravity > 0
        ? Math.floor(ny + PLAYER.height) - PLAYER.height - 0.001
        : Math.floor(ny) + 1;
      body.vy = 0;
      body.onGround = true;
      landed = true;
    } else {
      body.y = body.gravity > 0
        ? Math.floor(ny) + 1
        : Math.floor(ny + PLAYER.height) - PLAYER.height - 0.001;
      body.vy = 0;
    }

    // A block left inside the box: slide out toward the nearest free face, in one move rather
    // than a nudge per frame that could push the body through an isle.
    if (blocked(body.x, body.y)) {
      let freed = false;
      for (let d = 0.2; d <= 4 && !freed; d += 0.2) {
        if (!blocked(body.x, body.y - d)) {
          body.y -= d;
          freed = true;
        } else if (!blocked(body.x, body.y + d)) {
          body.y += d;
          freed = true;
        }
      }
      if (freed) body.vy = 0;
    }

    if (body.y > WORLD.height + 0.5) return { voidSide: 'down', jumped, landed, impact: Math.abs(drop) };
    if (body.y + PLAYER.height < -0.5) return { voidSide: 'up', jumped, landed, impact: Math.abs(drop) };
    return { voidSide: null, jumped, landed, impact: Math.abs(drop) };
  }

  /** Whether a block is close enough to the middle of the body to work on. */
  function reaches(cx, cy) {
    const mx = body.x + PLAYER.width / 2;
    const my = body.y + PLAYER.height / 2;
    return Math.hypot(cx + 0.5 - mx, cy + 0.5 - my) <= PLAYER.reach;
  }

  /** Whether a block would overlap the body (never place inside yourself). */
  function overlaps(cx, cy) {
    return cx + 1 > body.x && cx < body.x + PLAYER.width && cy + 1 > body.y && cy < body.y + PLAYER.height;
  }

  return { body, spawn, update, flip, reaches, overlaps, blocked };
}
