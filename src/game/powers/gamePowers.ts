import { hashString, seededRandom } from "@/lib/seededRandom";
import { POWER_IDS, powerInfo, type GamePower, type PowerId } from "@/types/powers";
import type { GameSession } from "../session";

export const plainPower = (id: PowerId): GamePower => ({ id, name: powerInfo(id).name, look: powerInfo(id).look });

/** The powers in a game, one per chapter. Older games have none written down, so their words pick some. */
export function powersFor(session: Pick<GameSession, "story" | "entries">): GamePower[] {
  const written = session.story?.design?.chapters.map((c) => c.power).filter((p): p is GamePower => !!p) ?? [];
  if (written.length > 0) return written;
  const random = seededRandom(hashString(JSON.stringify(session.entries)));
  const pool = [...POWER_IDS];
  return [0, 1, 2].map(() => plainPower(pool.splice(Math.floor(random() * pool.length), 1)[0]));
}
