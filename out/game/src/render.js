// The painter. Draws the dusk sky (gradient, aurora, ringed moon, stars, far isles, clouds), the
// block tiles with their own hand-built textures, the beacon beam, the climber (upside down when
// gravity is), chips and floating words, the dense HUD (hearts, shard pips, air, pick, mission,
// height or depth, timer, score, hotbar, gravity, voice) and the title, pause, win/debrief and lost
// screens. Every shape is canvas geometry: no image is loaded and nothing is fetched.
import {
  AIR,
  AIR_MAX,
  BEACON,
  BEACON_X,
  BLOCKS,
  BLOOM,
  CLOUDSTONE,
  FLIP_ANIM,
  FLIP_EVERY,
  FLIP_PULSE,
  HEART_TOTAL,
  HOTBAR,
  PEAT,
  PICK_LOW,
  PICK_MAX,
  PLAYER,
  SCORE,
  SHALE,
  SHARD,
  SHARD_MISSIONS,
  SHARD_TOTAL,
  TILE,
  UI,
  VIEW,
} from './config.js';
import { MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';

const FONT = '"DejaVu Sans", "Segoe UI", system-ui, sans-serif';
const GREEN = '#9ce089';
const GOLD = '#ffd15c';
const ICE = '#9fe3ff';
const ROSE = '#ff9aa8';

/** mm:ss for the HUD clock and the debrief. */
export function formatTime(seconds) {
  const whole = Math.floor(seconds);
  return `${String(Math.floor(whole / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}`;
}

/** A stable per-cell hash so each block keeps the same speckles frame after frame. */
function speckle(x, y) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function rounded(g, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + radius, y);
  g.arcTo(x + w, y, x + w, y + h, radius);
  g.arcTo(x + w, y + h, x, y + h, radius);
  g.arcTo(x, y + h, x, y, radius);
  g.arcTo(x, y, x + w, y, radius);
  g.closePath();
}

function heartShape(g, cx, cy, size) {
  const s = size / 2;
  g.beginPath();
  g.moveTo(cx, cy + s * 0.75);
  g.bezierCurveTo(cx - s * 1.45, cy - s * 0.15, cx - s * 0.75, cy - s * 1.2, cx, cy - s * 0.45);
  g.bezierCurveTo(cx + s * 0.75, cy - s * 1.2, cx + s * 1.45, cy - s * 0.15, cx, cy + s * 0.75);
  g.closePath();
}

function gemShape(g, cx, cy, size) {
  const s = size / 2;
  g.beginPath();
  g.moveTo(cx, cy - s);
  g.lineTo(cx + s * 0.72, cy);
  g.lineTo(cx, cy + s);
  g.lineTo(cx - s * 0.72, cy);
  g.closePath();
}

function meter(g, x, y, w, h, fraction, color, track = 'rgba(255,255,255,0.12)') {
  g.fillStyle = track;
  rounded(g, x, y, w, h, h / 2);
  g.fill();
  const filled = Math.max(0, Math.min(1, fraction));
  if (filled > 0) {
    g.fillStyle = color;
    rounded(g, x, y, Math.max(3, w * filled), h, h / 2);
    g.fill();
  }
}

/** The letter for a debrief, with shards spent on repairs counting against the climb. */
function letterGrade(run) {
  const net = run.score - run.shardsSpent * 200;
  if (net >= 3200) return 'S';
  if (net >= 2500) return 'A';
  if (net >= 1800) return 'B';
  if (net >= 1200) return 'C';
  return 'D';
}

function gradeInk(grade) {
  if (grade === 'S') return '#ffe08a';
  if (grade === 'A') return '#9ce089';
  if (grade === 'B') return '#9fd8ff';
  if (grade === 'C') return '#c4a5ff';
  return '#ff9aa8';
}

/** The star sheet, fixed once; the sky scrolls it with parallax. */
const STARS = (() => {
  let seed = 0x51f15e;
  const roll = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return Array.from({ length: 150 }, () => ({
    x: roll() * VIEW.width,
    y: roll() * VIEW.height,
    r: 0.6 + roll() * 1.7,
    phase: roll() * Math.PI * 2,
    warm: roll() > 0.72,
  }));
})();

/** A handful of soft clouds on a wide, slow loop. */
const CLOUDS = (() => {
  let seed = 0x2a7b3c;
  const roll = () => {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    return seed / 4294967296;
  };
  return Array.from({ length: 7 }, () => ({
    x: roll() * 2400,
    y: roll() * 1100,
    w: 190 + roll() * 320,
    h: 26 + roll() * 34,
  }));
})();

/** The two-cell shiver of a block while the pick is working on it. */
function shiver(mine, t, x, y) {
  if (!mine || mine.x !== x || mine.y !== y) return { x: 0, y: 0 };
  const amp = 0.7 + mine.progress * 2.2;
  return { x: Math.sin(t * 61 + x * 2.1) * amp, y: Math.cos(t * 47 + y * 1.7) * amp * 0.7 };
}

