// Upfall Isle: every tuning number of the sky sandbox sits here, so the rules and the painter
// never disagree about a size. Lengths are in tiles, times in seconds, colours as hex strings.

/** The clock the simulation advances by. */
export const STEP = 1 / 60;
/** The surface everything is laid out on, in pixels. */
export const VIEW = { width: 1024, height: 640 };
/** Pixels per block. */
export const TILE = 32;
/** The open sky, in tiles: 84 across, 92 down. */
export const WORLD = { width: 84, height: 92 };

/** The seven lights that wake the beacon. */
export const SHARD_TOTAL = 7;
/** The three hearts a climber carries. */
export const HEART_TOTAL = 3;

// Block ids. Air is the empty cell; the rest are the handful of materials the isles are made of.
export const AIR = 0;
export const BLOOM = 1;
export const PEAT = 2;
export const SHALE = 3;
export const CLOUDSTONE = 4;
export const SHARD = 5;
export const BEACON = 6;

/**
 * The block table: display name, the three shades a face is built from, whether the cell stops a
 * body, whether a pick can take it, whether it glows, the seconds a pick needs (at full strength),
 * the material it yields into the pack (0 for none) and the colour of its chips.
 */
export const BLOCKS = [
  { name: 'Air', base: null, light: null, dark: null, solid: false, mine: false, glow: false, hardness: 0, yields: 0, chip: null },
  { name: 'Bloom', base: '#6bbf73', light: '#9ce089', dark: '#3f7f4e', solid: true, mine: true, glow: false, hardness: 0.28, yields: BLOOM, chip: '#8fd67c' },
  { name: 'Peat', base: '#a56a45', light: '#c98a5e', dark: '#71452e', solid: true, mine: true, glow: false, hardness: 0.36, yields: PEAT, chip: '#b97b50' },
  { name: 'Shale', base: '#5d6078', light: '#8286a3', dark: '#3d4054', solid: true, mine: true, glow: false, hardness: 0.5, yields: SHALE, chip: '#7d819e' },
  { name: 'Cloudstone', base: '#a9dcf0', light: '#e4f8ff', dark: '#6ea9c4', solid: true, mine: true, glow: true, hardness: 0.42, yields: CLOUDSTONE, chip: '#d7f3ff' },
  { name: 'Star shard', base: '#ffd15c', light: '#fff6c9', dark: '#d19322', solid: true, mine: true, glow: true, hardness: 0.62, yields: 0, chip: '#ffe792' },
  { name: 'Beacon', base: '#564f78', light: '#8f86bc', dark: '#332f4c', solid: true, mine: false, glow: true, hardness: 0, yields: 0, chip: null },
];

/** The four blocks a climber can set down, in hotbar order. */
export const HOTBAR = [PEAT, SHALE, BLOOM, CLOUDSTONE];

/** What the pack holds at the start of a climb. */
export const START_STOCK = { [PEAT]: 14, [SHALE]: 10, [BLOOM]: 8, [CLOUDSTONE]: 3 };

/**
 * The floating isles: name, middle (tiles) and the two radii of the lens. They are placed so a
 * flipped climber can carry from one underside to the next. Hearth is home: its levelled crown
 * carries the beacon and the spawn.
 */
export const ISLANDS = [
  { name: 'Hearth', x: 42, y: 66, rx: 13, ry: 4.6 },
  { name: 'Skiff', x: 24, y: 50, rx: 8, ry: 3.2 },
  { name: 'Lantern', x: 48, y: 36, rx: 10, ry: 3.8 },
  { name: 'Drift', x: 66, y: 48, rx: 9, ry: 3.6 },
  { name: 'Crown', x: 62, y: 20, rx: 9, ry: 3.4 },
  { name: 'Sump', x: 28, y: 82, rx: 9, ry: 4.0 },
  { name: 'Shelf', x: 70, y: 72, rx: 8, ry: 3.4 },
  { name: 'Halo', x: 33, y: 22, rx: 7, ry: 3.0 },
  { name: 'Underbell', x: 52, y: 84, rx: 8, ry: 3.2 },
];

