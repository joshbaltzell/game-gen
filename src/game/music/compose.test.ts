import { describe, expect, it } from "vitest";
import { GROOVES, LEADS, SCALES } from "@/types/music";
import { compose, GROOVE } from "./compose";
import { songFor } from "./songFor";

const songs = Array.from({ length: 80 }, (_, i) => songFor({ story: null, entries: { word: `word ${i}` } }));
const moods = [0, 1, 2].flatMap((chapter) => [false, true].map((boss) => ({ chapter, boss })));

describe("compose", () => {
  it("makes a loop of sensible length with every note inside it and in range", () => {
    for (const song of songs) {
      for (const mood of moods) {
        const score = compose(song, mood);
        expect(score.seconds).toBeGreaterThan(12);
        expect(score.seconds).toBeLessThan(60);
        const wrong = score.notes.filter(
          (n) => !(n.at >= 0 && n.at < score.seconds && n.length > 0 && n.midi >= 28 && n.midi <= 98),
        );
        expect(wrong).toEqual([]);
      }
    }
  });

  it("puts the tune in key with the chord on the first beat of a bar", () => {
    for (const song of songs) {
      const score = compose(song, { chapter: 0, boss: false });
      const bar = score.seconds / 16;
      const clashes = score.notes.filter((n) => {
        if (n.voice !== song.lead || Math.abs(n.at / bar - Math.round(n.at / bar)) > 0.001) return false;
        const bass = score.notes.find((b) => b.voice === "bass" && Math.abs(b.at - n.at) < 0.001)!;
        // One semitone from the bass note is the sound of a mistake.
        return [1].includes((((n.midi - bass.midi) % 12) + 12) % 12);
      });
      expect(clashes).toEqual([]);
    }
  });

  it("sounds different for each chapter, and more urgent for a boss", () => {
    for (const song of songs) {
      const [one, two, three] = [0, 1, 2].map((chapter) => compose(song, { chapter, boss: false }));
      expect(two.notes).not.toEqual(one.notes);
      expect(three.notes).not.toEqual(one.notes);
      expect(compose(song, { chapter: 0, boss: true }).seconds).toBeLessThan(one.seconds);
    }
  });

  it("handles every scale, groove and instrument", () => {
    for (const scale of SCALES) for (const lead of LEADS) for (const groove of GROOVES) {
      expect(compose({ ...songs[0], scale, lead, groove }, moods[0]).notes.length).toBeGreaterThan(60);
    }
    expect(Object.keys(GROOVE)).toEqual([...GROOVES]);
  });
});

describe("songFor", () => {
  it("gives different words different songs, and the same words the same one", () => {
    expect(new Set(songs.map((s) => JSON.stringify(s))).size).toBe(songs.length);
    expect(songFor({ story: null, entries: { word: "word 3" } })).toEqual(songs[3]);
  });
});
