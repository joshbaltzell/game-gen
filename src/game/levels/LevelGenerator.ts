import type {
  BossType,
  EnemyPlacement,
  HazardPlacement,
  LevelData,
  PlatformData,
  Point,
} from "@/types/game";
import { FEEL, type Feel } from "@/game/physics";
import { seededRandom, type Random } from "@/lib/seededRandom";

/**
 * Builds a level by joining hand-made chunks.
 *
 * Every chunk starts and ends on solid ground, and every jump inside one is within reach of
 * a single jump. `LevelGenerator.test.ts` checks both across many seeds, using the numbers
 * in `physics.ts`. The same seed always gives the same level.
 */

interface PlatformOptions {
  kind: "crumble" | "moving";
  /** Travel in tiles. Negative `dy` goes up. */
  dx?: number;
  dy?: number;
  ms?: number;
}

/** Positions are in tiles from the chunk's left edge. "Above" counts rows up from the ground. */
interface ChunkDef {
  name: string;
  width: number;
  /** First chapter (1 to 3) this chunk can appear in. */
  minDiff: number;
  /** Breathers give the player a rest between harder chunks. */
  role?: "breather" | "combat" | "platforming";
  /** [start, width] */
  ground: [number, number][];
  /** [start, rows above ground, width, options] */
  platforms: [number, number, number, PlatformOptions?][];
  enemies: { tile: number; above: number; type: "walker" | "flyer" | "hopper"; dist?: number }[];
  /** [tile, rows above ground] */
  coins: [number, number][];
  /** [start, width] */
  spikes?: [number, number][];
  springs?: number[];
}

