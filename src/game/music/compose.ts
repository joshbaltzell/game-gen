import type { Groove, Lead, Scale, Song } from "@/types/music";

/** One note to play. Times are in seconds. */
export interface Note {
  at: number;
  length: number;
  midi: number;
  voice: Lead | "bass" | "chord" | "power_chord";
  volume: number;
}
export interface Hit {
  at: number;
  drum: "kick" | "snare" | "hat" | "block";
  volume: number;
}
export interface Score {
  seconds: number;
  notes: Note[];
  hits: Hit[];
}

const STEPS: Record<Scale, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  harmonic_minor: [0, 2, 3, 5, 7, 8, 11],
  major_pentatonic: [0, 2, 4, 7, 9],
  blues: [0, 3, 5, 6, 7, 10],
};
/** Five and six note scales need a fuller one to build chords from. */
const chordScale = (scale: Scale): Scale =>
  scale === "major_pentatonic" ? "major" : scale === "blues" ? "dorian" : scale;

/** The same tune with the lights off, for the villain's lair and for bosses. */
const DARKER: Record<Scale, Scale> = {
  major: "minor",
  lydian: "minor",
  mixolydian: "dorian",
  major_pentatonic: "minor",
  dorian: "minor",
  minor: "harmonic_minor",
  blues: "harmonic_minor",
  harmonic_minor: "harmonic_minor",
};

/** Another instrument that suits the same tune, so chapter 2 sounds like a new place. */
const COUSIN: Record<Lead, Lead> = {
  square: "trumpet",
  soft_pulse: "music_box",
  flute: "marimba",
  organ: "theremin",
  music_box: "flute",
  accordion: "banjo",
  trumpet: "organ",
  banjo: "accordion",
  theremin: "music_box",
  marimba: "soft_pulse",
};

type Interval = "root" | "third" | "fifth" | "octave";

/** Positions are in eighth notes from the start of a bar. */
interface GrooveDef {
  /** Eighth notes in a bar: 8 for most, 6 for a waltz. */
  bar: number;
  /** How late every second eighth lands, from 0 to 0.4. */
  swing?: number;
  pace?: number;
  kick: number[];
  snare: number[];
  hat: number[];
  bass: [number, Interval, number][];
  /** When the chords strike, and for how long. */
  chord: number[];
  ring: number;
  /** Plays chords one note at a time. */
  broken?: boolean;
  loud?: boolean;
}

const EIGHTHS = [0, 1, 2, 3, 4, 5, 6, 7];

