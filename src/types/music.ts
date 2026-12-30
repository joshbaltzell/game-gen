/** A song the story model writes. The engine arranges and plays it, so there are no audio files. */
export const SCALES = ["major", "minor", "dorian", "mixolydian", "lydian", "harmonic_minor", "major_pentatonic", "blues"] as const;
export const GROOVES = ["march", "polka", "waltz", "swing", "funk", "disco", "surf", "lullaby", "tango", "reggae", "rock", "creepy"] as const;
export const LEADS = ["square", "soft_pulse", "flute", "organ", "music_box", "accordion", "trumpet", "banjo", "theremin", "marimba"] as const;

export type Scale = (typeof SCALES)[number];
export type Groove = (typeof GROOVES)[number];
export type Lead = (typeof LEADS)[number];

export const HOOK_STEPS = 16;

export interface Song {
  /** Semitones above C. */
  key: number;
  scale: Scale;
  tempo: number;
  groove: Groove;
  lead: Lead;
  /** Four chords, as scale steps from 1 to 7. */
  chords: number[];
  /** Two tunes, sixteen eighth notes each. 1 to 10 are scale steps, 0 holds the note before it. */
  hookA: number[];
  hookB: number[];
}