const CHUNKS: ChunkDef[] = [
  // ═══════════════════════════════════════════════════
  // EASY — Difficulty 1+ (appear in all levels)
  // ═══════════════════════════════════════════════════

  // Flat run with coin arc (breather)
  {
    name: "flat_coins",
    width: 8,
    minDiff: 1,
    role: "breather",
    ground: [[0, 8]],
    platforms: [],
    enemies: [],
    coins: [
      [2, 2],
      [4, 2],
      [6, 2],
    ],
  },

  // Reward room — lots of coins, safe ground (breather)
  {
    name: "reward_room",
    width: 10,
    minDiff: 1,
    role: "breather",
    ground: [[0, 10]],
    platforms: [
      [2, 2, 3],
      [6, 2, 3],
    ],
    enemies: [],
    coins: [
      [2, 1],
      [4, 1],
      [6, 1],
      [8, 1],
      [3, 3],
      [7, 3],
    ],
  },

  // Low shelf — easy hop onto a platform for rewards
  {
    name: "low_shelf",
    width: 10,
    minDiff: 1,
    ground: [[0, 10]],
    platforms: [[3, 2, 4]],
    enemies: [],
    coins: [
      [4, 3],
      [6, 3],
    ],
  },

  // Small gap (2 tiles) — baby's first gap jump
  {
    name: "small_gap",
    width: 8,
    minDiff: 1,
    role: "platforming",
    ground: [
      [0, 3],
      [5, 3],
    ],
    platforms: [],
    enemies: [],
    coins: [[4, 2]],
  },

  // First enemy — single easy patrol on flat ground
  {
    name: "first_enemy",
    width: 10,
    minDiff: 1,
    role: "combat",
    ground: [[0, 10]],
    platforms: [[3, 2, 4]],
    enemies: [
      { tile: 6, above: 1, type: "walker", dist: 2 },
    ],
    coins: [
      [4, 3],
      [6, 3],
    ],
  },

  // Step-up-and-down — platforms ascending then descending
  {
    name: "step_up_down",
    width: 12,
    minDiff: 1,
    ground: [
      [0, 3],
      [9, 3],
    ],
    platforms: [
      [3, 2, 3], // 2 tiles above ground
      [6, 3, 3], // 3 tiles above ground (peak)
    ],
    enemies: [],
    coins: [
      [4, 3],
      [7, 4],
    ],
  },

  // Coin staircase — ground with platforms forming a staircase
  {
    name: "coin_stairs",
    width: 10,
    minDiff: 1,
    ground: [[0, 10]],
    platforms: [
      [2, 2, 2],
      [5, 3, 2],
    ],
    enemies: [],
    coins: [
      [3, 3],
      [6, 4],
      [8, 2],
    ],
  },

  // ═══════════════════════════════════════════════════
  // MEDIUM — Difficulty 2+ (appear in levels 2-3)
  // ═══════════════════════════════════════════════════

  // Bridge across void — stepping stones over a gap
  {
    name: "bridge",
    width: 12,
    minDiff: 2,
    role: "platforming",
    ground: [
      [0, 2],
      [10, 2],
    ],
    platforms: [
      [3, 1, 2], // slightly above ground
      [6, 1, 2],
    ],
    enemies: [{ tile: 5, above: 4, type: "flyer" }],
    coins: [
      [4, 2],
      [7, 2],
    ],
  },

  // Enemy alley — ground enemies with overhead escape route
  {
    name: "enemy_alley",
    width: 10,
    minDiff: 2,
    role: "combat",
    ground: [[0, 10]],
    platforms: [[2, 3, 6]],
    enemies: [
      { tile: 4, above: 1, type: "walker", dist: 3 },
      { tile: 7, above: 1, type: "walker", dist: 2 },
    ],
    coins: [
      [4, 4],
      [6, 4],
    ],
  },

  // Tower climb — stacked platforms going up
  {
    name: "tower",
    width: 8,
    minDiff: 2,
    role: "platforming",
    ground: [[0, 8]],
    platforms: [
      [1, 2, 3],
      [4, 4, 3],
      [1, 6, 3],
    ],
    enemies: [],
    coins: [
      [2, 3],
      [5, 5],
      [2, 7],
    ],
  },

  // Wide gap with stepping stone
  {
    name: "wide_gap",
    width: 12,
    minDiff: 2,
    ground: [
      [0, 3],
      [9, 3],
    ],
    platforms: [[5, 1, 2]], // single stepping stone
    enemies: [],
    coins: [
      [6, 3],
      [4, 2],
    ],
  },

  // Safe haven — medium breather with coins
  {
    name: "safe_haven",
    width: 8,
    minDiff: 2,
    role: "breather",
    ground: [[0, 8]],
    platforms: [[2, 2, 4]],
    enemies: [],
    coins: [
      [1, 1],
      [3, 3],
      [5, 3],
      [7, 1],
    ],
  },

  // Platform corridor — no ground, platforms only
  {
    name: "corridor",
    width: 14,
    minDiff: 2,
    role: "platforming",
    ground: [
      [0, 2],
      [12, 2],
    ],
    platforms: [
      [3, 2, 3],
      [7, 2, 3],
      [5, 4, 2], // high reward platform
    ],
    enemies: [],
    coins: [
      [4, 3],
      [8, 3],
      [6, 5],
    ],
  },

  // ═══════════════════════════════════════════════════
  // HARD — Difficulty 3 (appear in level 3 only)
  // ═══════════════════════════════════════════════════

  // Hard breather — coin bonanza before the hard stuff
  {
    name: "hard_breather",
    width: 10,
    minDiff: 3,
    role: "breather",
    ground: [[0, 10]],
    platforms: [
      [1, 2, 3],
      [5, 3, 3],
    ],
    enemies: [],
    coins: [
      [2, 3],
      [4, 1],
      [6, 4],
      [8, 1],
    ],
  },

  // Precision platforms — small platforms over a void
  {
    name: "precision",
    width: 14,
    minDiff: 3,
    role: "platforming",
    ground: [
      [0, 2],
      [12, 2],
    ],
    platforms: [
      [3, 1, 2],
      [6, 2, 2],
      [9, 1, 2],
    ],
    enemies: [
      { tile: 5, above: 4, type: "flyer" },
      { tile: 8, above: 4, type: "flyer" },
    ],
    coins: [
      [4, 2],
      [7, 3],
      [10, 2],
    ],
  },

  // Enemy gauntlet — dodge multiple patrols on ground with overhead escape
  {
    name: "gauntlet",
    width: 14,
    minDiff: 3,
    role: "combat",
    ground: [[0, 14]],
    platforms: [
      [2, 3, 4],
      [8, 3, 4],
    ],
    enemies: [
      { tile: 3, above: 1, type: "walker", dist: 4 },
      { tile: 7, above: 1, type: "walker", dist: 3 },
      { tile: 11, above: 1, type: "walker", dist: 3 },
    ],
    coins: [
      [3, 4],
      [5, 4],
      [9, 4],
      [11, 4],
    ],
  },

  // Zigzag climb and descend
  {
    name: "zigzag",
    width: 14,
    minDiff: 3,
    ground: [
      [0, 3],
      [11, 3],
    ],
    platforms: [
      [2, 2, 3],
      [5, 4, 3],
      [8, 2, 3],
    ],
    enemies: [{ tile: 6, above: 5, type: "walker", dist: 2 }],
    coins: [
      [3, 3],
      [6, 5],
      [9, 3],
    ],
  },

  // Double gap with enemies
  {
    name: "double_gap",
    width: 16,
    minDiff: 3,
    ground: [
      [0, 3],
      [6, 4],
      [13, 3],
    ],
    platforms: [
      [4, 1, 2],  // bridge first gap
      [11, 1, 2], // bridge second gap
    ],
    enemies: [
      { tile: 7, above: 1, type: "walker", dist: 3 },
    ],
    coins: [
      [5, 2],
      [8, 2],
      [12, 2],
    ],
  },

  // ═══════════════════════════════════════════════════
  // EXTRA HARD — Difficulty 2+ and 3 (tighter platforming)
  // ═══════════════════════════════════════════════════

  // Pit run — consecutive small gaps with enemies between
  {
    name: "pit_run",
    width: 16,
    minDiff: 2,
    role: "combat",
    ground: [
      [0, 2],
      [4, 2],
      [8, 2],
      [12, 2],
      [14, 2],
    ],
    platforms: [],
    enemies: [
      { tile: 5, above: 1, type: "walker", dist: 1 },
      { tile: 9, above: 1, type: "walker", dist: 1 },
      { tile: 13, above: 1, type: "walker", dist: 1 },
    ],
    coins: [
      [3, 2],
      [7, 2],
      [11, 2],
    ],
  },

  // Sentry towers — stacked enemies on platforms
  {
    name: "sentry_towers",
    width: 12,
    minDiff: 2,
    role: "combat",
    ground: [[0, 12]],
    platforms: [
      [2, 2, 2],
      [5, 3, 2],
      [8, 2, 2],
    ],
    enemies: [
      { tile: 3, above: 3, type: "walker", dist: 1 },
      { tile: 6, above: 4, type: "walker", dist: 1 },
      { tile: 9, above: 3, type: "walker", dist: 1 },
      { tile: 6, above: 6, type: "flyer" },
    ],
    coins: [
      [3, 4],
      [6, 5],
      [9, 4],
    ],
  },

  // Leap of faith — wide gaps with tiny landing zones
  {
    name: "leap_of_faith",
    width: 16,
    minDiff: 3,
    ground: [
      [0, 2],
      [14, 2],
    ],
    platforms: [
      [4, 1, 1],
      [7, 2, 1],
      [10, 1, 1],
    ],
    enemies: [
      { tile: 6, above: 4, type: "flyer" },
      { tile: 9, above: 3, type: "flyer" },
    ],
    coins: [
      [4, 2],
      [7, 3],
      [10, 2],
    ],
  },

  // Gauntlet v2 — ground enemies with flying sentries above
  {
    name: "gauntlet_v2",
    width: 16,
    minDiff: 3,
    ground: [[0, 16]],
    platforms: [
      [3, 3, 3],
      [9, 3, 3],
    ],
    enemies: [
      { tile: 2, above: 1, type: "walker", dist: 2 },
      { tile: 6, above: 1, type: "walker", dist: 2 },
      { tile: 10, above: 1, type: "walker", dist: 2 },
      { tile: 13, above: 1, type: "walker", dist: 2 },
      { tile: 5, above: 5, type: "flyer" },
      { tile: 11, above: 5, type: "flyer" },
    ],
    coins: [
      [4, 4],
      [7, 2],
      [10, 4],
      [14, 2],
    ],
  },

  // Cascade drop — descending platforms over void
  {
    name: "cascade",
    width: 14,
    minDiff: 3,
    ground: [
      [0, 2],
      [12, 2],
    ],
    platforms: [
      [3, 3, 2],
      [6, 2, 2],
      [9, 1, 2],
    ],
    enemies: [
      { tile: 4, above: 4, type: "flyer" },
      { tile: 7, above: 3, type: "flyer" },
    ],
    coins: [
      [4, 4],
      [7, 3],
      [10, 2],
    ],
  },

  // ═══════════════════════════════════════════════════
  // SET PIECES — spikes, springs, and platforms that move or fall
  // ═══════════════════════════════════════════════════

  // Spring up to a high shelf of treasure
  {
    name: "spring_shelf",
    width: 12,
    minDiff: 1,
    role: "platforming",
    ground: [[0, 12]],
    platforms: [[6, 5, 5]],
    springs: [3],
    enemies: [],
    coins: [
      [3, 4],
      [3, 6],
      [7, 6],
      [8, 6],
      [9, 6],
    ],
  },

  // One strip of spikes with a ledge over the top
  {
    name: "spike_intro",
    width: 10,
    minDiff: 1,
    role: "platforming",
    ground: [[0, 10]],
    platforms: [[3, 2, 4]],
    spikes: [[4, 2]],
    enemies: [],
    coins: [
      [4, 3],
      [5, 3],
    ],
  },

  // A slow ferry over a gap too wide to jump
  {
    name: "ferry",
    width: 16,
    minDiff: 1,
    role: "platforming",
    ground: [
      [0, 3],
      [13, 3],
    ],
    platforms: [[3, 1, 3, { kind: "moving", dx: 7, ms: 3200 }]],
    enemies: [],
    coins: [
      [5, 3],
      [8, 3],
      [11, 3],
    ],
  },

  // Keep running — these ledges fall
  {
    name: "crumble_run",
    width: 16,
    minDiff: 2,
    role: "platforming",
    ground: [
      [0, 2],
      [14, 2],
    ],
    platforms: [
      [3, 1, 2, { kind: "crumble" }],
      [6, 2, 2, { kind: "crumble" }],
      [9, 2, 2, { kind: "crumble" }],
      [12, 1, 2, { kind: "crumble" }],
    ],
    enemies: [],
    coins: [
      [3, 2],
      [6, 3],
      [9, 3],
      [12, 2],
    ],
  },

  // A lift beside a stack of treasure
  {
    name: "lift",
    width: 12,
    minDiff: 2,
    role: "platforming",
    ground: [[0, 12]],
    platforms: [
      [2, 1, 3, { kind: "moving", dy: -4, ms: 2600 }],
      [6, 5, 4],
    ],
    enemies: [{ tile: 8, above: 6, type: "walker", dist: 2 }],
    coins: [
      [6, 6],
      [7, 6],
      [8, 6],
      [9, 6],
    ],
  },

  // Spikes between two hoppers
  {
    name: "hopper_den",
    width: 14,
    minDiff: 2,
    role: "combat",
    ground: [[0, 14]],
    platforms: [[5, 2, 4]],
    spikes: [[6, 2]],
    enemies: [
      { tile: 3, above: 1, type: "hopper", dist: 2 },
      { tile: 11, above: 1, type: "hopper", dist: 2 },
    ],
    coins: [
      [5, 3],
      [6, 3],
      [7, 3],
      [8, 3],
    ],
  },

  // Spike garden — short hops between safe spots
  {
    name: "spike_garden",
    width: 16,
    minDiff: 3,
    role: "platforming",
    ground: [[0, 16]],
    platforms: [],
    spikes: [
      [3, 2],
      [7, 2],
      [11, 2],
    ],
    enemies: [{ tile: 9, above: 4, type: "flyer" }],
    coins: [
      [3, 3],
      [7, 3],
      [11, 3],
    ],
  },

  // Two ferries passing each other
  {
    name: "double_ferry",
    width: 20,
    minDiff: 3,
    role: "platforming",
    ground: [
      [0, 2],
      [18, 2],
    ],
    platforms: [
      [2, 1, 3, { kind: "moving", dx: 5, ms: 2200 }],
      [15, 2, 3, { kind: "moving", dx: -5, ms: 2200 }],
    ],
    enemies: [{ tile: 9, above: 5, type: "flyer" }],
    coins: [
      [6, 3],
      [9, 4],
      [13, 4],
    ],
  },
];

