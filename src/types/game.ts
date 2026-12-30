/** All positions are in world pixels. `y` is a top edge for platforms and a floor line for things that stand. */

export type PlatformKind =
  /** Solid from every side. */
  | "ground"
  | "wall"
  /** Can be jumped through from below. */
  | "ledge"
  | "crumble"
  | "moving";

export interface PlatformData {
  x: number;
  y: number;
  width: number;
  height: number;
  kind: PlatformKind;
  /** How far a moving platform travels from its start, and how long one way takes. */
  move?: { dx: number; dy: number; ms: number };
  /** Drawn as the top of a hill that stands behind the action, down to this height. */
  hillTo?: number;
}

/** A hillside the hero walks up or down. Joins two stretches of ground. */
export interface SlopeData {
  x: number;
  width: number;
  /** Surface height at each end. */
  leftY: number;
  rightY: number;
}

export type BlockKind = "prize" | "brick";
export type BlockPrize = "coin" | "grow" | "power" | "weapon";

/** A solid block to bump from below. `x` and `y` are its top left corner. */
export interface BlockPlacement extends Point {
  kind: BlockKind;
  prize: BlockPrize | null;
}

export type EnemyKind = "walker" | "flyer" | "hopper";

export interface EnemyPlacement {
  x: number;
  y: number;
  kind: EnemyKind;
  /** The stretch this enemy stays inside. */
  minX: number;
  maxX: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface HazardPlacement extends Point {
  width: number;
}

export type WeaponType = "fireball" | "boomerang" | "wave" | "lob" | "bounce" | "spread";
export type BossType = "charger" | "orbiter" | "overlord";
export type PickupKind = "star" | "weapon" | "heart" | "grow" | "power" | "snack";

export interface PickupPlacement extends Point {
  kind: PickupKind;
}

export interface ArenaData {
  left: number;
  right: number;
  floorY: number;
  boss: BossType;
  /** Tops of the ledges a jumping boss can use. */
  perches: Point[];
}

export interface LevelData {
  /** World size in pixels. */
  width: number;
  height: number;
  tileSize: number;
  platforms: PlatformData[];
  slopes: SlopeData[];
  blocks: BlockPlacement[];
  /** Where signposts stand. */
  signs: Point[];
  /** Locked prizes that open when the hero uses a superpower beside them. */
  crystals: Point[];
  /** Top of whatever fills the pits. */
  liquidY: number;
  enemies: EnemyPlacement[];
  hazards: HazardPlacement[];
  springs: Point[];
  collectibles: Point[];
  pickups: PickupPlacement[];
  checkpoints: Point[];
  playerStart: Point;
  exit: Point;
  arena: ArenaData;
  chapterIndex: number;
}
