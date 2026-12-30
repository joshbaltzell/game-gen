import type { Theme } from "@/types/madlibs";
import type { StoryData } from "@/types/story";
import { TWISTS, WEAPON_STYLES, WEATHERS, type GameDesign } from "@/types/design";
import { FEELS } from "@/types/feel";
import { GROOVES, HOOK_STEPS, LEADS, SCALES, type Song } from "@/types/music";
import { POWER_IDS, powerInfo, type GamePower } from "@/types/powers";
import { checkBlockedWords } from "@/data/blockedWords";
import { getOpenAIClient } from "./openai";
import { MODERATION_MODEL } from "./models";

/** Keeps only the theme's own fields, trimmed and cut to length. Null if any is missing. */
export function cleanEntries(theme: Theme, raw: unknown): Record<string, string> | null {
  if (!raw || typeof raw !== "object") return null;
  const source = raw as Record<string, unknown>;
  const clean: Record<string, string> = {};
  for (const blank of theme.blanks) {
    const value = source[blank.id];
    if (typeof value !== "string") return null;
    const text = value.replace(/\s+/g, " ").trim().slice(0, blank.maxLength);
    if (!text) return null;
    clean[blank.id] = text;
  }
  return clean;
}

const LIMITS = { title: 80, short: 200, long: 1200 };

/** Undefined if there's no real tune, so the game writes its own instead. */
function cleanSong(raw: unknown): Song | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const from = raw as Record<string, unknown>;
  const whole = (value: unknown, min: number, max: number, fallback: number) =>
    typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback;
  /** The model writes "1 0 3 5". A story sent back for its art already has a list. */
  const line = (value: unknown, count: number, min: number, max: number) => {
    const list: unknown[] = typeof value === "string" ? (value.match(/\d+/g) ?? []).map(Number) : Array.isArray(value) ? value : [];
    return Array.from({ length: count }, (_, i) => whole(list[i], min, max, min));
  };
  const hookA = line(from.hookA, HOOK_STEPS, 0, 10);
  const hookB = line(from.hookB, HOOK_STEPS, 0, 10);
  const tuneful = (hook: number[]) => new Set(hook.filter((n) => n > 0)).size >= 3;
  const { scale, groove, lead } = from as Partial<Song>;
  if (!tuneful(hookA) || !SCALES.includes(scale!) || !GROOVES.includes(groove!) || !LEADS.includes(lead!)) return undefined;
  return {
    scale: scale!,
    groove: groove!,
    lead: lead!,
    tempo: whole(from.tempo, 84, 176, 124),
    key: whole(from.key, 0, 11, 0),
    chords: line(from.chords, 4, 1, 7),
    hookA,
    hookB: tuneful(hookB) ? hookB : [...hookA].reverse(),
  };
}

/** Names from the story's own format. Broader patterns also catch player words such as "McStinky". */
const FIELD_NAME = /\b(sign|quip|boss|twist|power|enemy|liquid|weapon|hook|grow|hero|level)[A-Z]/;

/** Fills anything missing or odd with a safe default, so a bad design never costs the player their story. */
export function cleanDesign(raw: unknown, chapterCount: number): GameDesign | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const from = raw as Record<string, unknown>;
  const oneOf = <T extends string>(options: readonly T[], value: unknown): T =>
    options.includes(value as T) ? (value as T) : options[0];
  const name = (value: unknown, fallback: string, max = 40) =>
    (typeof value === "string" && value.trim().slice(0, max)) || fallback;
  const color = (value: unknown, fallback: string) =>
    typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
  /** Models sometimes pad with field names, like "bossQuips". Real lines have spaces and no field names. */
  const line = (value: unknown) => {
    const real = typeof value === "string" && /\S\s+\S/.test(value) && !FIELD_NAME.test(value);
    return real ? value.trim().slice(0, 120) : "";
  };
  const chapters = Array.isArray(from.chapters) ? from.chapters : [];
  const used = new Set<string>();
  /** Three different powers, whatever the model says. Older stories have none, and stay that way. */
  const power = (value: unknown): GamePower | undefined => {
    if (!value || typeof value !== "object") return undefined;
    const p = value as Record<string, unknown>;
    let id = oneOf(POWER_IDS, p.id);
    if (used.has(id)) id = POWER_IDS.find((other) => !used.has(other))!;
    used.add(id);
    return { id, name: name(p.name, powerInfo(id).name), look: name(p.look, powerInfo(id).look, 120) };
  };
  return {
    heroLook: name(from.heroLook, "", 300) || undefined,
    weaponStyle: oneOf(WEAPON_STYLES, from.weaponStyle),
    weaponColor: color(from.weaponColor, "#ffc629"),
    growName: name(from.growName, "Power Snack"),
    feel: oneOf(FEELS, from.feel),
    song: cleanSong(from.song),
    chapters: Array.from({ length: chapterCount }, (_, i) => {
      const c = (chapters[i] ?? {}) as Record<string, unknown>;
      return {
        twist: oneOf(TWISTS, c.twist),
        weather: oneOf(WEATHERS, c.weather),
        liquidName: name(c.liquidName, "Goo"),
        liquidColor: color(c.liquidColor, "#3aa0ff"),
        enemyName: name(c.enemyName, "Minion"),
        signs: [c.signStart, c.signMiddle, c.signBoss].map(line),
        bossQuips: [c.quipFirst, c.quipMiddle, c.quipLast].map(line).filter(Boolean),
        power: power(c.power),
      };
    }),
  };
}

/** Checks that a story has the right shape and trims anything oversized. */
export function cleanStory(raw: unknown, chapterCount: number): StoryData | null {
  if (!raw || typeof raw !== "object") return null;
  const story = raw as Partial<StoryData>;
  if (typeof story.title !== "string" || typeof story.epilogue !== "string") return null;
  if (!Array.isArray(story.chapters) || story.chapters.length !== chapterCount) return null;

  const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
  const chapters = story.chapters.map((c, i) => ({
    chapterNumber: i + 1,
    title: text(c?.title, LIMITS.title),
    narrative: text(c?.narrative, LIMITS.long),
    objective: text(c?.objective, LIMITS.short),
    levelDescription: text(c?.levelDescription, LIMITS.long),
    enemyDescription: text(c?.enemyDescription, LIMITS.long),
    bossName: text(c?.bossName, LIMITS.title),
    bossDescription: text(c?.bossDescription, LIMITS.long),
    bossTaunt: text(c?.bossTaunt, LIMITS.short),
  }));
  if (chapters.some((c) => !c.title || !c.narrative || !c.levelDescription)) return null;
  return {
    title: story.title.trim().slice(0, LIMITS.title),
    epilogue: story.epilogue.trim().slice(0, LIMITS.long),
    chapters,
    design: cleanDesign(story.design, chapterCount),
  };
}

/** Returns the ids of fields that aren't allowed. Throws if moderation can't be reached. */
export async function findFlaggedFields(entries: Record<string, string>): Promise<string[]> {
  const ids = Object.keys(entries);
  const blocked = ids.filter((id) => checkBlockedWords(entries[id]).blocked);
  if (blocked.length > 0) return blocked;

  // One input per field, so the person learns which word to change.
  const result = await getOpenAIClient().moderations.create({
    model: MODERATION_MODEL,
    input: ids.map((id) => entries[id]),
  });
  return ids.filter((_, i) => result.results[i]?.flagged);
}