const TILE = 64;
/** Row of the ground's surface. */
const GROUND_ROW = 14;
/** Rows below the lowest ground, deep enough to show what fills the pits. */
const ROWS = 17;
/** The highest that ground can rise above the lowest ground. */
const MAX_LIFT = 3;
/** Rows between the ground and the bottom of a block. Low enough to bump with a plain jump. */
const BLOCK_ROW = 4;
const LEDGE_HEIGHT = 28;

const BOSS_BY_CHAPTER: BossType[] = ["charger", "orbiter", "overlord"];
const ARENA_WIDTH: Record<BossType, number> = { charger: 20, orbiter: 20, overlord: 22 };
/** Ledges in each arena: [start, rows above ground, width]. */
const ARENA_LEDGES: Record<BossType, [number, number, number][]> = {
  charger: [
    [4, 3, 3],
    [13, 3, 3],
  ],
  orbiter: [
    [2, 2, 4],
    [14, 2, 4],
    [8, 4, 4],
  ],
  overlord: [
    [2, 3, 4],
    [16, 3, 4],
    [8, 5, 6],
  ],
};

/** [start, width, rows above the lowest ground] */
type Ground = [number, number, number];

const rowY = (above: number) => (GROUND_ROW - above) * TILE;
/** The floor line for something standing in the row that is `above` rows up. */
const standY = (above: number) => (GROUND_ROW - above + 1) * TILE;
const centerOf = (tile: number, above: number): Point => ({
  x: (tile + 0.5) * TILE,
  y: rowY(above) + TILE / 2,
});

