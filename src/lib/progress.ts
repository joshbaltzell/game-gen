/** Best results for each game, kept in this browser. */
export interface Progress {
  /** Best stars for each chapter. 0 means not finished yet. */
  stars: number[];
  bestScore: number;
}

const key = (gameId: string) => `progress:${gameId}`;
const EMPTY: Progress = { stars: [0, 0, 0], bestScore: 0 };

export function readProgress(gameId: string): Progress {
  try {
    const saved = JSON.parse(localStorage.getItem(key(gameId)) ?? "null") as Partial<Progress> | null;
    if (!Array.isArray(saved?.stars)) return EMPTY;
    return { stars: [0, 1, 2].map((i) => Number(saved.stars![i]) || 0), bestScore: Number(saved.bestScore) || 0 };
  } catch {
    return EMPTY;
  }
}

export function recordChapter(gameId: string, chapter: number, stars: number, score: number): Progress {
  const before = readProgress(gameId);
  const next = {
    stars: before.stars.map((s, i) => (i === chapter ? Math.max(s, stars) : s)),
    bestScore: Math.max(before.bestScore, score),
  };
  try {
    localStorage.setItem(key(gameId), JSON.stringify(next));
  } catch {
    // Private browsing can refuse storage. Losing a best score isn't worth an error.
  }
  return next;
}

export function clearProgress(gameId: string): void {
  try {
    localStorage.removeItem(key(gameId));
  } catch {
    // Nothing to clean up if storage isn't available.
  }
}