export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const g = canvas.getContext('2d');

  const skyGradient = g.createLinearGradient(0, 0, 0, VIEW.height);
  skyGradient.addColorStop(0, '#070a1c');
  skyGradient.addColorStop(0.42, '#182347');
  skyGradient.addColorStop(0.72, '#2c3f66');
  skyGradient.addColorStop(1, '#584f74');

  function paintSky(game, t) {
    g.fillStyle = skyGradient;
    g.fillRect(0, 0, VIEW.width, VIEW.height);

    // A slow aurora, three soft blooms behind the isles.
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i += 1) {
      const ax = ((i * 470 - game.camera.x * 0.08) % 1700 + 1700) % 1700 - 220;
      const ay = 120 + i * 96 + Math.sin(t * 0.18 + i) * 18;
      const bloom = g.createRadialGradient(ax, ay, 0, ax, ay, 330);
      bloom.addColorStop(0, i === 1 ? 'rgba(96,220,190,0.13)' : 'rgba(120,150,255,0.11)');
      bloom.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = bloom;
      g.fillRect(ax - 330, ay - 330, 660, 660);
    }
    g.restore();

    // The ringed moon, the isles' one fixed point.
    g.save();
    const moonX = 828 - game.camera.x * 0.018;
    const moonY = 136 - game.camera.y * 0.012;
    g.translate(moonX, moonY);
    g.rotate(-0.28);
    g.strokeStyle = 'rgba(190,214,255,0.13)';
    g.lineWidth = 5;
    g.beginPath();
    g.ellipse(0, 0, 76, 20, 0, 0, Math.PI * 2);
    g.stroke();
    const moon = g.createRadialGradient(-8, -8, 2, 0, 0, 46);
    moon.addColorStop(0, 'rgba(230,238,255,0.20)');
    moon.addColorStop(1, 'rgba(150,180,240,0.05)');
    g.fillStyle = moon;
    g.beginPath();
    g.arc(0, 0, 44, 0, Math.PI * 2);
    g.fill();
    g.restore();

    g.save();
    STARS.forEach((star) => {
      const x = ((star.x - game.camera.x * 0.06) % VIEW.width + VIEW.width) % VIEW.width;
      const y = ((star.y - game.camera.y * 0.04) % VIEW.height + VIEW.height) % VIEW.height;
      const twinkle = 0.55 + 0.45 * Math.sin(t * 1.4 + star.phase);
      g.globalAlpha = 0.35 + twinkle * 0.5;
      g.fillStyle = star.warm ? '#ffe3b0' : '#cfe2ff';
      g.fillRect(x, y, star.r, star.r);
    });
    g.restore();

    // Far isles: two layers of dark silhouettes at different parallax depths.
    g.save();
    [[0.22, '#131c38', 0.85], [0.4, '#1b2746', 0.6]].forEach(([depth, color, scale]) => {
      g.fillStyle = color;
      const offsetX = game.camera.x * depth;
      const offsetY = game.camera.y * depth;
      for (let i = -1; i < 5; i += 1) {
        const cx = i * 430 - (offsetX % 430) + 120;
        const cy = 210 + ((i * 137) % 190) - offsetY * 0.35;
        const w = (180 + ((i + 3) * 57) % 170) * scale;
        const h = 30 * scale;
        g.beginPath();
        g.moveTo(cx - w / 2, cy);
        g.quadraticCurveTo(cx, cy - h * 1.5, cx + w / 2, cy);
        g.quadraticCurveTo(cx, cy + h, cx - w / 2, cy);
        g.fill();
      }
    });
    g.restore();

    g.save();
    CLOUDS.forEach((cloud) => {
      const x = ((cloud.x - game.camera.x * 0.28) % 2600 + 2600) % 2600 - 300;
      const y = cloud.y - game.camera.y * 0.18;
      if (y < -120 || y > VIEW.height + 120) return;
      g.fillStyle = 'rgba(180,204,240,0.10)';
      g.beginPath();
      g.ellipse(x, y, cloud.w / 2, cloud.h / 2, 0, 0, Math.PI * 2);
      g.ellipse(x + cloud.w * 0.24, y + 6, cloud.w / 3.2, cloud.h / 2.6, 0, 0, Math.PI * 2);
      g.fill();
    });
    g.restore();
  }

  /** One block face, with its own texture and the lips that separate it from its neighbours. */
  function paintBlock(id, x, y, px, py, t, lit, edges = { above: false, below: false }) {
    const block = BLOCKS[id];
    const a = speckle(x, y);
    const b = speckle(x + 91, y - 17);

    if (id === SHARD) {
      const pulse = 0.75 + Math.sin(t * 3 + a * 6) * 0.25;
      g.save();
      g.globalCompositeOperation = 'lighter';
      const halo = g.createRadialGradient(px + TILE / 2, py + TILE / 2, 2, px + TILE / 2, py + TILE / 2, TILE * 1.05);
      halo.addColorStop(0, `rgba(255,222,120,${0.48 * pulse})`);
      halo.addColorStop(1, 'rgba(255,200,80,0)');
      g.fillStyle = halo;
      g.fillRect(px - TILE, py - TILE, TILE * 3, TILE * 3);
      g.restore();
      g.fillStyle = '#8a5f1f';
      g.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
      g.save();
      g.translate(px + TILE / 2, py + TILE / 2);
      g.rotate(Math.sin(t * 0.6 + a) * 0.08);
      gemShape(g, 0, 0, TILE * 0.72);
      g.fillStyle = '#ffd15c';
      g.fill();
      gemShape(g, -3, -3, TILE * 0.4);
      g.fillStyle = '#fff6c9';
      g.fill();
      g.restore();
      g.fillStyle = 'rgba(255,255,255,0.8)';
      g.fillRect(px + TILE * 0.64, py + TILE * 0.2, 3, 3);
      g.fillRect(px + TILE * 0.28, py + TILE * 0.66, 2, 2);
      return;
    }

    if (id === BEACON) {
      if (lit) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        const halo = g.createRadialGradient(px + TILE / 2, py + TILE / 2, 2, px + TILE / 2, py + TILE / 2, TILE * 1.6);
        halo.addColorStop(0, 'rgba(255,230,150,0.42)');
        halo.addColorStop(1, 'rgba(255,220,120,0)');
        g.fillStyle = halo;
        g.fillRect(px - TILE, py - TILE, TILE * 3, TILE * 3);
        g.restore();
      }
      g.fillStyle = block.dark;
      g.fillRect(px, py, TILE, TILE);
      g.fillStyle = block.base;
      g.fillRect(px + 3, py + 2, TILE - 6, TILE - 4);
      g.fillStyle = block.light;
      g.fillRect(px + 3, py + 2, 4, TILE - 4);
      g.fillStyle = lit ? '#ffe9a6' : '#7a72a4';
      g.fillRect(px + TILE / 2 - 4, py + 5, 8, TILE - 10);
      g.strokeStyle = lit ? 'rgba(255,236,170,0.9)' : 'rgba(30,26,48,0.55)';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(px + TILE / 2, py + TILE / 2, 7, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = lit ? 'rgba(255,248,210,0.85)' : 'rgba(160,150,200,0.35)';
      g.fillRect(px + 7, py + 8, 3, 3);
      g.fillRect(px + TILE - 10, py + TILE - 11, 3, 3);
      return;
    }

    g.fillStyle = block.base;
    g.fillRect(px, py, TILE, TILE);

    if (id === BLOOM) {
      g.fillStyle = block.light;
      g.fillRect(px, py, TILE, 7);
      g.fillStyle = 'rgba(255,255,255,0.16)';
      g.fillRect(px + 2, py + 2, TILE * 0.4, 2);
      g.fillStyle = block.dark;
      const tufts = 3 + Math.floor(a * 3);
      for (let i = 0; i < tufts; i += 1) {
        g.fillRect(px + 3 + ((i * 9 + b * 8) % (TILE - 8)), py - 2, 2, 4);
      }
      for (let i = 0; i < 4; i += 1) {
        g.fillRect(px + 4 + ((i * 47 + a * 31) % (TILE - 9)), py + 9 + ((i * 31 + b * 47) % (TILE - 15)), 2, 2);
      }
    } else if (id === PEAT) {
      g.fillStyle = block.light;
      g.fillRect(px, py, TILE, 3);
      g.fillStyle = 'rgba(60,32,18,0.35)';
      g.fillRect(px, py + 9 + Math.floor(a * 6), TILE, 2);
      g.fillRect(px, py + 21 + Math.floor(b * 5), TILE, 2);
      g.fillStyle = block.dark;
      for (let i = 0; i < 5; i += 1) {
        g.fillRect(px + 3 + ((i * 37 + a * 23) % (TILE - 7)), py + 5 + ((i * 29 + b * 41) % (TILE - 8)), 2, 3);
      }
      if (a > 0.7) g.fillRect(px + TILE - 9, py + 13, 4, 3);
    } else if (id === SHALE) {
      g.fillStyle = block.light;
      g.fillRect(px, py, TILE, 4);
      g.fillStyle = 'rgba(20,22,34,0.28)';
      g.fillRect(px + 2, py + TILE * 0.45, TILE - 4, 2);
      g.fillRect(px, py + TILE * 0.72, TILE, 2);
      g.strokeStyle = 'rgba(28,30,46,0.45)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(px + 4 + a * 8, py + 6);
      g.lineTo(px + 12 + b * 10, py + 14);
      g.lineTo(px + 8 + a * 12, py + 23);
      g.stroke();
      g.fillStyle = 'rgba(180,186,214,0.25)';
      g.fillRect(px + 5, py + 7, 5, 2);
    } else if (id === CLOUDSTONE) {
      g.fillStyle = block.light;
      g.fillRect(px, py, TILE, TILE);
      g.fillStyle = block.base;
      g.beginPath();
      g.moveTo(px, py + 9);
      g.lineTo(px + 14, py);
      g.lineTo(px + 16, py + 15);
      g.lineTo(px + 4, py + 21);
      g.closePath();
      g.fill();
      g.beginPath();
      g.moveTo(px + TILE, py + 12);
      g.lineTo(px + 20, py + 18);
      g.lineTo(px + TILE, py + TILE);
      g.closePath();
      g.fill();
      g.fillStyle = block.dark;
      g.fillRect(px + 18, py + 24, 5, 3);
      g.fillRect(px + 6, py + 28, 4, 2);
      g.fillStyle = 'rgba(255,255,255,0.55)';
      g.fillRect(px + 6, py + 3, 6, 3);
    }

    // A lit top lip when the face above is open, and a shadowed under-lip below.
    if (!edges.above) {
      g.fillStyle = 'rgba(255,255,255,0.12)';
      g.fillRect(px, py, TILE, 1);
    }
    if (!edges.below) {
      g.fillStyle = 'rgba(8,10,20,0.24)';
      g.fillRect(px, py + TILE - 2, TILE, 2);
    }
    g.fillStyle = 'rgba(255,255,255,0.045)';
    g.fillRect(px + 1, py + 1, 1, TILE - 2);
  }

  function paintWorld(game, t) {
    const { world, camera } = game;
    const lit = game.run.shards >= SHARD_TOTAL;
    const mine = game.run.mine;
    const fromX = Math.max(0, Math.floor(camera.x / TILE) - 1);
    const fromY = Math.max(0, Math.floor(camera.y / TILE) - 1);
    const toX = Math.min(world.width - 1, Math.ceil((camera.x + VIEW.width) / TILE));
    const toY = Math.min(world.height - 1, Math.ceil((camera.y + VIEW.height) / TILE));
    for (let y = fromY; y <= toY; y += 1) {
      for (let x = fromX; x <= toX; x += 1) {
        const id = world.get(x, y);
        if (id === AIR) continue;
        const nudge = shiver(mine, t, x, y);
        paintBlock(
          id,
          x,
          y,
          Math.round(x * TILE - camera.x + nudge.x),
          Math.round(y * TILE - camera.y + nudge.y),
          t,
          lit,
          { above: world.solid(x, y - 1), below: world.solid(x, y + 1) },
        );
      }
    }
  }

  /** The beacon's column of light: a faint thread while unlit, a broad beam once woken. */
  function paintBeam(game, t) {
    const top = game.world.state.beacon.top;
    if (!Number.isFinite(top)) return;
    const px = BEACON_X * TILE - game.camera.x + TILE / 2;
    const py = top * TILE - game.camera.y;
    if (!game.run.beaconLit) {
      g.save();
      g.globalAlpha = 0.22 + Math.sin(t * 1.7) * 0.05;
      g.strokeStyle = 'rgba(200,180,255,0.7)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(px, py - 2);
      g.lineTo(px, py - 58);
      g.stroke();
      g.restore();
      return;
    }
    const pulse = 0.7 + Math.sin(t * 2.2) * 0.3;
    g.save();
    g.globalCompositeOperation = 'lighter';
    const beam = g.createLinearGradient(0, py, 0, py - 520);
    beam.addColorStop(0, `rgba(255,232,150,${0.58 * pulse})`);
    beam.addColorStop(1, 'rgba(255,220,120,0)');
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(px - 14, py);
    g.lineTo(px - 66, py - 520);
    g.lineTo(px + 66, py - 520);
    g.lineTo(px + 14, py);
    g.closePath();
    g.fill();
    const core = g.createLinearGradient(0, py, 0, py - 300);
    core.addColorStop(0, `rgba(255,250,220,${0.75 * pulse})`);
    core.addColorStop(1, 'rgba(255,240,180,0)');
    g.fillStyle = core;
    g.beginPath();
    g.moveTo(px - 5, py);
    g.lineTo(px - 18, py - 300);
    g.lineTo(px + 18, py - 300);
    g.lineTo(px + 5, py);
    g.closePath();
    g.fill();
    for (let i = 0; i < 5; i += 1) {
      const moteY = py - 40 - ((t * 26 + i * 74) % 300);
      const moteX = px + Math.sin(t * 0.9 + i * 2) * (8 + i * 3);
      g.fillStyle = `rgba(255,244,190,${0.4 * pulse})`;
      g.fillRect(moteX, moteY, 3, 3);
    }
    g.restore();
  }

  function paintClimber(game, t) {
    const { run } = game;
    const body = game.player.body;
    const cx = (body.x + PLAYER.width / 2) * TILE - game.camera.x;
    const cy = (body.y + PLAYER.height / 2) * TILE - game.camera.y;
    const w = PLAYER.width * TILE;
    const h = PLAYER.height * TILE;
    const walking = body.onGround && Math.abs(body.vx) > 0.2;
    const stride = walking ? Math.sin(t * 16) : 0;
    const bob = walking ? Math.abs(stride) * 1.6 : Math.sin(t * 2.2) * 0.7;
    // Roll the sprite through the old orientation into the new one.
    const roll = run.flipAnim > 0 ? 1 - run.flipAnim / FLIP_ANIM : 1;
    const squash = (body.gravity < 0 ? 1 : -1) * Math.cos(roll * Math.PI);

    g.save();
    g.translate(cx, cy - bob);
    g.scale(body.facing < 0 ? -1 : 1, Math.abs(squash) < 0.04 ? 0.04 : squash);

    // A lamp pool ahead of the visor.
    const lamp = g.createRadialGradient(0, -h / 2 + 10, 2, 0, -h / 2 + 10, 48);
    lamp.addColorStop(0, 'rgba(255,236,170,0.36)');
    lamp.addColorStop(1, 'rgba(255,220,120,0)');
    g.fillStyle = lamp;
    g.fillRect(-52, -h / 2 - 42, 104, 104);

    // Legs, pack, cloak, belt, head and helmet.
    g.fillStyle = '#20304d';
    g.fillRect(-w / 2 + 1, h / 2 - 10 + stride * 2, 9, 10 - stride * 2);
    g.fillRect(w / 2 - 10, h / 2 - 10 - stride * 2, 9, 10 + stride * 2);
    g.fillStyle = '#2f3b5c';
    rounded(g, -w / 2 - 5, -6, 8, 20, 3);
    g.fill();
    g.fillStyle = '#2b6f78';
    rounded(g, -w / 2, -4, w, 26, 6);
    g.fill();
    g.fillStyle = '#3d8f92';
    rounded(g, -w / 2 + 2, -2, w - 4, 9, 4);
    g.fill();
    g.fillStyle = '#d9664e';
    g.fillRect(-w / 2 - 1, -10, w + 2, 5);
    g.fillStyle = '#f0c9a2';
    g.beginPath();
    g.arc(0, -h / 2 + 9, 9, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#dfe9ff';
    g.beginPath();
    g.arc(0, -h / 2 + 8, 10.5, Math.PI, 0);
    g.fill();
    g.fillStyle = '#1b2b45';
    rounded(g, -8.5, -h / 2 + 5, 17, 8, 3);
    g.fill();
    g.fillStyle = '#9fe8ff';
    g.fillRect(1, -h / 2 + 7, 6, 3);
    g.fillStyle = '#ffd86e';
    g.fillRect(-9, -h / 2 + 2, 3, 3);

    // A small pick in the leading hand, swinging while it works.
    const swing = run.mine ? Math.sin(t * 19) * 0.5 : 0.08;
    g.save();
    g.translate(w / 2 + 1, 2);
    g.rotate(-0.55 + swing);
    g.fillStyle = '#6b4329';
    g.fillRect(-2, -14, 4, 22);
    g.fillStyle = '#b9c9e2';
    g.beginPath();
    g.moveTo(-10, -15);
    g.lineTo(8, -17);
    g.lineTo(10, -12);
    g.lineTo(-8, -10);
    g.closePath();
    g.fill();
    g.restore();
    g.restore();
  }

  function paintAim(game, mouse) {
    const { x, y } = game.cellAt(mouse.x, mouse.y);
    const id = game.world.get(x, y);
    const mineable = id !== AIR && BLOCKS[id].mine && game.player.reaches(x, y);
    const buildable = id === AIR && game.player.reaches(x, y) && !game.player.overlaps(x, y);
    if (!mineable && !buildable) return;
    const px = Math.round(x * TILE - game.camera.x);
    const py = Math.round(y * TILE - game.camera.y);
    g.save();
    if (buildable) {
      g.globalAlpha = 0.26;
      paintBlock(HOTBAR[game.run.slot], x, y, px, py, 0, false, { above: false, below: false });
      g.globalAlpha = 1;
    }
    g.strokeStyle = mineable ? 'rgba(255,244,200,0.95)' : 'rgba(150,243,190,0.95)';
    g.lineWidth = 2;
    const corner = 8;
    [[px + 1, py + 1, 1, 1], [px + TILE - 1, py + 1, -1, 1], [px + 1, py + TILE - 1, 1, -1], [px + TILE - 1, py + TILE - 1, -1, -1]]
      .forEach(([cx, cy, dx, dy]) => {
        g.beginPath();
        g.moveTo(cx + dx * corner, cy);
        g.lineTo(cx, cy);
        g.lineTo(cx, cy + dy * corner);
        g.stroke();
      });
    if (mineable && game.run.mine && game.run.mine.x === x && game.run.mine.y === y) {
      g.strokeStyle = 'rgba(255,225,140,0.9)';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(px + TILE / 2, py + TILE / 2, 13, -Math.PI / 2, -Math.PI / 2 + game.run.mine.progress * Math.PI * 2);
      g.stroke();
    }
    g.restore();
  }

  /** Cracks, a glow and a progress strip on the cell the pick is working. */
  function paintCracks(game, t) {
    const mine = game.run.mine;
    if (!mine) return;
    const nudge = shiver(mine, t, mine.x, mine.y);
    const px = Math.round(mine.x * TILE - game.camera.x + nudge.x);
    const py = Math.round(mine.y * TILE - game.camera.y + nudge.y);
    g.save();
    g.strokeStyle = `rgba(20,16,28,${0.35 + mine.progress * 0.5})`;
    g.lineWidth = 2;
    const cracks = 3 + Math.floor(mine.progress * 5);
    for (let i = 0; i < cracks; i += 1) {
      const a = speckle(mine.x * 7 + i, mine.y * 11);
      const b = speckle(mine.y * 5 + i, mine.x * 13);
      const x0 = px + 4 + a * (TILE - 8);
      const y0 = py + 4 + b * (TILE - 8);
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x0 + (a - 0.5) * 24, y0 + (b - 0.5) * 24);
      g.stroke();
    }
    if (mine.progress > 0.55) {
      g.strokeStyle = `rgba(255,244,200,${0.25 + mine.progress * 0.45})`;
      g.lineWidth = 1;
      for (let i = 0; i < 4; i += 1) {
        const a = speckle(mine.x * 3 + i, mine.y * 9);
        g.beginPath();
        g.moveTo(px + 8 + a * 16, py + 8);
        g.lineTo(px + 16 - a * 8, py + TILE - 8);
        g.stroke();
      }
    }
    g.fillStyle = `rgba(255,236,170,${0.18 + mine.progress * 0.55})`;
    g.fillRect(px + 1, py + 1, TILE - 2, 3);
    g.fillStyle = 'rgba(8,12,24,0.8)';
    g.fillRect(px + 4, py + TILE - 5, TILE - 8, 3);
    g.fillStyle = mine.progress > 0.75 ? '#ffe9a6' : '#ffd15c';
    g.fillRect(px + 4, py + TILE - 5, (TILE - 8) * Math.min(1, mine.progress), 3);
    g.restore();
  }

  function paintChips(game) {
    g.save();
    game.run.particles.forEach((p) => {
      g.globalAlpha = Math.max(0, Math.min(1, p.life / p.max));
      g.fillStyle = p.color;
      const size = Math.max(1, p.size * (p.life / p.max));
      g.fillRect(p.x * TILE - game.camera.x, p.y * TILE - game.camera.y, size, size);
    });
    g.restore();
  }

  function paintFloaters(game) {
    g.save();
    g.textAlign = 'center';
    game.run.floaters.forEach((f) => {
      g.globalAlpha = Math.max(0, Math.min(1, f.life / (f.max * 0.55)));
      g.font = `bold ${f.size}px ${FONT}`;
      g.fillStyle = 'rgba(4,8,18,0.6)';
      g.fillText(f.text, f.x * TILE - game.camera.x + 1, f.y * TILE - game.camera.y + 1);
      g.fillStyle = f.color;
      g.fillText(f.text, f.x * TILE - game.camera.x, f.y * TILE - game.camera.y);
    });
    g.restore();
  }

  function paintHearts(game, t) {
    const { hearts } = game.run;
    const low = hearts === 1;
    const pulse = low ? 0.72 + Math.sin(t * 7) * 0.28 : 1;
    for (let i = 0; i < HEART_TOTAL; i += 1) {
      const cx = 42 + i * 30;
      const cy = 46;
      heartShape(g, cx, cy, 22);
      if (i < hearts) {
        const grad = g.createLinearGradient(cx, cy - 11, cx, cy + 11);
        grad.addColorStop(0, '#ff8f9c');
        grad.addColorStop(1, '#d63d5c');
        g.globalAlpha = i === 0 && low ? pulse : 1;
        g.fillStyle = grad;
        g.fill();
        g.strokeStyle = 'rgba(255,220,225,0.75)';
      } else {
        g.globalAlpha = 1;
        g.fillStyle = 'rgba(255,255,255,0.07)';
        g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.28)';
      }
      g.lineWidth = 1.5;
      g.stroke();
      g.globalAlpha = 1;
    }
  }

  function paintShardPips(game) {
    for (let i = 0; i < SHARD_TOTAL; i += 1) {
      const filled = i < game.run.shards;
      gemShape(g, 50 + i * 15, 84, filled ? 13 : 11);
      g.fillStyle = filled ? GOLD : 'rgba(255,255,255,0.09)';
      g.fill();
      g.strokeStyle = filled ? 'rgba(120,80,10,0.7)' : 'rgba(255,255,255,0.22)';
      g.lineWidth = 1;
      g.stroke();
    }
  }

  /** The trade the game asks: spend a shard now, or keep it for the beacon. */
  function paintRepairOffer(game) {
    if (game.run.mode !== MODE_PLAY || game.run.pick > PICK_LOW) return;
    const rect = UI.repair;
    const canSpend = game.run.shards > 0;
    g.save();
    g.fillStyle = canSpend ? 'rgba(44,30,14,0.94)' : 'rgba(28,14,20,0.94)';
    rounded(g, rect.x, rect.y, rect.w, rect.h, 10);
    g.fill();
    g.strokeStyle = canSpend ? 'rgba(255,209,92,0.85)' : 'rgba(255,120,140,0.6)';
    g.lineWidth = 1.5;
    g.stroke();
    gemShape(g, rect.x + 18, rect.y + rect.h / 2, 14);
    g.fillStyle = canSpend ? GOLD : 'rgba(255,255,255,0.2)';
    g.fill();
    g.textAlign = 'left';
    g.font = `bold 13px ${FONT}`;
    g.fillStyle = canSpend ? '#ffe6a6' : '#ffb3bf';
    g.fillText(canSpend ? 'SPEND 1 SHARD — REPAIR PICK' : 'PICK LOW — NO SHARD TO REPAIR', rect.x + 34, rect.y + 17);
    g.font = `11px ${FONT}`;
    g.fillStyle = canSpend ? 'rgba(230,240,255,0.72)' : 'rgba(220,200,210,0.7)';
    g.fillText(canSpend ? 'The spent light scatters back into the sky' : 'Bare hands still mine, slowly', rect.x + 34, rect.y + 32);
    if (canSpend) {
      g.textAlign = 'right';
      g.font = `bold 12px ${FONT}`;
      g.fillStyle = '#ffe6a6';
      g.fillText('E', rect.x + rect.w - 12, rect.y + 25);
    }
    g.restore();
  }

  function paintVoiceToggle(game) {
    const r = UI.voice;
    const muted = game.run.voiceMuted;
    g.save();
    g.fillStyle = 'rgba(8,12,26,0.72)';
    rounded(g, r.x, r.y, r.w, r.h, 10);
    g.fill();
    g.strokeStyle = muted ? 'rgba(255,150,170,0.45)' : 'rgba(160,220,255,0.5)';
    g.lineWidth = 1.2;
    g.stroke();
    g.fillStyle = muted ? 'rgba(255,180,195,0.85)' : '#dff1ff';
    g.beginPath();
    g.moveTo(r.x + 12, r.y + 17);
    g.lineTo(r.x + 17, r.y + 17);
    g.lineTo(r.x + 23, r.y + 12);
    g.lineTo(r.x + 23, r.y + 28);
    g.lineTo(r.x + 17, r.y + 23);
    g.lineTo(r.x + 12, r.y + 23);
    g.closePath();
    g.fill();
    g.strokeStyle = muted ? 'rgba(255,180,195,0.8)' : '#9fe3ff';
    g.lineWidth = 1.5;
    if (muted) {
      g.beginPath();
      g.moveTo(r.x + 27, r.y + 15);
      g.lineTo(r.x + 33, r.y + 25);
      g.moveTo(r.x + 33, r.y + 15);
      g.lineTo(r.x + 27, r.y + 25);
      g.stroke();
    } else {
      g.beginPath();
      g.arc(r.x + 24, r.y + 20, 6, -0.7, 0.7);
      g.stroke();
    }
    g.fillStyle = 'rgba(190,215,250,0.6)';
    g.font = `bold 8px ${FONT}`;
    g.textAlign = 'right';
    g.fillText('M', r.x + r.w - 5, r.y + r.h - 4);
    g.restore();
  }

  /** A pointer at the beacon's edge of the screen when it is out of view. */
  function paintBeaconArrow(game) {
    if (game.run.mode !== MODE_PLAY || game.run.beaconLit) return;
    const bx = (game.world.state.beacon.x + 0.5) * TILE - game.camera.x;
    const by = (game.world.state.beacon.top + 0.5) * TILE - game.camera.y;
    if (bx > 20 && bx < VIEW.width - 20 && by > 150 && by < VIEW.height - 110) return;
    const cx = VIEW.width / 2;
    const cy = VIEW.height / 2 - 20;
    const angle = Math.atan2(by - cy, bx - cx);
    const px = Math.max(82, Math.min(VIEW.width - 82, cx + Math.cos(angle) * 1000));
    const py = Math.max(190, Math.min(VIEW.height - 122, cy + Math.sin(angle) * 1000));
    g.save();
    g.translate(px, py);
    g.rotate(angle);
    g.fillStyle = 'rgba(255,226,150,0.9)';
    g.beginPath();
    g.moveTo(12, 0);
    g.lineTo(-6, -7);
    g.lineTo(-3, 0);
    g.lineTo(-6, 7);
    g.closePath();
    g.fill();
    g.restore();
    g.save();
    g.textAlign = 'center';
    g.font = `bold 9px ${FONT}`;
    g.fillStyle = 'rgba(255,226,150,0.8)';
    g.fillText('BEACON', px, py + 22);
    g.restore();
  }

  function paintHud(game, t) {
    const { run } = game;
    const panel = { x: 16, y: 16, w: 396, h: 166 };

    g.save();
    g.fillStyle = 'rgba(8,12,26,0.76)';
    rounded(g, panel.x, panel.y, panel.w, panel.h, 14);
    g.fill();
    g.strokeStyle = 'rgba(150,190,255,0.20)';
    g.lineWidth = 1;
    g.stroke();

    paintHearts(game, t);

    // Score, clock and how far above (or below) the home terrace the climber is.
    g.textAlign = 'right';
    g.font = `bold 17px ${FONT}`;
    g.fillStyle = 'rgba(214,228,255,0.86)';
    g.fillText(`SCORE ${run.score}`, 394, 44);
    g.font = `13px ${FONT}`;
    g.fillStyle = 'rgba(190,205,240,0.7)';
    g.fillText(formatTime(run.time), 394, 65);
    const delta = Math.round(game.world.state.spawn.top - (game.player.body.y + PLAYER.height));
    g.fillStyle = 'rgba(190,215,245,0.72)';
    g.fillText(delta >= 0 ? `HEIGHT ${delta}` : `DEPTH ${-delta}`, 394, 86);

    // Shard count and one pip per hunt.
    paintShardPips(game);
    g.textAlign = 'left';
    g.fillStyle = '#fff3c4';
    g.font = `bold 14px ${FONT}`;
    g.fillText(`${run.shards} / ${SHARD_TOTAL}`, 160, 89);

    // Air and pick.
    g.font = `bold 10px ${FONT}`;
    g.fillStyle = 'rgba(190,215,245,0.7)';
    g.fillText('AIR', 42, 111);
    meter(g, 70, 103, 138, 7, run.air / AIR_MAX, run.air < 28 ? ROSE : ICE);
    g.font = `10px ${FONT}`;
    g.fillStyle = 'rgba(190,215,245,0.55)';
    g.textAlign = 'right';
    g.fillText(`${Math.round(run.air)}`, 232, 111);
    g.textAlign = 'left';
    g.font = `bold 10px ${FONT}`;
    g.fillStyle = 'rgba(190,215,245,0.7)';
    g.fillText('PICK', 42, 135);
    meter(g, 70, 127, 138, 7, run.pick / PICK_MAX, run.pick < 30 ? ROSE : GOLD);
    g.font = `10px ${FONT}`;
    g.fillStyle = 'rgba(190,215,245,0.55)';
    g.textAlign = 'right';
    g.fillText(`${Math.round(run.pick)}`, 232, 135);

    // The current named mission, and the flip tally.
    const next = run.missions.indexOf(false);
    const mission = next >= 0
      ? `MISSION ${next + 1} — ${SHARD_MISSIONS[next]}`
      : run.shards < SHARD_TOTAL
        ? 'ALL MISSIONS DONE — RECLAIM A SHARD'
        : 'ALL MISSIONS DONE — BEACON LIT';
    g.textAlign = 'left';
    g.font = `bold 10px ${FONT}`;
    g.fillStyle = 'rgba(255,225,150,0.85)';
    g.fillText(mission, 42, 158);
    g.font = `10px ${FONT}`;
    g.fillStyle = 'rgba(180,200,240,0.4)';
    g.textAlign = 'right';
    g.fillText(`${run.flips} FLIPS`, 232, 158);
    if (run.shardsSpent > 0) {
      g.fillStyle = 'rgba(255,170,185,0.7)';
      g.textAlign = 'right';
      g.fillText(`${run.shardsSpent} SPENT`, 394, 158);
    }
    g.restore();

    paintRepairOffer(game);
    paintVoiceToggle(game);

    // Which way is down, with the on-screen flip button.
    const flip = UI.flip;
    g.save();
    g.fillStyle = 'rgba(8,12,26,0.76)';
    rounded(g, VIEW.width - 252, 16, 234, 58, 29);
    g.fill();
    g.strokeStyle = run.gravity > 0 ? 'rgba(255,190,120,0.6)' : 'rgba(140,220,255,0.72)';
    g.lineWidth = run.flipPulse > 0 ? 3 : 1.5;
    g.stroke();
    const ax = VIEW.width - 214;
    const ay = 45;
    const ink = run.gravity > 0 ? '#ffc98a' : '#9fe3ff';
    g.strokeStyle = ink;
    g.fillStyle = ink;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(ax, ay + run.gravity * 15);
    g.lineTo(ax, ay - run.gravity * 11);
    g.stroke();
    const tip = ay - run.gravity * 16;
    g.beginPath();
    g.moveTo(ax - 8, tip + run.gravity * 8);
    g.lineTo(ax, tip);
    g.lineTo(ax + 8, tip + run.gravity * 8);
    g.closePath();
    g.fill();
    g.textAlign = 'left';
    g.fillStyle = '#f2f6ff';
    g.font = `bold 14px ${FONT}`;
    g.fillText('GRAVITY', ax + 24, 42);
    g.fillStyle = ink;
    g.font = `bold 17px ${FONT}`;
    g.fillText(run.gravity > 0 ? 'DOWN' : 'UP', ax + 24, 64);
    g.restore();

    // Hotbar with the chosen block named over it.
    const { size, gap, y } = UI.hotbar;
    const span = HOTBAR.length * size + (HOTBAR.length - 1) * gap;
    const startX = VIEW.width / 2 - span / 2;
    g.save();
    g.textAlign = 'center';
    g.font = `bold 10px ${FONT}`;
    const name = BLOCKS[HOTBAR[run.slot]].name.toUpperCase();
    const nameWidth = g.measureText(name).width + 24;
    g.fillStyle = 'rgba(8,12,26,0.8)';
    rounded(g, VIEW.width / 2 - nameWidth / 2, y - 26, nameWidth, 20, 10);
    g.fill();
    g.fillStyle = '#ffe6a6';
    g.fillText(name, VIEW.width / 2, y - 12);
    g.restore();
    HOTBAR.forEach((id, i) => {
      const x = startX + i * (size + gap);
      const chosen = i === run.slot;
      g.save();
      g.fillStyle = chosen ? 'rgba(30,42,70,0.97)' : 'rgba(8,12,26,0.8)';
      rounded(g, x, y, size, size, 9);
      g.fill();
      g.strokeStyle = chosen ? GOLD : 'rgba(160,190,240,0.22)';
      g.lineWidth = chosen ? 3 : 1;
      g.stroke();
      const bx = x + 12;
      const by = y + 11;
      const bs = 30;
      g.fillStyle = BLOCKS[id].base;
      g.fillRect(bx, by, bs, bs);
      g.fillStyle = BLOCKS[id].light;
      g.fillRect(bx, by, bs, 6);
      g.fillStyle = BLOCKS[id].dark;
      g.fillRect(bx, by + bs - 4, bs, 4);
      g.fillRect(bx + 5, by + 11, 4, 4);
      g.fillRect(bx + 18, by + 19, 5, 4);
      g.fillStyle = 'rgba(220,232,255,0.8)';
      g.font = `bold 11px ${FONT}`;
      g.textAlign = 'left';
      g.fillText(String(i + 1), x + 5, y + 14);
      g.fillStyle = (run.stock[id] ?? 0) > 0 ? '#ffffff' : '#ff9a9a';
      g.font = `bold 13px ${FONT}`;
      g.textAlign = 'right';
      g.fillText(String(run.stock[id] ?? 0), x + size - 6, y + size - 5);
      g.restore();
    });

    g.save();
    g.fillStyle = 'rgba(8,12,26,0.8)';
    g.beginPath();
    g.arc(flip.x, flip.y, flip.r, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = run.flipClock > 0 ? 'rgba(140,180,230,0.35)' : 'rgba(160,220,255,0.8)';
    g.lineWidth = 2;
    g.stroke();
    if (run.flipClock > 0) {
      g.strokeStyle = GOLD;
      g.lineWidth = 4;
      g.beginPath();
      g.arc(flip.x, flip.y, flip.r - 3, -Math.PI / 2, -Math.PI / 2 + (1 - run.flipClock / FLIP_EVERY) * Math.PI * 2);
      g.stroke();
    }
    g.strokeStyle = '#dff1ff';
    g.fillStyle = '#dff1ff';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(flip.x, flip.y + 10);
    g.quadraticCurveTo(flip.x - 14, flip.y - 2, flip.x, flip.y - 14);
    g.stroke();
    g.beginPath();
    g.moveTo(flip.x - 8, flip.y - 7);
    g.lineTo(flip.x, flip.y - 16);
    g.lineTo(flip.x + 8, flip.y - 7);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(226,240,255,0.9)';
    g.font = `bold 10px ${FONT}`;
    g.textAlign = 'center';
    g.fillText('FLIP', flip.x, flip.y + 26);
    g.fillStyle = 'rgba(180,205,240,0.65)';
    g.fillText('G', flip.x + flip.r - 12, flip.y - flip.r + 14);
    g.restore();

    // The message ribbon.
    if (run.messageTime > 0 && run.message) {
      g.save();
      g.globalAlpha = Math.min(1, run.messageTime * 1.8);
      g.font = `bold 17px ${FONT}`;
      g.textAlign = 'center';
      const width = Math.min(620, g.measureText(run.message).width + 40);
      g.fillStyle = 'rgba(6,10,24,0.92)';
      rounded(g, VIEW.width / 2 - width / 2, 244, width, 36, 18);
      g.fill();
      g.strokeStyle = 'rgba(255,225,150,0.22)';
      g.lineWidth = 1;
      g.stroke();
      g.fillStyle = '#fff0bd';
      g.fillText(run.message, VIEW.width / 2, 269);
      g.restore();
    }

    g.save();
    g.textAlign = 'left';
    g.font = `11px ${FONT}`;
    g.fillStyle = 'rgba(200,218,250,0.55)';
    g.fillText('G flip   E repair   M voice   LMB mine   RMB place   1–4 blocks', UI.help.x, UI.help.y);
    g.restore();

    paintBeaconArrow(game);
  }

  function paintFlipWash(game) {
    const { run } = game;
    if (run.flipPulse <= 0) return;
    const fade = run.flipPulse / FLIP_PULSE;
    const cx = (game.player.body.x + PLAYER.width / 2) * TILE - game.camera.x;
    const cy = (game.player.body.y + PLAYER.height / 2) * TILE - game.camera.y;
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 2; i += 1) {
      g.strokeStyle = `rgba(140,220,255,${fade * (0.5 - i * 0.16)})`;
      g.lineWidth = 3 - i;
      g.beginPath();
      g.arc(cx, cy, (1 - fade) * (220 + i * 60) + 24, 0, Math.PI * 2);
      g.stroke();
    }
    const wash = g.createLinearGradient(0, 0, 0, VIEW.height);
    wash.addColorStop(0, `rgba(110,205,255,${fade * 0.13})`);
    wash.addColorStop(0.45, 'rgba(110,205,255,0)');
    wash.addColorStop(1, `rgba(110,205,255,${fade * 0.13})`);
    g.fillStyle = wash;
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    g.restore();
  }

  function paintAirWash(game, t) {
    if (game.run.mode !== MODE_PLAY || game.run.air >= 28) return;
    const strength = 0.06 + (1 - game.run.air / 28) * 0.08 + Math.sin(t * 5) * 0.015;
    const wash = g.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.3, VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.8);
    wash.addColorStop(0, 'rgba(110,180,255,0)');
    wash.addColorStop(1, `rgba(110,180,255,${Math.max(0.02, strength)})`);
    g.fillStyle = wash;
    g.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  function paintVignette() {
    const shade = g.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.35, VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.85);
    shade.addColorStop(0, 'rgba(0,0,0,0)');
    shade.addColorStop(1, 'rgba(2,4,12,0.42)');
    g.fillStyle = shade;
    g.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  function wash(alpha = 0.66) {
    g.fillStyle = `rgba(5,8,20,${alpha})`;
    g.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  /** A key chip drawn from x; returns its width so a row can follow it. */
  function keyChip(text, x, y) {
    g.font = `bold 14px ${FONT}`;
    const width = g.measureText(text).width + 16;
    g.save();
    g.fillStyle = 'rgba(150,185,255,0.14)';
    rounded(g, x, y - 19, width, 27, 7);
    g.fill();
    g.strokeStyle = 'rgba(160,195,255,0.35)';
    g.lineWidth = 1;
    g.stroke();
    g.fillStyle = '#dbe8ff';
    g.textAlign = 'center';
    g.fillText(text, x + width / 2, y);
    g.restore();
    return width;
  }

  /** One centred row: chip, word, chip, word. */
  function controlRow(chipA, textA, chipB, textB, y) {
    g.save();
    g.font = `bold 14px ${FONT}`;
    const chipAW = g.measureText(chipA).width + 16;
    const chipBW = g.measureText(chipB).width + 16;
    g.font = `15px ${FONT}`;
    const textAW = g.measureText(textA).width;
    const textBW = g.measureText(textB).width;
    const pairGap = 44;
    const labelGap = 9;
    let x = VIEW.width / 2 - (chipAW + labelGap + textAW + pairGap + chipBW + labelGap + textBW) / 2;

    x += keyChip(chipA, x, y) + labelGap;
    g.font = `15px ${FONT}`;
    g.fillStyle = '#b9c8e8';
    g.textAlign = 'left';
    g.fillText(textA, x, y);
    x += textAW + pairGap;

    x += keyChip(chipB, x, y) + labelGap;
    g.font = `15px ${FONT}`;
    g.fillStyle = '#b9c8e8';
    g.textAlign = 'left';
    g.fillText(textB, x, y);
    g.restore();
  }

  function button(rect, label, accent = GOLD) {
    g.fillStyle = 'rgba(14,20,40,0.92)';
    rounded(g, rect.x, rect.y, rect.w, rect.h, 13);
    g.fill();
    g.strokeStyle = accent;
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = accent;
    g.font = `bold 19px ${FONT}`;
    g.textAlign = 'center';
    g.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 7);
  }

  function paintTitle(game, best, t) {
    wash(0.44);
    const panel = { x: 132, y: 30, w: 760, h: 574 };
    g.save();
    g.fillStyle = 'rgba(6,10,24,0.9)';
    rounded(g, panel.x, panel.y, panel.w, panel.h, 26);
    g.fill();
    g.strokeStyle = 'rgba(150,190,255,0.22)';
    g.lineWidth = 1.5;
    g.stroke();

    g.textAlign = 'center';
    g.fillStyle = 'rgba(170,205,255,0.78)';
    g.font = `bold 14px ${FONT}`;
    g.fillText('A  G R A V I T Y - F L I P P I N G  S K Y  S A N D B O X', VIEW.width / 2, 72);

    const titleInk = g.createLinearGradient(0, 102, 0, 174);
    titleInk.addColorStop(0, '#fff6d2');
    titleInk.addColorStop(0.55, '#ffd15c');
    titleInk.addColorStop(1, '#e08a3c');
    g.font = `bold 72px ${FONT}`;
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillText('UPFALL ISLE', VIEW.width / 2 + 4, 172);
    g.fillStyle = titleInk;
    g.fillText('UPFALL ISLE', VIEW.width / 2, 168);

    g.fillStyle = '#cfe2ff';
    g.font = `18px ${FONT}`;
    g.fillText('Mine the floating isles. Build across the sky. Flip gravity to walk the underside.', VIEW.width / 2, 208);

    for (let i = 0; i < SHARD_TOTAL; i += 1) {
      gemShape(g, VIEW.width / 2 - 54 + i * 18, 238, 12);
      g.fillStyle = 'rgba(255,209,92,0.7)';
      g.fill();
      g.strokeStyle = 'rgba(90,60,10,0.6)';
      g.lineWidth = 1;
      g.stroke();
    }
    g.fillStyle = 'rgba(190,210,245,0.75)';
    g.font = `13px ${FONT}`;
    g.fillText('7 named shard hunts  ·  one beacon  ·  a pick that wears out', VIEW.width / 2, 266);

    g.strokeStyle = 'rgba(160,195,255,0.18)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(246, 288);
    g.lineTo(778, 288);
    g.stroke();

    controlRow('A / D', 'walk', 'W / SPACE', 'jump', 324);
    controlRow('G', 'flip gravity', 'MOUSE', 'aim', 358);
    controlRow('LMB', 'hold to mine', 'RMB', 'place a block', 392);
    controlRow('1–4', 'pick a block', 'E', 'repair pick', 426);

    g.textAlign = 'center';
    g.fillStyle = 'rgba(190,210,245,0.82)';
    g.font = `15px ${FONT}`;
    g.fillText(`Gather ${SHARD_TOTAL} shards to wake the beacon  ·  the void costs a heart  ·  ${HEART_TOTAL} hearts`, VIEW.width / 2, 470);
    g.fillStyle = 'rgba(190,210,245,0.62)';
    g.font = `12px ${FONT}`;
    g.fillText('Watch your air in the open sky  ·  a low pick can be repaired with a shard, but that light must be found again', VIEW.width / 2, 492);
    g.fillText('P pauses  ·  M toggles the voice  ·  click the speaker any time', VIEW.width / 2, 512);

    g.globalAlpha = 0.72 + Math.sin(t * 2.4) * 0.28;
    g.fillStyle = GOLD;
    g.font = `bold 21px ${FONT}`;
    g.fillText('PRESS  SPACE  OR  CLICK  TO  BEGIN', VIEW.width / 2, 552);
    g.globalAlpha = 1;

    if (best > 0) {
      g.fillStyle = 'rgba(255,225,150,0.85)';
      g.font = `bold 14px ${FONT}`;
      g.fillText(`BEST SCORE  ${best}`, VIEW.width / 2, 584);
    }
    g.restore();
  }

  /** The debrief's bar graph: one row per part of the score, bars beside their numbers. */
  function paintBreakdown(game) {
    const { run } = game;
    const shardPts = run.shards * SCORE.shard;
    const timePts = Math.max(0, SCORE.timeCap - Math.floor(run.time)) * SCORE.timeRate;
    const heartPts = run.hearts * SCORE.heart;
    const flipPts = run.flips * SCORE.flip;
    const fieldPts = Math.max(0, run.score - shardPts - timePts - heartPts - flipPts);
    const rows = [
      ['SHARDS', shardPts, `${run.shards} × ${SCORE.shard}`, GOLD],
      ['TIME BONUS', timePts, `${formatTime(run.time)}`, ICE],
      ['HEARTS LEFT', heartPts, `${run.hearts} × ${SCORE.heart}`, ROSE],
      ['FLIPS', flipPts, `${run.flips} × ${SCORE.flip}`, ICE],
      ['FIELD WORK', fieldPts, `${run.score - shardPts - timePts - heartPts - flipPts} pts`, GREEN],
    ];
    const peak = Math.max(1, ...rows.map((row) => row[1]));
    g.save();
    g.textAlign = 'left';
    rows.forEach(([label, value, note, color], i) => {
      const y = 250 + i * 26;
      g.fillStyle = 'rgba(190,210,245,0.7)';
      g.font = `bold 10px ${FONT}`;
      g.fillText(label, 102, y + 8);
      meter(g, 232, y, 176, 9, value / peak, color);
      g.fillStyle = 'rgba(244,247,255,0.95)';
      g.font = `bold 12px ${FONT}`;
      g.textAlign = 'right';
      g.fillText(String(value), 488, y + 9);
      g.fillStyle = 'rgba(170,195,235,0.55)';
      g.font = `9px ${FONT}`;
      g.fillText(note, 488, y + 20);
      g.textAlign = 'left';
    });
    g.restore();
  }

  function paintEnd(game, best, won) {
    wash(won ? 0.48 : 0.62);
    const { run } = game;
    g.save();
    g.textAlign = 'center';

    if (won) {
      const ink = g.createLinearGradient(0, 60, 0, 130);
      ink.addColorStop(0, '#fff9d8');
      ink.addColorStop(1, '#ffc84a');
      g.fillStyle = ink;
      g.font = `bold 54px ${FONT}`;
      g.fillText('BEACON LIT', VIEW.width / 2, 104);
      g.fillStyle = '#ffe9a6';
      g.font = `16px ${FONT}`;
      g.fillText('All seven shards gathered. Upfall Isle has a new sun.', VIEW.width / 2, 132);

      const grade = letterGrade(run);
      g.fillStyle = 'rgba(8,13,28,0.85)';
      g.beginPath();
      g.arc(866, 92, 44, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = gradeInk(grade);
      g.lineWidth = 3;
      g.stroke();
      g.fillStyle = gradeInk(grade);
      g.font = `bold 40px ${FONT}`;
      g.fillText(grade, 866, 106);
      g.fillStyle = 'rgba(200,215,245,0.7)';
      g.font = `bold 9px ${FONT}`;
      g.fillText('GRADE', 866, 124);

      g.fillStyle = 'rgba(8,13,28,0.86)';
      rounded(g, 72, 156, 880, 324, 16);
      g.fill();
      g.strokeStyle = 'rgba(160,195,255,0.22)';
      g.lineWidth = 1;
      g.stroke();

      g.textAlign = 'left';
      g.fillStyle = 'rgba(190,210,245,0.7)';
      g.font = `bold 11px ${FONT}`;
      g.fillText('SCORE BREAKDOWN', 102, 184);
      const total = String(run.score);
      g.fillStyle = '#f4f7ff';
      g.font = `bold 38px ${FONT}`;
      const totalWidth = g.measureText(total).width;
      g.fillText(total, 102, 224);
      g.fillStyle = 'rgba(190,210,245,0.6)';
      g.font = `bold 11px ${FONT}`;
      g.fillText('PTS', 102 + totalWidth + 10, 224);

      paintBreakdown(game);

      if (run.shardsSpent > 0) {
        g.fillStyle = 'rgba(255,170,185,0.8)';
        g.font = `10px ${FONT}`;
        g.fillText(`SHARDS SPENT ON REPAIRS  ${run.shardsSpent}  ·  GRADE PENALTY ${run.shardsSpent * 200}`, 102, 400);
      }
      if (best > 0) {
        g.fillStyle = 'rgba(255,222,150,0.8)';
        g.font = `11px ${FONT}`;
        g.fillText(`BEST  ${best}`, 102, 422);
      }

      g.fillStyle = 'rgba(190,210,245,0.7)';
      g.font = `bold 11px ${FONT}`;
      g.fillText('MISSIONS', 548, 184);
      for (let i = 0; i < SHARD_TOTAL; i += 1) {
        const y = 212 + i * 30;
        const done = run.missions[i];
        g.fillStyle = done ? GREEN : 'rgba(255,255,255,0.16)';
        g.beginPath();
        g.arc(556, y - 3, 4, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = done ? '#eaf5ff' : 'rgba(190,205,240,0.45)';
        g.font = `bold 12px ${FONT}`;
        g.textAlign = 'left';
        g.fillText(`${i + 1}. ${SHARD_MISSIONS[i]}`, 572, y);
        g.textAlign = 'right';
        g.fillStyle = done ? GREEN : 'rgba(190,205,240,0.38)';
        g.font = `bold 9px ${FONT}`;
        g.fillText(done ? 'DONE' : 'PENDING', 924, y);
      }

      g.textAlign = 'center';
      button(UI.restart, 'CLIMB AGAIN');
      g.fillStyle = 'rgba(190,210,245,0.65)';
      g.font = `14px ${FONT}`;
      g.fillText('SPACE, R or the button starts a new climb', VIEW.width / 2, 570);
    } else {
      g.fillStyle = ROSE;
      g.font = `bold 54px ${FONT}`;
      g.fillText('THE VOID WINS', VIEW.width / 2, 152);
      g.fillStyle = 'rgba(255,210,215,0.82)';
      g.font = `17px ${FONT}`;
      g.fillText('Three hearts spent on the empty air between the islands.', VIEW.width / 2, 184);

      g.fillStyle = 'rgba(8,13,28,0.84)';
      rounded(g, 160, 212, 704, 172, 16);
      g.fill();
      g.strokeStyle = 'rgba(160,195,255,0.20)';
      g.lineWidth = 1;
      g.stroke();

      const stats = [
        ['SCORE', String(run.score)],
        ['SHARDS', `${run.shards} / ${SHARD_TOTAL}`],
        ['TIME', formatTime(run.time)],
        ['FLIPS', String(run.flips)],
      ];
      stats.forEach(([label, value], i) => {
        const x = VIEW.width / 2 - 228 + i * 152;
        g.fillStyle = 'rgba(180,200,240,0.65)';
        g.font = `10px ${FONT}`;
        g.fillText(label, x, 246);
        g.fillStyle = '#f4f7ff';
        g.font = `bold 24px ${FONT}`;
        g.fillText(value, x, 280);
      });
      g.fillStyle = 'rgba(255,190,200,0.8)';
      g.font = `12px ${FONT}`;
      g.fillText(`MISSIONS COMPLETE  ${run.missions.filter(Boolean).length} / ${SHARD_TOTAL}`, VIEW.width / 2, 320);
      if (best > 0) {
        g.fillStyle = 'rgba(255,222,150,0.8)';
        g.font = `12px ${FONT}`;
        g.fillText(`BEST  ${best}`, VIEW.width / 2, 348);
      }

      button(UI.restart, 'TRY AGAIN');
      g.fillStyle = 'rgba(190,210,245,0.65)';
      g.font = `14px ${FONT}`;
      g.fillText('SPACE, R or the button starts a new climb', VIEW.width / 2, 570);
    }
    g.restore();
  }

  function draw(game, mouse, best, t = 0) {
    const { run } = game;
    paintSky(game, t);

    let kickX = 0;
    let kickY = 0;
    if (run.shake > 0 && run.mode === MODE_PLAY) {
      const strength = run.shake * 10;
      kickX = (speckle(Math.floor(t * 60), 1) - 0.5) * strength;
      kickY = (speckle(Math.floor(t * 60), 2) - 0.5) * strength;
    }

    g.save();
    g.translate(kickX, kickY);
    paintBeam(game, t);
    paintWorld(game, t);
    // The end screens are a summary: the climber does not stand in the middle of them.
    if (run.mode !== MODE_WON && run.mode !== MODE_LOST) paintClimber(game, t);
    if (run.mode === MODE_PLAY) {
      paintCracks(game, t);
      paintAim(game, mouse);
    }
    paintChips(game);
    paintFloaters(game);
    g.restore();

    paintFlipWash(game);
    paintAirWash(game, t);
    paintVignette();

    if (run.mode === MODE_TITLE) {
      paintTitle(game, best, t);
      return;
    }
    // Play and pause carry the full HUD; the end screens carry their own summary panel instead,
    // so the score, hotbar and gravity pill never show through the debrief.
    if (run.mode === MODE_WON || run.mode === MODE_LOST) {
      paintEnd(game, best, run.mode === MODE_WON);
      return;
    }
    paintHud(game, t);
    if (run.mode === MODE_PAUSED) {
      wash(0.6);
      g.save();
      g.textAlign = 'center';
      g.fillStyle = '#e8f0ff';
      g.font = `bold 48px ${FONT}`;
      g.fillText('PAUSED', VIEW.width / 2, 330);
      g.fillStyle = 'rgba(190,210,245,0.8)';
      g.font = `18px ${FONT}`;
      g.fillText('Press P or Space to keep climbing', VIEW.width / 2, 376);
      g.restore();
    } else if (run.flash > 0) {
      g.fillStyle = `rgba(220,60,80,${run.flash * 0.35})`;
      g.fillRect(0, 0, VIEW.width, VIEW.height);
    }
  }

  return { draw, formatTime };
}