export class LevelGenerator {
  static readonly CHUNK_NAMES = CHUNKS.map((c) => c.name);

  static generate(levelIndex: number, seed: number, style: Pick<Feel, "extraChunks" | "favor"> = FEEL.classic): LevelData {
    const difficulty = Math.min(levelIndex + 1, 3);
    const random = seededRandom(seed + levelIndex * 7919);
    const level = this.emptyLevel(levelIndex);
    const grounds: Ground[] = [];
    let lift = 0;

    // A safe stretch to get used to the controls.
    grounds.push([0, 8, 0]);
    level.collectibles.push(centerOf(5, 1), centerOf(6, 1));
    let x = 8;

    const chunks = this.pickChunks(difficulty, random, style);
    const third = Math.round(chunks.length / 3);
    const signSpots = new Set([0, third + 1, third * 2 + 1]);
    chunks.forEach((chunk, i) => {
      const goal = this.pickLift(lift, random);
      x = this.changeHeight(level, grounds, x, lift, goal, random);
      lift = goal;
      if (i === third || i === third * 2) {
        x = this.addCheckpoint(level, grounds, x, lift);
      }
      if (signSpots.has(i)) x = this.addSign(level, grounds, x, lift);
      this.placeChunk(level, grounds, chunk, x, lift, difficulty, random);
      this.addBlocks(level, chunk, x, lift, random);

      const highest = Math.max(0, ...chunk.platforms.filter((p) => !p[3]).map((p) => p[1]));
      const overhead = chunk.platforms.find((p) => !p[3] && p[1] === highest);
      const spot = overhead
        ? centerOf(x + overhead[0] + overhead[2] / 2 - 0.5, highest + 1 + lift)
        : centerOf(x + chunk.width / 2 - 0.5, 2 + lift);
      if (i === Math.floor(chunks.length / 2)) level.pickups.push({ ...spot, kind: "star" });
      if (i === 1 || i === third * 2 + 1) level.pickups.push({ ...spot, kind: "weapon" });
      if (i === third + 1) level.pickups.push({ ...spot, kind: "heart" });
      x += chunk.width;
    });

    // Rest, refill, and a checkpoint right before the boss, back on low ground.
    x = this.changeHeight(level, grounds, x, lift, 0, random);
    this.fillBlocks(level);
    x = this.addCheckpoint(level, grounds, x, 0);
    level.pickups.push({ ...centerOf(x, 1), kind: "heart" });
    grounds.push([x, 5, 0]);
    x += 5;

    const boss = BOSS_BY_CHAPTER[Math.min(levelIndex, 2)];
    const arenaWidth = ARENA_WIDTH[boss];
    grounds.push([x, arenaWidth, 0]);
    const ledges = ARENA_LEDGES[boss];
    for (const [start, above, width] of ledges) {
      level.platforms.push(this.ledge(x + start, above, width));
    }
    level.arena = {
      left: x * TILE,
      right: (x + arenaWidth) * TILE,
      floorY: rowY(0),
      boss,
      perches: ledges.map(([start, above, width]) => ({
        x: (x + start + width / 2) * TILE,
        y: rowY(above),
      })),
    };
    x += arenaWidth;

    grounds.push([x, 9, 0]);
    x += 9;
    level.exit = { x: (x - 4) * TILE, y: rowY(0) };
    level.width = x * TILE;
    level.platforms.push(...this.joinGround(grounds));
    return level;
  }