/** Where the climb begins. */
export const START_ISLAND = 0;
/** The beacon's column on the Hearth. */
export const BEACON_X = 42;
/** The spawn column, a little along the same terrace. */
export const SPAWN_X = 47;
/** The beacon pillar's height in blocks. */
export const BEACON_HEIGHT = 3;
/** The levelled crown shared by beacon and spawn, and the air kept clear above it. */
export const START_TERRACE = { left: BEACON_X - 2, right: SPAWN_X + 2, clear: 4 };

/**
 * The seven shard pockets: the isle, the offset from its middle, and whether the shard is set in
 * the top row or in the underside row (the half only a flipped climber can work).
 */
export const SHARD_SPOTS = [
  { island: 0, dx: -9, edge: 'top' },
  { island: 1, dx: 2, edge: 'top' },
  { island: 2, dx: 5, edge: 'top' },
  { island: 3, dx: -4, edge: 'bottom' },
  { island: 4, dx: 1, edge: 'top' },
  { island: 5, dx: 3, edge: 'bottom' },
  { island: 8, dx: 0, edge: 'bottom' },
];

/** The name of each shard hunt, in the same order as the pockets. */
export const SHARD_MISSIONS = [
  'First Light',
  "Skiff's Edge",
  'Lantern Run',
  'Under Drift',
  'Crown Ascent',
  'Sump Below',
  'The Last Ember',
];

/** The climber's body and how it moves. */
export const PLAYER = {
  width: 0.8,
  height: 1.8,
  speed: 7.4,
  jump: 12.8,
  gravity: 34,
  maxFall: 30,
  reach: 5.2,
  /** One tile of terrain is walked over without a jump. */
  step: 1,
};

/** The cooldown between two flips of gravity. */
export const FLIP_EVERY = 0.5;
/** How long the climber's sprite takes to roll over. */
export const FLIP_ANIM = 0.24;
/** The nudge toward the new floor when gravity turns. */
export const FLIP_BOOST = 2.6;
/** The lifetime of the flip shockwave. */
export const FLIP_PULSE = 0.55;
/** The grace period for a jump after stepping off a ledge. */
export const COYOTE_TIME = 0.09;
/** The share of the rise kept when jump is released early. */
export const JUMP_CUT = 0.52;
/** Minimum gap between two held placements. */
export const PLACE_EVERY = 0.16;
/** How long a status line sits on the ribbon. */
export const MESSAGE_TIME = 2.2;
/** The life of a floating score word. */
export const FLOAT_TIME = 0.95;
/** Screen kick on a flip, and on losing a heart. */
export const SHAKE_FLIP = 0.24;
export const SHAKE_HURT = 0.72;

/** Air: the tank, the open-sky drain and the refills when standing and after a loss. */
export const AIR_MAX = 100;
export const AIR_DRAIN = 4.4;
export const AIR_REFILL = 26;
export const AIR_RECOVER = 62;
/** Pick: its life, what a block and a shard cost it, and where the repair offer appears. */
export const PICK_MAX = 100;
export const PICK_LOW = 30;
export const PICK_COST_BLOCK = 2.2;
export const PICK_COST_SHARD = 3.5;
/** A spent pick still mines, just this much slower. */
export const PICK_BARE = 3;

export const SCORE = { mine: 5, place: 4, shard: 250, heart: 150, flip: 15, timeRate: 3, timeCap: 300 };

/** Storage keys: the best score, and the voice on or off. */
export const BEST_KEY = 'upfall-isle-best';
export const VOICE_KEY = 'upfall-isle-voice';

/** Screen rectangles the painter draws and the pointer hit-tests read. */
export const UI = {
  hotbar: { size: 54, gap: 9, y: VIEW.height - 82 },
  flip: { x: VIEW.width - 72, y: VIEW.height - 70, r: 36 },
  voice: { x: VIEW.width - 304, y: 16, w: 40, h: 40 },
  repair: { x: 16, y: 190, w: 338, h: 40 },
  restart: { x: VIEW.width / 2 - 115, y: 496, w: 230, h: 54 },
  help: { x: 20, y: VIEW.height - 22 },
};
