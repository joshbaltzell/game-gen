import type { Hit, Note, Score } from "./compose";

/** Plenty for these instruments, and a third quicker to make than CD quality. */
const RATE = 32000;

interface Sound {
  /** Oscillators stacked into one note: [shape, pitch multiple, share of the volume, detune in cents]. */
  parts: [OscillatorType, number, number, number?][];
  /** Seconds to reach full volume. */
  attack: number;
  /** Seconds to die away on its own. Leave out for a steady note. */
  decay?: number;
  /** Cuts harsh highs, as a multiple of the note's pitch. */
  soften?: number;
  /** [wobbles per second, depth in cents] */
  vibrato?: [number, number];
  gain?: number;
}

const SOUNDS: Record<Note["voice"], Sound> = {
  square: { parts: [["square", 1, 0.6]], attack: 0.005, soften: 8 },
  soft_pulse: { parts: [["square", 1, 0.5], ["sine", 1, 0.5]], attack: 0.01, soften: 3.5 },
  flute: { parts: [["sine", 1, 0.85], ["triangle", 2, 0.12]], attack: 0.045, vibrato: [5.2, 13], gain: 1.25 },
  organ: { parts: [["sine", 1, 0.45], ["sine", 2, 0.3], ["sine", 3, 0.18], ["sine", 4, 0.1]], attack: 0.012, vibrato: [6.5, 7], gain: 1.15 },
  music_box: { parts: [["sine", 1, 0.7], ["sine", 4, 0.2], ["sine", 6.3, 0.08]], attack: 0.002, decay: 0.9, gain: 1.3 },
  accordion: { parts: [["sawtooth", 1, 0.3, -9], ["sawtooth", 1, 0.3, 9], ["square", 2, 0.07]], attack: 0.03, soften: 5 },
  trumpet: { parts: [["sawtooth", 1, 0.55], ["square", 1, 0.12]], attack: 0.028, soften: 4.5, vibrato: [5, 9] },
  banjo: { parts: [["sawtooth", 1, 0.4], ["triangle", 2, 0.3]], attack: 0.002, decay: 0.32, soften: 7, gain: 1.35 },
  theremin: { parts: [["sine", 1, 0.9], ["sine", 2, 0.08]], attack: 0.08, vibrato: [5.8, 34], gain: 1.2 },
  marimba: { parts: [["sine", 1, 0.8], ["sine", 3.9, 0.16]], attack: 0.002, decay: 0.38, gain: 1.5 },
  bass: { parts: [["triangle", 1, 0.8], ["sine", 1, 0.3]], attack: 0.006 },
  chord: { parts: [["triangle", 1, 0.6], ["square", 1, 0.12]], attack: 0.008, soften: 5 },
  power_chord: { parts: [["sawtooth", 1, 0.4, -6], ["sawtooth", 1, 0.4, 6]], attack: 0.004, soften: 4 },
};

function playNote(ctx: OfflineAudioContext, out: AudioNode, note: Note): void {
  const sound = SOUNDS[note.voice];
  const pitch = 440 * 2 ** ((note.midi - 69) / 12);
  const peak = note.volume * (sound.gain ?? 1);
  const end = note.at + Math.max(note.length, sound.attack + 0.04);
  const envelope = ctx.createGain();
  envelope.gain.setValueAtTime(0, note.at);
  envelope.gain.linearRampToValueAtTime(peak, note.at + sound.attack);
  if (sound.decay) envelope.gain.setTargetAtTime(peak * 0.02, note.at + sound.attack, sound.decay / 3);
  // A short fade, because stopping a wave halfway clicks.
  envelope.gain.setTargetAtTime(0, end - 0.03, 0.012);

  let into: AudioNode = envelope;
  if (sound.soften) {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = Math.min(12000, pitch * sound.soften);
    filter.connect(envelope);
    into = filter;
  }
  let wobble: GainNode | null = null;
  if (sound.vibrato && note.length > 0.18) {
    const wave = ctx.createOscillator();
    wave.frequency.value = sound.vibrato[0];
    wobble = ctx.createGain();
    // Comes in late, the way a player would do it.
    wobble.gain.setValueAtTime(0, note.at);
    wobble.gain.linearRampToValueAtTime(sound.vibrato[1], note.at + 0.22);
    wave.connect(wobble);
    wave.start(note.at);
    wave.stop(end + 0.05);
  }
  for (const [shape, multiple, share, detune] of sound.parts) {
    const wave = ctx.createOscillator();
    wave.type = shape;
    wave.frequency.value = pitch * multiple;
    wave.detune.value = detune ?? 0;
    wobble?.connect(wave.detune);
    const level = ctx.createGain();
    level.gain.value = share;
    wave.connect(level).connect(into);
    wave.start(note.at);
    wave.stop(end + 0.05);
  }
  envelope.connect(out);
}

function playHit(ctx: OfflineAudioContext, out: AudioNode, noise: AudioBuffer, hit: Hit): void {
  const envelope = ctx.createGain();
  envelope.connect(out);
  const fade = (seconds: number) => {
    envelope.gain.setValueAtTime(hit.volume, hit.at);
    envelope.gain.exponentialRampToValueAtTime(0.001, hit.at + seconds);
  };
  if (hit.drum === "kick" || hit.drum === "block") {
    const wave = ctx.createOscillator();
    const [from, to, seconds] = hit.drum === "kick" ? [150, 42, 0.16] : [900, 760, 0.06];
    wave.type = "triangle";
    wave.frequency.setValueAtTime(from, hit.at);
    wave.frequency.exponentialRampToValueAtTime(to, hit.at + seconds * 0.7);
    wave.connect(envelope);
    wave.start(hit.at);
    wave.stop(hit.at + seconds);
    fade(seconds);
    return;
  }
  const source = ctx.createBufferSource();
  source.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.type = hit.drum === "hat" ? "highpass" : "bandpass";
  filter.frequency.value = hit.drum === "hat" ? 7500 : 1900;
  source.connect(filter).connect(envelope);
  const seconds = hit.drum === "hat" ? 0.045 : 0.14;
  source.start(hit.at, (hit.at * 7) % 0.5, seconds);
  fade(seconds);
}

/** Plays a score into a buffer that loops cleanly, at the same loudness whatever the instruments. */
export async function render(score: Score): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(1, Math.round(RATE * score.seconds), RATE);
  const noise = ctx.createBuffer(1, RATE, RATE);
  const grain = noise.getChannelData(0);
  for (let i = 0; i < grain.length; i++) grain[i] = Math.random() * 2 - 1;

  const mix = ctx.createDynamicsCompressor();
  mix.threshold.value = -16;
  mix.ratio.value = 4;
  mix.connect(ctx.destination);
  for (const note of score.notes) if (note.at < score.seconds) playNote(ctx, mix, note);
  for (const hit of score.hits) if (hit.at < score.seconds) playHit(ctx, mix, noise, hit);

  const buffer = await ctx.startRendering();
  const samples = buffer.getChannelData(0);
  let peak = 0;
  let power = 0;
  for (const s of samples) {
    peak = Math.max(peak, Math.abs(s));
    power += s * s;
  }
  const loudness = Math.sqrt(power / samples.length) || 1;
  const gain = Math.min(0.17 / loudness, 0.95 / (peak || 1));
  for (let i = 0; i < samples.length; i++) samples[i] *= gain;
  return buffer;
}

