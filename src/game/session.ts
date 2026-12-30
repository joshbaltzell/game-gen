import type { SpriteImages } from "@/lib/art/sliceSheets";
import type { FeelId } from "@/types/feel";
import type { PowerId } from "@/types/powers";
import type { StoryData } from "@/types/story";
import type { WeaponType } from "@/types/game";

/** Everything the engine needs to run one generated game. */
export interface GameSession {
  themeId: string;
  entries: Record<string, string>;
  story: StoryData | null;
  /** Decides the level layouts. The same seed always gives the same levels. */
  seed: number;
  /** Null means the art failed or was skipped, and stand-in art is used. */
  sprites: SpriteImages | null;
  backdrops: HTMLCanvasElement[] | null;
  /** Overrides from the developer page. */
  dev?: { power?: PowerId; feel?: FeelId; all?: boolean };
}

/** Where to pick up again after running out of hearts. */
export interface ResumePoint {
  /** Index into the level's checkpoints. -1 is the start of the level. */
  checkpoint: number;
  score: number;
  weapon: WeaponType | null;
  /** Indexes of coins already collected. */
  collected: number[];
  /** Indexes of power crystals already opened, and of blocks already emptied or broken. */
  opened: number[];
  usedBlocks: number[];
  heartsLost: number;
  elapsedMs: number;
}

export interface LevelStart {
  chapter: number;
  score: number;
  weapon: WeaponType | null;
  resume: ResumePoint | null;
}

export interface LevelResult {
  chapter: number;
  score: number;
  weapon: WeaponType;
  coins: number;
  totalCoins: number;
  heartsLost: number;
  elapsedMs: number;
  stars: number;
}

/** One star for finishing, one for most of the coins, one for staying healthy. */
export function countStars(coins: number, totalCoins: number, heartsLost: number): number {
  const collector = totalCoins > 0 && coins / totalCoins >= 0.8;
  const careful = heartsLost <= 1;
  return 1 + (collector ? 1 : 0) + (careful ? 1 : 0);
}
