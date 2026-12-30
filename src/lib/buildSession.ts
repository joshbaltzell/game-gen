"use client";

import { sliceCast, sliceHero, sliceOldCast, sliceSecondCast, sliceWorld } from "@/lib/art/sliceSheets";
import { hashString } from "@/lib/seededRandom";
import { worldSheetFor, type SavedGame } from "@/lib/games";
import type { GameSession } from "@/game/session";

/** Turns a saved game into something the engine can run. Missing art falls back to stand-ins. */
export async function buildSession(game: SavedGame): Promise<GameSession> {
  const chapters = game.story.chapters.length;
  const standInWorld = () => sliceWorld(worldSheetFor(game.themeId), chapters).catch(() => null);
  const hasPowers = game.story.design?.chapters.some((c) => c.power);
  const cut = game.hero === undefined ? sliceOldCast : hasPowers ? sliceCast : sliceSecondCast;
  const [hero, cast, backdrops] = await Promise.all([
    game.hero ? sliceHero(game.hero).catch(() => null) : null,
    game.cast ? cut(game.cast).catch(() => null) : null,
    game.world ? sliceWorld(game.world, chapters).catch(standInWorld) : standInWorld(),
  ]);
  return {
    themeId: game.themeId,
    entries: game.entries,
    story: game.story,
    seed: hashString(JSON.stringify([game.themeId, game.story.title, Object.values(game.entries)])),
    sprites: hero || cast ? { ...hero, ...cast } : null,
    backdrops,
  };
}