  private static emptyLevel(chapterIndex: number): LevelData {
    return {
      width: 0,
      height: ROWS * TILE,
      tileSize: TILE,
      platforms: [],
      slopes: [],
      blocks: [],
      signs: [],
      crystals: [],
      liquidY: rowY(-1.5),
      enemies: [],
      hazards: [],
      springs: [],
      collectibles: [],
      pickups: [],
      checkpoints: [],
      playerStart: { x: 2.5 * TILE, y: rowY(0) },
      exit: { x: 0, y: 0 },
      arena: { left: 0, right: 0, floorY: 0, boss: "charger", perches: [] },
      chapterIndex,
    };
  }

  /** Picks chunks with no repeats close together, and a rest after every three hard ones. */
  private static pickChunks(
    difficulty: number,
    random: Random,
    { extraChunks, favor }: Pick<Feel, "extraChunks" | "favor">,
  ): ChunkDef[] {
    const pool = CHUNKS.filter((c) => c.minDiff <= difficulty);
    const breathers = pool.filter((c) => c.role === "breather");
    const challenges = pool.filter((c) => c.role !== "breather");
    const count = 7 + difficulty * 2 + extraChunks;

    const picked: ChunkDef[] = [];
    let sinceBreather = 0;
    while (picked.length < count) {
      const rest = sinceBreather >= 3;
      const recent = picked.slice(-5);
      const source = rest ? breathers : challenges;
      const fresh = source.filter((c) => !recent.includes(c));
      const options = fresh.length > 0 ? fresh : source;
      // Chunks new to this chapter count twice, so each chapter feels different.
      const weighted = [...options, ...options.filter((c) => c.minDiff === difficulty), ...options.filter((c) => favor && c.role === favor)];
      picked.push(weighted[Math.floor(random() * weighted.length)]);
      sinceBreather = rest ? 0 : sinceBreather + 1;
    }
    return picked;
  }

