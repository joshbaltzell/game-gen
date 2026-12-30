import { hashString, seededRandom } from "@/lib/seededRandom";
import { GROOVES, HOOK_STEPS, LEADS, SCALES, type Song } from "@/types/music";
import type { GameSession } from "../session";

/** Where notes can start in two bars. Repeated rhythms are what make a tune stick. */
const RHYTHMS = ["x.x.xx.xx.x.x...", "x..x..x.x..x..x.", "xxx.x.x.xxx.x...", "x.xxx...x.xxx...", "xx.xx.x.xx.xx...", "x...x.x.x...xxx."];

/** The game's song. Older games have none written down, so their words make one up. */
export function songFor({ story, entries }: Pick<GameSession, "story" | "entries">): Song {
  if (story?.design?.song) return story.design.song;
  const random = seededRandom(hashString(`song ${JSON.stringify(entries)}`));
  const pick = <T>(from: readonly T[]) => from[Math.floor(random() * from.length)];
  const hook = (start: number) => {
    let step = start;
    const rhythm = pick(RHYTHMS);
    return Array.from({ length: HOOK_STEPS }, (_, i) => {
      if (rhythm[i] !== "x") return 0;
      const now = step;
      step = Math.min(9, Math.max(1, step + pick([-2, -1, -1, 1, 1, 2, 3])));
      return now;
    });
  };
  return {
    key: Math.floor(random() * 12),
    scale: pick(SCALES),
    groove: pick(GROOVES),
    lead: pick(LEADS),
    tempo: 100 + Math.floor(random() * 56),
    chords: pick([
      [1, 5, 6, 4],
      [1, 4, 1, 5],
      [1, 6, 4, 5],
      [1, 7, 6, 5],
      [1, 3, 4, 5],
    ]),
    hookA: hook(pick([1, 3, 5])),
    hookB: hook(pick([5, 6, 8])),
  };
}
