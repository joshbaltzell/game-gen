import type { FeelId } from "./feel";
import type { Song } from "./music";
import type { GamePower } from "./powers";

/**
 * How the player's words change play, chosen by the story model from fixed menus.
 * Fixed choices mean the engine can support, and test, every possible answer.
 */
export const WEAPON_STYLES = ["shoot", "return", "swing", "lob", "bounce", "spread"] as const;
export const TWISTS = ["none", "low_gravity", "windy", "slippery", "dark", "bouncy"] as const;
export const WEATHERS = ["none", "rain", "snow", "leaves", "embers", "bubbles", "sparkles"] as const;

export type WeaponStyle = (typeof WEAPON_STYLES)[number];
export type Twist = (typeof TWISTS)[number];
export type Weather = (typeof WEATHERS)[number];

export interface ChapterDesign {
  twist: Twist;
  weather: Weather;
  /** What fills the pits, such as "Lava Fondue". */
  liquidName: string;
  liquidColor: string;
  enemyName: string;
  /** Jokes and hints on signposts. */
  signs: string[];
  /** Shouted by the boss during the fight. */
  bossQuips: string[];
  /** The superpower this chapter starts with. Missing from older games. */
  power?: GamePower;
}

export interface GameDesign {
  /** What the hero looks like, for the artist. Missing from older games. */
  heroLook?: string;
  weaponStyle: WeaponStyle;
  weaponColor: string;
  growName: string;
  /** Only in older games, where every hero found a cape. */
  glideName?: string;
  feel?: FeelId;
  song?: Song;
  chapters: ChapterDesign[];
}