  private static addCheckpoint(level: LevelData, grounds: Ground[], x: number, lift: number): number {
    grounds.push([x, 3, lift]);
    level.checkpoints.push({ x: (x + 1.5) * TILE, y: rowY(lift) });
    return x + 3;
  }

  private static addSign(level: LevelData, grounds: Ground[], x: number, lift: number): number {
    grounds.push([x, 8, lift]);
    level.signs.push({ x: (x + 1.5) * TILE, y: rowY(lift) });
    level.crystals.push(centerOf(x + 7, 1.6 + lift));
    // Blocks beside every sign, so each level has power-ups whatever chunks it drew.
    (["brick", "prize", "brick"] as const).forEach((kind, i) => {
      level.blocks.push({ x: (x + 3 + i) * TILE, y: rowY(lift + BLOCK_ROW), kind, prize: null });
    });
    return x + 8;
  }

  /** Stays level now and then, so hills have flat stretches between them. */
  private static pickLift(from: number, random: Random): number {
    if (random() < 0.3) return from;
    const options = [-2, -1, 1, 2].map((d) => from + d).filter((l) => l >= 0 && l <= MAX_LIFT);
    return options[Math.floor(random() * options.length)];
  }

  /** Joins two heights with a hillside, or sometimes a cliff that's an easy jump. */
  private static changeHeight(
    level: LevelData,
    grounds: Ground[],
    x: number,
    from: number,
    to: number,
    random: Random,
  ): number {
    if (from === to) return x;
    // Flat ground on both sides keeps enemies and spikes away from the change.
    grounds.push([x, 1, from]);
    x += 1;
    if (random() < 0.75) {
      const width = Math.abs(to - from) * 2;
      level.slopes.push({ x: x * TILE, width: width * TILE, leftY: rowY(from), rightY: rowY(to) });
      x += width;
    }
    grounds.push([x, 2, to]);
    return x + 2;
  }

