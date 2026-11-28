// The sky's block grid. Nine floating isles are grown from the seed (bloom over peat over shale,
// with cloudstone pockets and torn nubs), the home crown is levelled for the beacon and the
// climber, and the seven shards are set into the exact top or underside row of the isle each
// mission names. Also here: reading and writing cells, digging, placing, and scattering a spent
// shard back into the sky.
//
// Each isle keeps its own column map (top and bottom row), so a shard listed for Hearth lands on
// Hearth even when another isle floats above the same column.
import {
  AIR,
  BEACON,
  BEACON_HEIGHT,
  BEACON_X,
  BLOCKS,
  BLOOM,
  CLOUDSTONE,
  ISLANDS,
  PEAT,
  SHALE,
  SHARD,
  SHARD_SPOTS,
  SPAWN_X,
  START_ISLAND,
  START_TERRACE,
  WORLD,
} from './config.js';

export function createWorld(random) {
  const width = WORLD.width;
  const height = WORLD.height;
  const cells = new Uint8Array(width * height);
  const state = {
    cells,
    shards: [],
    beacon: { x: BEACON_X, top: 0, base: 0 },
    spawn: { x: SPAWN_X, top: 0 },
    surfaces: ISLANDS.map(() => new Map()),
  };

  const slotOf = (x, y) => y * width + x;
  const inside = (x, y) => x >= 0 && y >= 0 && x < width && y < height;
  const get = (x, y) => (inside(x, y) ? cells[slotOf(x, y)] : AIR);
  const set = (x, y, id) => {
    if (inside(x, y)) cells[slotOf(x, y)] = id;
  };
  // The sky is walled left and right; above and below it is the void.
  const solid = (x, y) => (x < 0 || x >= width ? true : inside(x, y) && BLOCKS[cells[slotOf(x, y)]].solid);

  function topAt(x) {
    for (let y = 0; y < height; y += 1) if (solid(x, y)) return y;
    return height - 1;
  }

  function bottomAt(x) {
    for (let y = height - 1; y >= 0; y -= 1) if (solid(x, y)) return y;
    return 0;
  }

  /** The row a climber stands on when placed at column x. */
  function spawnTop(x) {
    if (x >= START_TERRACE.left && x <= START_TERRACE.right) return state.spawn.top;
    const own = state.surfaces[START_ISLAND].get(x);
    return own ? own.top : topAt(x);
  }

  /** One isle's recorded row near column x, looking outward a few columns when the rim is torn. */
  function islandRow(islandIndex, x, edge) {
    const columns = state.surfaces[islandIndex];
    const key = edge === 'bottom' ? 'bottom' : 'top';
    for (let step = 0; step <= 4; step += 1) {
      const left = columns.get(x - step);
      if (left) return { x: x - step, y: left[key] };
      const right = columns.get(x + step);
      if (right) return { x: x + step, y: right[key] };
    }
    return null;
  }

  /**
   * Flatten a run of an isle's columns to their average row: trim what stands above, fill what
   * sits below, put bloom on the new crown and clear the air above it. Returns the flat row.
   */
  function terrace(islandIndex, left, right, clearAbove) {
    const columns = state.surfaces[islandIndex];
    const rows = [];
    for (let x = left; x <= right; x += 1) {
      const col = columns.get(x);
      if (col) rows.push(col.top);
    }
    if (rows.length === 0) return topAt(left);
    const base = Math.round(rows.reduce((sum, row) => sum + row, 0) / rows.length);

    for (let x = left; x <= right; x += 1) {
      const col = columns.get(x);
      if (!col) continue;
      if (col.top < base) {
        for (let y = col.top; y < base; y += 1) set(x, y, AIR);
      } else if (col.top > base) {
        for (let y = base; y < col.top; y += 1) set(x, y, y === base ? BLOOM : PEAT);
      }
      set(x, base, BLOOM);
      for (let k = 1; k <= clearAbove; k += 1) set(x, base - k, AIR);
      col.top = base;
    }
    return base;
  }

  function generate() {
    cells.fill(AIR);
    state.shards.length = 0;
    state.surfaces.forEach((columns) => columns.clear());

    ISLANDS.forEach((isle, islandIndex) => {
      const columns = state.surfaces[islandIndex];
      const from = Math.max(0, Math.floor(isle.x - isle.rx));
      const to = Math.min(width - 1, Math.ceil(isle.x + isle.rx));
      for (let x = from; x <= to; x += 1) {
        const across = (x - isle.x) / isle.rx;
        const lens = 1 - across * across;
        if (lens <= 0.02) continue;
        let half = isle.ry * Math.sqrt(lens) + (random() - 0.5) * 1.1;
        if (half < 1) half = 1;
        const top = Math.round(isle.y - half);
        const bottom = Math.round(isle.y + half);
        for (let y = top; y <= bottom; y += 1) {
          if (!inside(x, y)) continue;
          let id = y === top ? BLOOM : y <= top + 1 ? PEAT : SHALE;
          const roll = random();
          if (y > top + 2 && roll < 0.09) id = CLOUDSTONE;
          if (y >= bottom - 1 && roll > 0.72) id = PEAT;
          set(x, y, id);
        }
        let lower = bottom;
        // A crumb hanging under the rim gives the underside a torn edge to build from.
        if (random() < 0.16 && inside(x, bottom + 1)) {
          set(x, bottom + 1, PEAT);
          lower = bottom + 1;
        }
        columns.set(x, { top, bottom: lower });
      }
    });

    const homeRow = terrace(START_ISLAND, START_TERRACE.left, START_TERRACE.right, START_TERRACE.clear);
    state.spawn = { x: SPAWN_X, top: homeRow };

    for (let k = 1; k <= BEACON_HEIGHT; k += 1) set(BEACON_X, homeRow - k, BEACON);
    state.beacon = { x: BEACON_X, base: homeRow, top: homeRow - BEACON_HEIGHT };

    SHARD_SPOTS.forEach((spot, mission) => {
      const isle = ISLANDS[spot.island];
      const wanted = Math.max(2, Math.min(width - 3, Math.round(isle.x + spot.dx)));
      const row = islandRow(spot.island, wanted, spot.edge);
      if (!row) return;
      let x = row.x;
      let y = row.y;
      // The rim may leave that column empty; walk inward until a solid face is found.
      let guard = 0;
      while (!BLOCKS[get(x, y)].solid && guard < 4) {
        x += x < isle.x ? 1 : -1;
        guard += 1;
      }
      if (!BLOCKS[get(x, y)].solid) return;
      set(x, y, SHARD);
      state.shards.push({ x, y, taken: false, mission });
    });
  }

  /** The shard record sitting in a cell, if any. */
  function shardAt(x, y) {
    return state.shards.find((s) => s.x === x && s.y === y);
  }

  function touchesBody(x, y, body) {
    return Boolean(body) && x + 1 > body.x && x < body.x + body.w && y + 1 > body.y && y < body.y + body.h;
  }

  /**
   * Put a shard back after one has been spent on a repair: prefer a pocket already emptied (so
   * the campaign stays winnable), else any original face that is clear. Null when none is free.
   */
  function restoreShard(body) {
    const empty = state.shards.filter((s) => s.taken && get(s.x, s.y) === AIR && !touchesBody(s.x, s.y, body));
    if (empty.length > 0) {
      const pocket = empty[Math.floor(random() * empty.length)];
      set(pocket.x, pocket.y, SHARD);
      pocket.taken = false;
      return { x: pocket.x, y: pocket.y, mission: pocket.mission };
    }

    for (let mission = 0; mission < SHARD_SPOTS.length; mission += 1) {
      const spot = SHARD_SPOTS[mission];
      const isle = ISLANDS[spot.island];
      const wanted = Math.max(2, Math.min(width - 3, Math.round(isle.x + spot.dx)));
      const row = islandRow(spot.island, wanted, spot.edge);
      if (!row) continue;
      const { x, y } = row;
      if (get(x, y) !== AIR || touchesBody(x, y, body)) continue;
      set(x, y, SHARD);
      const known = state.shards.find((s) => s.x === x && s.y === y);
      if (known) {
        known.taken = false;
        known.mission = mission;
      } else {
        state.shards.push({ x, y, taken: false, mission });
      }
      return { x, y, mission };
    }
    return null;
  }

  /** Take the block out of a cell; returns what was there (AIR when it cannot be dug). */
  function dig(x, y) {
    if (!inside(x, y)) return AIR;
    const id = get(x, y);
    if (id === AIR || !BLOCKS[id].mine) return AIR;
    set(x, y, AIR);
    const shard = shardAt(x, y);
    if (shard) shard.taken = true;
    return id;
  }

  /** Put a block in an empty cell; false when it is taken. */
  function place(x, y, id) {
    if (!inside(x, y) || get(x, y) !== AIR) return false;
    set(x, y, id);
    return true;
  }

  generate();
  return {
    state,
    get,
    set,
    solid,
    inside,
    dig,
    place,
    topAt,
    bottomAt,
    spawnTop,
    islandRow,
    shardAt,
    restoreShard,
    generate,
    width,
    height,
  };
}
