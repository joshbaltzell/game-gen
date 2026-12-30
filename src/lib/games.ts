import type { StoryData } from "@/types/story";
import fantasy from "@/data/samples/fantasy.json";
import jungle from "@/data/samples/jungle.json";
import space from "@/data/samples/space.json";
import underwater from "@/data/samples/underwater.json";
import waffle from "@/data/samples/waffle.json";

export interface SavedGame {
  id: string;
  createdAt: number;
  themeId: string;
  entries: Record<string, string>;
  story: StoryData;
  /** Art sheets, as data URLs or paths. Null if that sheet couldn't be made. */
  /** Missing from older games, whose hero is on the cast sheet. */
  hero?: string | null;
  cast: string | null;
  world: string | null;
  /** Small picture for the cartridge label. */
  cover: string | null;
}

/** What the shelf needs. Leaves out the large art sheets. */
export type GameSummary = Pick<SavedGame, "id" | "createdAt" | "themeId" | "cover"> & { title: string };

export const worldSheetFor = (themeId: string) => `/samples/${themeId}-world.webp`;

/** Games that ship with the app, made with the same form players use. The first one is featured. */
export const SAMPLES: SavedGame[] = Object.entries({ waffle, jungle, space, fantasy, underwater }).map(
  ([name, sample]) => ({
    ...(sample as Pick<SavedGame, "themeId" | "entries" | "story">),
    id: `sample-${name}`,
    createdAt: 0,
    hero: `/samples/${name}-hero.webp`,
    cast: `/samples/${name}-cast.webp`,
    world: `/samples/${name}-world.webp`,
    cover: `/samples/${name}-cover.webp`,
  }),
);

const DATABASE = "game-generator";
const STORE = "games";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      // Waiting for the transaction, not just the request, means the data is really stored.
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = transaction.onabort = () => reject(transaction.error ?? request.error);
    });
  } finally {
    db.close();
  }
}

export async function saveGame(game: SavedGame): Promise<void> {
  await run("readwrite", (store) => store.put(game));
}

export async function deleteGame(id: string): Promise<void> {
  await run("readwrite", (store) => store.delete(id));
}

export async function loadGame(id: string): Promise<SavedGame | null> {
  const sample = SAMPLES.find((s) => s.id === id);
  if (sample) return sample;
  return (await run<SavedGame | undefined>("readonly", (store) => store.get(id))) ?? null;
}

export async function listGames(): Promise<GameSummary[]> {
  const games = await run<SavedGame[]>("readonly", (store) => store.getAll());
  return games
    .sort((a, b) => b.createdAt - a.createdAt)
    .map(({ id, createdAt, themeId, cover, story }) => ({ id, createdAt, themeId, cover, title: story.title }));
}
