import { describe, expect, it } from "vitest";
import { themes } from "@/data/themes";
import { CAST_CELLS, CAST_COLS, CAST_ROWS, HERO_CELLS } from "@/lib/art/castLayout";
import { buildCastPrompt, buildHeroPrompt, buildWorldPrompt } from "./artPrompts";
import { cleanDesign, cleanEntries, cleanStory } from "./entries";
import { RateLimiter, clientAddress, readLimit } from "./rateLimit";
import { isSigned, signStory } from "./ticket";
import { buildStoryRequest, readStory } from "./storyPrompt";

const theme = themes[0];
const entries = Object.fromEntries(theme.blanks.map((b) => [b.id, b.placeholder]));
const chapter = {
  title: "T",
  narrative: "N",
  objective: "O",
  levelDescription: "L",
  enemyDescription: "E",
  bossName: "B",
  bossDescription: "D",
  bossTaunt: "Ha",
};
const story = { title: "Title", epilogue: "End", chapters: [chapter, chapter, chapter] };

describe("cleanEntries", () => {
  it("trims, cuts to length, and drops unknown fields", () => {
    const clean = cleanEntries(theme, { ...entries, heroName: `  Bo \n Bo ${"x".repeat(200)}`, extra: "nope" })!;
    expect(clean.heroName.startsWith("Bo Bo x")).toBe(true);
    expect(clean.heroName.length).toBe(20);
    expect(clean).not.toHaveProperty("extra");
  });
  it("rejects missing, blank, and non-text words", () => {
    expect(cleanEntries(theme, { ...entries, heroName: "  " })).toBeNull();
    expect(cleanEntries(theme, { ...entries, heroName: 5 })).toBeNull();
    expect(cleanEntries(theme, null)).toBeNull();
  });
});

describe("cleanStory", () => {
  it("accepts a full story and numbers the chapters", () => {
    expect(cleanStory(story, 3)!.chapters.map((c) => c.chapterNumber)).toEqual([1, 2, 3]);
  });
  it("rejects the wrong number of chapters or a missing part", () => {
    expect(cleanStory({ ...story, chapters: [chapter] }, 3)).toBeNull();
    expect(cleanStory({ ...story, chapters: [chapter, chapter, { ...chapter, narrative: "" }] }, 3)).toBeNull();
    expect(cleanStory("nope", 3)).toBeNull();
  });
});