export const GROOVE: Record<Groove, GrooveDef> = {
  march: { bar: 8, kick: [0, 4], snare: [2, 5, 6, 6.5, 7], hat: [], bass: [[0, "root", 1.5], [4, "fifth", 1.5]], chord: [2, 6], ring: 0.7 },
  polka: { bar: 8, pace: 1.1, kick: [0, 4], snare: [2, 6], hat: [2, 6], bass: [[0, "root", 1], [4, "fifth", 1]], chord: [2, 3, 6, 7], ring: 0.5 },
  waltz: { bar: 6, kick: [0], snare: [], hat: [2, 4], bass: [[0, "root", 1.8]], chord: [2, 4], ring: 1.1 },
  swing: { bar: 8, swing: 0.32, kick: [0, 4], snare: [2, 6], hat: [0, 2, 3, 4, 6, 7], bass: [[0, "root", 1.8], [2, "third", 1.8], [4, "fifth", 1.8], [6, "octave", 1.8]], chord: [3, 6], ring: 0.6 },
  funk: { bar: 8, kick: [0, 3, 4.5], snare: [2, 6], hat: [0, 0.5, 1, 1.5, 2, 3, 3.5, 4, 5, 5.5, 6, 7], bass: [[0, "root", 0.8], [1.5, "root", 0.4], [3, "octave", 0.6], [4.5, "root", 0.5], [6, "fifth", 0.6], [7, "octave", 0.5]], chord: [1, 3.5, 7], ring: 0.35 },
  disco: { bar: 8, kick: [0, 2, 4, 6], snare: [2, 6], hat: [1, 3, 5, 7], bass: EIGHTHS.map((i) => [i, i % 2 ? "octave" : "root", 0.7]), chord: [1, 3, 6], ring: 0.6 },
  surf: { bar: 8, pace: 1.1, kick: [0, 3, 4], snare: [2, 5, 6], hat: EIGHTHS, bass: [[0, "root", 0.9], [1, "root", 0.9], [2, "fifth", 0.9], [3, "fifth", 0.9], [4, "octave", 0.9], [5, "octave", 0.9], [6, "fifth", 0.9], [7, "third", 0.9]], chord: [0, 0.5, 1, 1.5, 4, 4.5, 5, 5.5], ring: 0.4 },
  lullaby: { bar: 8, pace: 0.85, kick: [], snare: [], hat: [], bass: [[0, "root", 7]], chord: EIGHTHS, ring: 1.8, broken: true },
  tango: { bar: 8, pace: 0.95, kick: [0, 3, 4, 6], snare: [7], hat: [2, 6], bass: [[0, "root", 1.2], [3, "root", 0.8], [4, "fifth", 1.2], [6, "third", 1.2]], chord: [0, 2, 4, 6], ring: 0.5 },
  reggae: { bar: 8, pace: 0.88, kick: [4], snare: [4], hat: [0, 2, 3, 4, 6, 7], bass: [[0, "root", 1.4], [3, "root", 0.7], [4, "third", 0.9], [6, "fifth", 1.5]], chord: [2, 6], ring: 0.45 },
  rock: { bar: 8, kick: [0, 3, 4], snare: [2, 6], hat: EIGHTHS, bass: EIGHTHS.map((i) => [i, "root", 0.85]), chord: [0, 3, 6], ring: 1.6, loud: true },
  creepy: { bar: 8, pace: 0.85, kick: [0], snare: [], hat: [6], bass: [[0, "root", 3.4], [4, "fifth", 1.6], [7, "third", 0.9]], chord: [0, 2, 3, 5], ring: 1.4, broken: true },
};

const BARS = 16;

export interface Mood {
  chapter: number;
  boss: boolean;
}

/**
 * Turns a short written tune into a full loop.
 *
 * The tune can be anything the story model writes, so this does the work that makes it sit
 * well: strong beats land on notes of the chord, phrases answer each other, and the loop
 * comes home at the end.
 */
