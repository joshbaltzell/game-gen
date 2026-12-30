/**
 * Layouts of the sprite sheets: the hero on one, everyone and everything else on another.
 *
 * One image costs a fraction of one call per sprite, and the whole cast shares a style.
 * The prompt builder and the slicer both read this table, so they can't disagree.
 */

export const CAST_COLS = 6;
export const CAST_ROWS = 4;

export interface CastCell {
  /** Phaser texture key. */
  key: string;
  /** Height in game pixels once sliced. Width follows the drawing's proportions. */
  height: number;
  /** Sprites in a group share one scale, so a hero doesn't change size between poses. */
  group?: string;
}

const cell = (key: string, height: number, group?: string): CastCell => ({ key, height, group });

/** The hero, alone on a sheet, so there is room for a smooth run. */
export const HERO_CELLS: CastCell[] = [
  "idle-0", "idle-1", "run-0", "run-1", "run-2", "run-3",
  "run-4", "run-5", "run-6", "run-7", "skid", "duck",
  "rise", "peak", "fall", "land", "attack-0", "attack-1",
  "attack-2", "air-attack", "hurt", "glide", "cheer-0", "cheer-1",
].map((pose) => cell(`hero-${pose}`, 76, "hero"));

export const CAST_CELLS: CastCell[] = [
  cell("sidekick-0", 44, "sidekick"),
  cell("sidekick-1", 44, "sidekick"),
  cell("walker-0", 58, "walker"),
  cell("walker-1", 58, "walker"),
  cell("walker-2", 58, "walker"),
  cell("power-up", 44),

  cell("flyer-0", 54, "flyer"),
  cell("flyer-1", 54, "flyer"),
  cell("flyer-2", 54, "flyer"),
  cell("hopper-0", 58, "hopper"),
  cell("hopper-1", 58, "hopper"),
  cell("heart", 36),

  cell("boss-charger", 124, "charger"),
  cell("boss-charger-act", 124, "charger"),
  cell("boss-orbiter", 118, "orbiter"),
  cell("boss-orbiter-act", 118, "orbiter"),
  cell("boss-overlord", 138, "overlord"),
  cell("boss-overlord-rage", 138, "overlord"),

  cell("collectible", 36),
  cell("weapon-icon", 44),
  cell("grow-item", 44),
  // This game's three superpowers. These stand in for the whole effect, so they're drawn large.
  cell("power-0", 60),
  cell("power-1", 60),
  cell("power-2", 60),
];

/** Games saved after the hero got a separate sheet, but before superpowers. */
export const SECOND_CAST_CELLS: CastCell[] = [
  ...CAST_CELLS.slice(0, 20),
  cell("hazard", 40),
  cell("checkpoint", 84),
  cell("grow-item", 44),
  cell("glide-item", 44),
];

/** Games saved before the hero had a separate sheet. */
export const OLD_CAST_CELLS: CastCell[] = [
  cell("hero-idle", 76, "hero"),
  cell("hero-run-0", 76, "hero"),
  cell("hero-run-1", 76, "hero"),
  cell("hero-run-2", 76, "hero"),
  cell("hero-jump", 76, "hero"),
  cell("hero-attack", 76, "hero"),

  cell("sidekick-0", 44, "sidekick"),
  cell("sidekick-1", 44, "sidekick"),
  cell("walker-0", 58, "walker"),
  cell("walker-1", 58, "walker"),
  cell("flyer-0", 54, "flyer"),
  cell("flyer-1", 54, "flyer"),

  cell("hopper-0", 58, "hopper"),
  cell("hopper-1", 58, "hopper"),
  cell("boss-charger", 124),
  cell("boss-orbiter", 118),
  cell("boss-overlord", 138, "overlord"),
  cell("boss-overlord-rage", 138, "overlord"),

  cell("collectible", 36),
  cell("heart", 36),
  cell("power-up", 44),
  cell("weapon-icon", 44),
  cell("hazard", 40),
  cell("checkpoint", 84),
];