  /** Hangs a row of blocks over open, flat ground, if this chunk has any. */
  private static addBlocks(level: LevelData, chunk: ChunkDef, x: number, lift: number, random: Random): void {
    const flat = (tile: number) => chunk.ground.some(([s, w]) => tile >= s && tile < s + w);
    const busy = (tile: number) =>
      chunk.platforms.some(([s, , w, o]) => {
        const reach = Math.abs(o?.dx ?? 0);
        return tile >= s - reach - 1 && tile <= s + w + reach;
      }) ||
      (chunk.spikes ?? []).some(([s, w]) => tile >= s - 1 && tile <= s + w) ||
      (chunk.springs ?? []).some((s) => Math.abs(s - tile) <= 2) ||
      chunk.coins.some(([t, above]) => t === tile && above >= BLOCK_ROW - 1);
    const open: number[] = [];
    for (let t = 1; t + 3 < chunk.width; t++) {
      if ([-1, 0, 1, 2, 3].every((d) => flat(t + d) && !busy(t + d))) open.push(t);
    }
    if (open.length === 0) return;
    const start = open[Math.floor(random() * open.length)];
    const row = random() < 0.5 ? (["brick", "prize", "brick"] as const) : (["prize", "brick", "prize"] as const);
    row.forEach((kind, i) => {
      level.blocks.push({ x: (x + start + i) * TILE, y: rowY(lift + BLOCK_ROW), kind, prize: null });
    });
  }

  /** Decides what's in the blocks once they're all placed, so every level gets each power-up it has room for. */
  private static fillBlocks(level: LevelData): void {
    const prizes = level.blocks.filter((b) => b.kind === "prize");
    prizes.forEach((b) => (b.prize = "coin"));
    const at = (share: number, prize: "grow" | "power" | "weapon") => {
      const free = prizes.slice(Math.floor(prizes.length * share)).find((b) => b.prize === "coin");
      if (free) free.prize = prize;
    };
    at(0, "grow");
    at(0.3, "power");
    at(0.6, "grow");
    at(0.8, "weapon");
  }