export function compose(song: Song, mood: Mood): Score {
  const dark = mood.boss || mood.chapter === 2;
  const scale = dark ? DARKER[song.scale] : song.scale;
  const lead = mood.chapter === 1 && !mood.boss ? COUSIN[song.lead] : song.lead;
  const key = 60 + ((song.key + (mood.chapter === 1 ? 5 : mood.chapter === 2 ? 10 : 0)) % 12) - (song.key > 6 ? 12 : 0);
  // Slow grooves still have to feel like a fight.
  const groove = GROOVE[mood.boss && ["lullaby", "creepy", "reggae"].includes(song.groove) ? "rock" : song.groove];
  const pace = (groove.pace ?? 1) * (mood.boss ? 1.22 : [1, 0.94, 1.06][mood.chapter]);
  const tempo = Math.min(200, Math.max(mood.boss ? 138 : 76, song.tempo * pace));
  const eighth = 30 / tempo;
  const barTime = groove.bar * eighth;
  const time = (bar: number, step: number) => {
    const late = groove.swing && Math.floor(step) % 2 === 1 ? groove.swing : 0;
    return bar * barTime + (step + late) * eighth;
  };

  const tune = STEPS[scale];
  const pitch = (steps: number[], step: number) =>
    key + steps[((step % steps.length) + steps.length) % steps.length] + 12 * Math.floor(step / steps.length);
  const full = STEPS[chordScale(scale)];
  const chordAt = (bar: number) => {
    const root = song.chords[bar % 4] - 1;
    return [0, 2, 4].map((up) => pitch(full, root + up));
  };
  /** The closest note of the chord, if one is close. */
  const settle = (midi: number, chord: number[]) => {
    const near = [0, -1, 1, -2, 2].find((d) => chord.some((c) => (((midi + d - c) % 12) + 12) % 12 === 0));
    return midi + (near ?? 0);
  };

  const notes: Note[] = [];
  const hits: Hit[] = [];
  const play = (at: number, length: number, midi: number, voice: Note["voice"], volume: number) =>
    notes.push({ at, length, midi, voice, volume });

  // ─── Tune: A A B A, twice, with a second voice the second time round ───
  const phrases = [song.hookA, song.hookA, song.hookB, song.hookA];
  const phraseSteps = groove.bar * 2;
  for (let p = 0; p < BARS / 2; p++) {
    const hook = phrases[p % 4];
    const ending = p % 4 === 3;
    const firstBar = p * 2;
    for (let i = 0; i < phraseSteps; i++) {
      let step = hook[i];
      if (step === 0 && i > 0) continue;
      if (step === 0) step = 1;
      let hold = 1;
      while (i + hold < phraseSteps && hook[i + hold] === 0 && hold < 5) hold++;
      const bar = firstBar + Math.floor(i / groove.bar);
      const at = i % groove.bar;
      const chord = chordAt(bar);
      const strong = at === 0 || at === groove.bar / 2 || hold >= 3;
      let midi = pitch(tune, step - 1);
      if (strong) midi = settle(midi, chord);
      // The last long note of a section comes home.
      if (ending && i + hold >= phraseSteps) midi = settle(pitch(tune, Math.abs(step - 1) > 4 ? tune.length : 0), chord);
      while (midi > 84) midi -= 12;
      while (midi < 57) midi += 12;
      const length = (hold - 0.12) * eighth;
      play(time(bar, at), length, midi + 12 * (lead === "music_box" ? 1 : 0), lead, 0.5);
      if (p >= 4 && strong && !mood.boss) {
        const under = [...chord, ...chord.map((c) => c - 12)].filter((c) => c < midi - 2).sort((a, b) => b - a)[0];
        if (under) play(time(bar, at), length, under, "soft_pulse", 0.16);
      }
    }
  }

  // ─── Everything underneath ───
  for (let bar = 0; bar < BARS; bar++) {
    const chord = chordAt(bar);
    let root = chord[0] - 24;
    while (root > 48) root -= 12;
    while (root < 33) root += 12;
    const from: Record<Interval, number> = {
      root,
      third: root + (chord[1] - chord[0]),
      fifth: root + (chord[2] - chord[0]),
      octave: root + 12,
    };
    const bass = mood.boss ? EIGHTHS.slice(0, groove.bar).map((i) => [i, i % 4 === 3 ? "octave" : "root", 0.8] as const) : groove.bass;
    for (const [step, interval, length] of bass) play(time(bar, step), length * eighth, from[interval], "bass", 0.5);

    const voicing = chord.map((c) => (c > 67 ? c - 12 : c));
    groove.chord.forEach((step, i) => {
      const at = time(bar, step);
      const loud = groove.loud || mood.boss;
      if (groove.broken && !mood.boss) {
        play(at, groove.ring * eighth, voicing[[0, 1, 2, 1][i % 4]] + (i % 8 > 3 ? 12 : 0), "chord", 0.24);
      } else {
        const strike = loud ? [voicing[0] - 12, voicing[2] - 12] : voicing;
        for (const midi of strike) play(at, groove.ring * eighth, midi, loud ? "power_chord" : "chord", loud ? 0.16 : 0.15);
      }
    });

    const fill = bar % 8 === 7;
    for (const step of groove.kick) hits.push({ at: time(bar, step), drum: "kick", volume: 0.8 });
    for (const step of groove.snare) hits.push({ at: time(bar, step), drum: "snare", volume: Number.isInteger(step) ? 0.42 : 0.22 });
    for (const step of groove.hat) hits.push({ at: time(bar, step), drum: "hat", volume: step % 2 === 0 ? 0.16 : 0.24 });
    if (mood.boss) for (let i = 0; i < groove.bar; i += 2) hits.push({ at: time(bar, i), drum: "kick", volume: 0.7 });
    if (mood.chapter === 1 && !mood.boss) hits.push({ at: time(bar, groove.bar - 1), drum: "block", volume: 0.3 });
    if (fill && groove.kick.length > 0) {
      for (let i = groove.bar - 2; i < groove.bar; i += 0.5) hits.push({ at: time(bar, i), drum: "snare", volume: 0.3 });
    }
  }
  return { seconds: BARS * barTime, notes, hits };
}