describe("cleanDesign", () => {
  it("keeps valid choices", () => {
    const design = cleanDesign({ weaponStyle: "lob", chapters: [{ twist: "windy", liquidColor: "#ff0000" }] }, 3)!;
    expect(design.weaponStyle).toBe("lob");
    expect(design.chapters[0]).toMatchObject({ twist: "windy", liquidColor: "#ff0000" });
  });

  it("replaces anything the engine can't play, and fills in missing chapters", () => {
    const design = cleanDesign(
      { weaponStyle: "nuke", weaponColor: "red", chapters: [{ twist: 7, signStart: 5, liquidColor: "javascript:1" }] },
      3,
    )!;
    expect(design.weaponStyle).toBe("shoot");
    expect(design.weaponColor).toMatch(/^#[0-9a-f]{6}$/i);
    expect(design.chapters).toHaveLength(3);
    expect(design.chapters[0]).toMatchObject({ twist: "none", signs: ["", "", ""] });
    expect(design.chapters[0].liquidColor).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it("drops field names the model used as filler", () => {
    const chapter = { signStart: "Mind the soup.", signMiddle: "bossQuips are not a sign", signBoss: "bossQuips", quipFirst: "twistIsWrong" };
    const [first] = cleanDesign({ chapters: [chapter] }, 1)!.chapters;
    expect(first.signs).toEqual(["Mind the soup.", "", ""]);
    expect(first.bossQuips).toEqual([]);
  });

  it("keeps lines that mention names like McStinky, and keeps each sign in its place", () => {
    const chapter = { signStart: "", signMiddle: "McStinky was here.", signBoss: "Turn back, DJ PizzaCat!" };
    expect(cleanDesign({ chapters: [chapter] }, 1)!.chapters[0].signs).toEqual(["", "McStinky was here.", "Turn back, DJ PizzaCat!"]);
  });

  it("gives each chapter a different power, whatever the model says", () => {
    const power = { id: "dash", name: "Zoom", look: "a blue streak" };
    const design = cleanDesign({ chapters: [{ power }, { power }, { power: { id: "laser eyes" } }] }, 3)!;
    const ids = design.chapters.map((c) => c.power!.id);
    expect(ids[0]).toBe("dash");
    expect(new Set(ids).size).toBe(3);
    // The art request sends the cleaned story back, so cleaning twice must change nothing.
    expect(cleanDesign(design, 3)!.chapters.map((c) => c.power)).toEqual(design.chapters.map((c) => c.power));
    expect(cleanDesign({ chapters: [{}] }, 1)!.chapters[0].power).toBeUndefined();
  });

  it("repairs a song that can be played, and drops one that can't", () => {
    const song = { scale: "blues", groove: "surf", lead: "banjo", tempo: 900, key: -4, chords: [1, 99], hookA: [1, 3, 5, 0, 44], hookB: [] };
    const cleaned = cleanDesign({ song }, 3)!.song!;
    expect(cleaned).toMatchObject({ tempo: 176, key: 0, chords: [1, 7, 1, 1] });
    expect(cleaned.hookA).toHaveLength(16);
    expect(Math.max(...cleaned.hookA)).toBe(10);
    expect(new Set(cleaned.hookB).size).toBeGreaterThan(2);
    expect(cleanDesign({ song: { ...song, hookA: "la la la" } }, 3)!.song).toBeUndefined();
    expect(cleanDesign({ song: { ...song, groove: "dubstep" } }, 3)!.song).toBeUndefined();
  });

  it("reads a reply that is missing its last brackets or trails off into blanks", () => {
    const reply = JSON.stringify({ title: "T", chapters: [], epilogue: "E", feel: "grand", levels: [{ twist: "windy" }] });
    const expected = { title: "T", chapters: [], epilogue: "E", design: { feel: "grand", chapters: [{ twist: "windy" }] } };
    for (const cut of [0, 1, 2, 3]) expect(readStory(reply.slice(0, reply.length - cut) + "  \n\t\n")).toEqual(expected);
    expect(readStory('{"title": "ha-ha-ha-ha')).toBeNull();
    expect(readStory("")).toBeNull();
  });

  it("reads a tune written as text", () => {
    const song = { scale: "major", groove: "polka", lead: "flute", tempo: 120, key: 0, chords: "1 5 6 4", hookA: "1 0 3 5 0 5 6 0 5 3 0 1 0 1 3 0", hookB: "5 0 6 8" };
    const cleaned = cleanDesign({ song }, 3)!.song!;
    expect(cleaned.chords).toEqual([1, 5, 6, 4]);
    expect(cleaned.hookA).toEqual([1, 0, 3, 5, 0, 5, 6, 0, 5, 3, 0, 1, 0, 1, 3, 0]);
    expect(cleaned.hookB.slice(0, 5)).toEqual([5, 0, 6, 8, 0]);
    expect(cleanDesign({ song: cleaned }, 3)!.song).toEqual(cleaned);
  });

  it("leaves older stories without a design alone", () => {
    expect(cleanDesign(undefined, 3)).toBeUndefined();
  });
});

describe("hero sheet", () => {
  it("has one unique pose for each cell", () => {
    expect(new Set(HERO_CELLS.map((c) => c.key)).size).toBe(24);
  });
});

describe("cast sheet", () => {
  it("asks for exactly as many drawings as the slicer expects", () => {
    expect(CAST_CELLS).toHaveLength(CAST_COLS * CAST_ROWS);
    const prompt = buildCastPrompt(theme, cleanStory(story, 3)!, entries);
    expect(prompt.match(/^Row \d, column \d:/gm)).toHaveLength(CAST_CELLS.length);
  });
});

describe("prompts", () => {
  const design = { heroLook: "Round knight in a purple tracksuit.", growName: "Mega Slice", chapters: [{}, {}, {}] };
  const full = cleanStory({ ...story, design }, 3)!;

  it("tells the artist what the hero and the snack look like", () => {
    expect(buildHeroPrompt(theme, full, entries)).toContain("Round knight in a purple tracksuit");
    expect(buildCastPrompt(theme, full, entries)).toContain("Mega Slice");
  });

  it("still works for stories saved without those details", () => {
    const old = cleanStory(story, 3)!;
    const prompts = [buildHeroPrompt(theme, old, entries), buildCastPrompt(theme, old, entries), buildWorldPrompt(theme, old)];
    for (const prompt of prompts) expect(prompt).not.toMatch(/undefined|\.\./);
  });

  it("gives the writer every word, without labels that decide who the villain is", () => {
    for (const t of themes) {
      const { input } = buildStoryRequest(t, Object.fromEntries(t.blanks.map((b) => [b.id, `word-${b.id}`])));
      for (const b of t.blanks) expect(input).toContain(`word-${b.id}`);
      expect(input).toContain("- Villain: word-villainName");
    }
  });

  it("offers different choices to different games, with no repeats in a list", () => {
    const offers = (random: () => number) => buildStoryRequest(theme, entries, random).input.split("choose the best fit")[1];
    expect(offers(() => 0)).not.toBe(offers(() => 0.99));
    for (const line of offers(() => 0.99).match(/^- .*/gm)!) {
      const items = line.split(": ")[1].split(", ");
      expect(new Set(items).size).toBe(items.length);
      expect(line).not.toContain("undefined");
    }
  });
});

describe("RateLimiter", () => {
  it("blocks past the limit, then recovers when the window passes", () => {
    let now = 0;
    const limiter = new RateLimiter(() => now);
    const limit = { max: 2, windowMs: 1000 };
    expect(limiter.take("a", limit).ok).toBe(true);
    expect(limiter.take("a", limit).ok).toBe(true);
    expect(limiter.take("a", limit)).toEqual({ ok: false, retryAfterSeconds: 1 });
    expect(limiter.take("b", limit).ok).toBe(true);
    now = 1000;
    expect(limiter.take("a", limit).ok).toBe(true);
  });

  it("keeps the daily count when it clears out old visitors", () => {
    let now = 0;
    const limiter = new RateLimiter(() => now);
    const daily = { max: 1, windowMs: 24_000 };
    limiter.take("everyone", daily);
    for (let i = 0; i < 5000; i++) limiter.take(`visitor-${i}`, { max: 1, windowMs: 1000 });
    now = 2000;
    limiter.take("one-more", { max: 1, windowMs: 1000 });
    expect(limiter.take("everyone", daily).ok).toBe(false);
  });

  it("treats zero as a real limit", () => {
    expect(readLimit("0", 12)).toBe(0);
    for (const value of [undefined, "", "lots", "-3"]) expect(readLimit(value, 12)).toBe(12);
    expect(new RateLimiter(() => 0).take("a", { max: 0, windowMs: 1000 })).toEqual({ ok: false, retryAfterSeconds: 1 });
  });

  it("can't be dodged with a made-up address", () => {
    const from = (value: string) => new Request("http://x", { headers: { "x-forwarded-for": value } });
    expect(clientAddress(from("1.1.1.1"), false)).toBe(clientAddress(from("2.2.2.2"), false));
    expect(clientAddress(from("made-up, 9.9.9.9"), true)).toBe("9.9.9.9");
  });
});

describe("story tickets", () => {
  it("only accept the exact story this server wrote", () => {
    const ticket = signStory(theme.id, entries, story, "key");
    const returned = JSON.parse(JSON.stringify(story));
    expect(isSigned(ticket, theme.id, entries, returned, "key")).toBe(true);
    expect(isSigned(ticket, theme.id, entries, { ...returned, title: "Mine" }, "key")).toBe(false);
    expect(isSigned(ticket, theme.id, { ...entries, heroName: "Else" }, returned, "key")).toBe(false);
    expect(isSigned(ticket, theme.id, entries, returned, "other key")).toBe(false);
    expect(isSigned(undefined, theme.id, entries, returned, "key")).toBe(false);
  });
});
