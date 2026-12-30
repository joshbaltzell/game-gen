import type { GameDesign } from "./design";

export interface ChapterData {
  chapterNumber: number;
  title: string;
  narrative: string;
  objective: string;
  /** Scenery for this chapter's backdrop. */
  levelDescription: string;
  /** What this chapter's regular enemy looks like. */
  enemyDescription: string;
  bossName: string;
  /** What this chapter's boss looks like. */
  bossDescription: string;
  /** One line the boss says when the fight starts. */
  bossTaunt: string;
}

export interface StoryData {
  title: string;
  chapters: ChapterData[];
  epilogue: string;
  /** Missing from games saved before levels were designed around the words. */
  design?: GameDesign;
}