  private static placeChunk(
    level: LevelData,
    grounds: Ground[],
    chunk: ChunkDef,
    x: number,
    lift: number,
    difficulty: number,
    random: Random,
  ): void {
    for (const [start, width] of chunk.ground) grounds.push([x + start, width, lift]);
    for (const [start, above, width, options] of chunk.platforms) {
      const ledge = this.ledge(x + start, above + lift, width, options);
      const standsOnGround = chunk.ground.some(([s, w]) => start >= s && start + width <= s + w);
      if (ledge.kind === "ledge" && standsOnGround && above <= 4 && width >= 3) ledge.hillTo = rowY(lift);
      level.platforms.push(ledge);
    }
    for (const [start, width] of chunk.spikes ?? []) {
      const hazard: HazardPlacement = { x: (x + start) * TILE, y: rowY(lift), width: width * TILE };
      level.hazards.push(hazard);
    }
    for (const tile of chunk.springs ?? []) {
      level.springs.push({ x: (x + tile + 0.5) * TILE, y: rowY(lift) });
    }
    for (const [tile, above] of chunk.coins) level.collectibles.push(centerOf(x + tile, above + lift));

    for (const e of chunk.enemies) {
      if (random() > 0.6 + difficulty * 0.15) continue;
      level.enemies.push(this.placeEnemy(chunk, e, x, lift, difficulty, random));
    }
  }

  private static placeEnemy(
    chunk: ChunkDef,
    e: ChunkDef["enemies"][number],
    x: number,
    lift: number,
    difficulty: number,
    random: Random,
  ): EnemyPlacement {
    const at = (x + e.tile + 0.5) * TILE;
    if (e.type === "flyer") {
      return { x: at, y: rowY(e.above + lift) + TILE / 2, kind: "flyer", minX: at - 2 * TILE, maxX: at + 2 * TILE };
    }
    // Keep it on whatever it stands on, and out of any spikes.
    const surfaces: [number, number][] =
      e.above === 1
        ? this.joinTiles(chunk.ground)
        : chunk.platforms.filter((p) => p[1] === e.above - 1).map((p) => [p[0], p[2]]);
    const [start, width] = surfaces.find(([s, w]) => e.tile >= s && e.tile < s + w) ?? [e.tile, 1];
    let min = Math.max(start, e.tile - (e.dist ?? 3));
    let max = Math.min(start + width, e.tile + 1 + (e.dist ?? 3));
    if (e.above === 1) {
      for (const [s, w] of chunk.spikes ?? []) {
        if (s + w <= e.tile) min = Math.max(min, s + w);
        if (s > e.tile) max = Math.min(max, s);
      }
    }
    const hops = e.type === "hopper" || (difficulty === 3 && random() < 0.5);
    return {
      x: at,
      y: standY(e.above + lift),
      kind: hops ? "hopper" : "walker",
      minX: (x + min) * TILE,
      maxX: (x + max) * TILE,
    };
  }

  private static ledge(x: number, above: number, width: number, options?: PlatformOptions): PlatformData {
    return {
      x: x * TILE,
      y: rowY(above),
      width: width * TILE,
      height: LEDGE_HEIGHT,
      kind: options?.kind ?? "ledge",
      ...(options?.kind === "moving" && {
        move: {
          dx: (options.dx ?? 0) * TILE,
          dy: (options.dy ?? 0) * TILE,
          ms: options.ms ?? 2500,
        },
      }),
    };
  }

  private static joinTiles(spans: [number, number][]): [number, number][] {
    const joined: [number, number][] = [];
    for (const [start, width] of [...spans].sort((a, b) => a[0] - b[0])) {
      const last = joined[joined.length - 1];
      if (last && start <= last[0] + last[1]) {
        last[1] = Math.max(last[1], start + width - last[0]);
      } else {
        joined.push([start, width]);
      }
    }
    return joined;
  }

  /** Merges touching ground so the player never catches on a seam. */
  private static joinGround(grounds: Ground[]): PlatformData[] {
    return Array.from({ length: MAX_LIFT + 1 }, (_, lift) =>
      this.joinTiles(grounds.filter((g) => g[2] === lift).map(([start, width]) => [start, width])).map(
        ([start, width]) => ({
          x: start * TILE,
          y: rowY(lift),
          width: width * TILE,
          height: (ROWS - GROUND_ROW + lift) * TILE,
          kind: "ground" as const,
        }),
      ),
    ).flat();
  }
}
