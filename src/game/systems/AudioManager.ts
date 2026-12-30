import { compose, type Mood } from "../music/compose";
import { render } from "../music/render";
import type { Song } from "@/types/music";

/**
 * Procedural audio system — generates all SFX and music using Web Audio API.
 * No external audio files needed.
 *
 * Completely standalone — does NOT use Phaser's sound system or cache.
 * This avoids React Strict Mode issues where Phaser scenes get destroyed
 * while async audio rendering is still in progress.
 *
 * Usage:
 *   const audio = new AudioManager();
 *   await audio.init(song);
 *   registry.set("audioManager", audio);
 *   audio.play("sfx-jump");
 *   audio.startMusic({ chapter: 0, boss: false });
 */

export type SfxKey =
  | "sfx-jump"
  | "sfx-coin"
  | "sfx-enemy-hit"
  | "sfx-player-damage"
  | "sfx-weapon-fire"
  | "sfx-boss-defeat"
  | "sfx-level-complete"
  | "sfx-power-up";

const MUSIC_VOLUME = 0.5;

export class AudioManager {
  private buffers = new Map<string, AudioBuffer>();
  private ctx: AudioContext | null = null;
  private musicSource: AudioBufferSourceNode | null = null;
  private musicGain: GainNode | null = null;
  /** Loops already made, by mood. */
  private readonly loops = new Map<string, Promise<AudioBuffer>>();
  private song: Song | null = null;
  /** What should be playing. A loop that finishes late checks this before it starts. */
  private wanted: string | null = null;
  /** Coins chime in the song's key. */
  private coinRate = 1;
  private muted = false;

  /** Generate all sound buffers. Safe to call even if scene is destroyed mid-render. */
  async init(song: Song): Promise<void> {
    this.song = song;
    this.coinRate = 2 ** ((((song.key + 3) % 12) - 6) / 12);
    const generators: [string, () => Promise<AudioBuffer>][] = [
      ["sfx-jump", () => this.genJump()],
      ["sfx-coin", () => this.genCoin()],
      ["sfx-enemy-hit", () => this.genEnemyHit()],
      ["sfx-player-damage", () => this.genPlayerDamage()],
      ["sfx-weapon-fire", () => this.genWeaponFire()],
      ["sfx-boss-defeat", () => this.genBossDefeat()],
      ["sfx-level-complete", () => this.genLevelComplete()],
      ["sfx-power-up", () => this.genPowerUp()],
    ];

    for (const [key, generator] of generators) {
      try {
        const buffer = await generator();
        this.buffers.set(key, buffer);
      } catch (err) {
        console.warn(`AudioManager: failed to generate "${key}"`, err);
      }
    }
    // Started early but not waited for. Music can join a moment after the game begins.
    this.loop({ chapter: 0, boss: false }).catch(() => {});
  }

  /** Lazily create or return the shared AudioContext */
  private getContext(): AudioContext {
    if (!this.ctx || this.ctx.state === "closed") {
      this.ctx = new AudioContext();
    }
    return this.ctx;
  }

  /** Silences or restores everything. Music keeps its place. */
  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.musicGain) this.musicGain.gain.value = muted ? 0 : MUSIC_VOLUME;
  }

  /** Pauses all sound along with the game. */
  setPaused(paused: boolean): void {
    if (!this.ctx || this.ctx.state === "closed") return;
    if (paused) void this.ctx.suspend();
    else void this.ctx.resume();
  }

  /** Play a sound effect by key. `rate` above 1 raises the pitch. */
  play(key: SfxKey, rate = 1): void {
    if (this.muted) return;
    try {
      const buffer = this.buffers.get(key);
      if (!buffer) return;

      const ctx = this.getContext();
      if (ctx.state === "suspended") {
        ctx.resume();
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = key === "sfx-coin" ? rate * this.coinRate : rate;

      const gain = ctx.createGain();
      gain.gain.value = 0.5;

      source.connect(gain).connect(ctx.destination);
      source.start(0);
    } catch {
      // Ignore play errors
    }
  }

  private loop(mood: Mood): Promise<AudioBuffer> {
    const key = `${mood.chapter} ${mood.boss}`;
    let made = this.loops.get(key);
    if (!made) {
      made = render(compose(this.song!, mood));
      this.loops.set(key, made);
    }
    return made;
  }

  /** Plays the song the way this chapter or boss wants it. Does nothing if that's already playing. */
  startMusic(mood: Mood): void {
    const key = `${mood.chapter} ${mood.boss}`;
    if (!this.song || this.wanted === key) return;
    this.stopMusic();
    this.wanted = key;
    this.loop(mood)
      .then((buffer) => {
        if (this.wanted !== key) return;
        const ctx = this.getContext();
        if (ctx.state === "suspended") void ctx.resume();
        this.musicSource = ctx.createBufferSource();
        this.musicSource.buffer = buffer;
        this.musicSource.loop = true;
        this.musicGain = ctx.createGain();
        this.musicGain.gain.value = this.muted ? 0 : MUSIC_VOLUME;
        this.musicSource.connect(this.musicGain).connect(ctx.destination);
        this.musicSource.start(0);
        // Ready before the boss is, so the change is instant.
        if (!mood.boss) return this.loop({ ...mood, boss: true });
      })
      // The game is still fine without music.
      .catch((err) => console.warn("AudioManager: no music", err));
  }

  /** Stop background music */
  stopMusic(): void {
    this.wanted = null;
    try {
      if (this.musicSource) {
        this.musicSource.stop();
        this.musicSource.disconnect();
        this.musicSource = null;
      }
      if (this.musicGain) {
        this.musicGain.disconnect();
        this.musicGain = null;
      }
    } catch {
      // Ignore
    }
  }

  /** Stop all audio (music + close context) */
  stopAll(): void {
    this.stopMusic();
    try {
      if (this.ctx && this.ctx.state !== "closed") {
        this.ctx.close();
        this.ctx = null;
      }
    } catch {
      // Ignore
    }
  }

  // ═══════════════════════════════════════════════════════
  // Sound generation helpers (using OfflineAudioContext)
  // ═══════════════════════════════════════════════════════

  private render(
    duration: number,
    setup: (ctx: OfflineAudioContext) => void,
  ): Promise<AudioBuffer> {
    const sampleRate = 44100;
    const offline = new OfflineAudioContext(1, sampleRate * duration, sampleRate);
    setup(offline);
    return offline.startRendering();
  }

  // ── Jump: short ascending sweep ──
  private genJump(): Promise<AudioBuffer> {
    return this.render(0.15, (ctx) => {
      const osc = ctx.createOscillator();
      osc.type = "square";
      osc.frequency.setValueAtTime(200, 0);
      osc.frequency.exponentialRampToValueAtTime(600, 0.15);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.3, 0);
      gain.gain.exponentialRampToValueAtTime(0.01, 0.15);
      osc.connect(gain).connect(ctx.destination);
      osc.start(0);
      osc.stop(0.15);
    });
  }

  // ── Coin collect: two-note chime E6 → A6 ──
  private genCoin(): Promise<AudioBuffer> {
    return this.render(0.2, (ctx) => {
      const osc1 = ctx.createOscillator();
      osc1.type = "square";
      osc1.frequency.value = 1319; // E6
      const gain1 = ctx.createGain();
      gain1.gain.setValueAtTime(0.25, 0);
      gain1.gain.setValueAtTime(0, 0.08);
      osc1.connect(gain1).connect(ctx.destination);
      osc1.start(0);
      osc1.stop(0.08);

      const osc2 = ctx.createOscillator();
      osc2.type = "square";
      osc2.frequency.value = 1760; // A6
      const gain2 = ctx.createGain();
      gain2.gain.setValueAtTime(0, 0.079);
      gain2.gain.setValueAtTime(0.25, 0.08);
      gain2.gain.exponentialRampToValueAtTime(0.01, 0.2);
      osc2.connect(gain2).connect(ctx.destination);
      osc2.start(0.08);
      osc2.stop(0.2);
    });
  }

  // ── Enemy hit: noise burst + low descending tone ──
  private genEnemyHit(): Promise<AudioBuffer> {
    return this.render(0.12, (ctx) => {
      // Noise burst
      const noiseLen = Math.floor(0.12 * 44100);
      const noiseBuffer = ctx.createBuffer(1, noiseLen, 44100);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < noiseLen; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.3;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.3, 0);
      noiseGain.gain.exponentialRampToValueAtTime(0.01, 0.12);
      noise.connect(noiseGain).connect(ctx.destination);
      noise.start(0);

      // Low tone
      const osc = ctx.createOscillator();
      osc.type = "square";
      osc.frequency.setValueAtTime(150, 0);
      osc.frequency.exponentialRampToValueAtTime(50, 0.12);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.2, 0);
      gain.gain.exponentialRampToValueAtTime(0.01, 0.12);
      osc.connect(gain).connect(ctx.destination);
      osc.start(0);
      osc.stop(0.12);
    });
  }

  // ── Player damage: descending sawtooth buzz ──
  private genPlayerDamage(): Promise<AudioBuffer> {
    return this.render(0.3, (ctx) => {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(400, 0);
      osc.frequency.exponentialRampToValueAtTime(80, 0.3);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.3, 0);
      gain.gain.linearRampToValueAtTime(0, 0.3);
      osc.connect(gain).connect(ctx.destination);
      osc.start(0);
      osc.stop(0.3);
    });
  }

  // ── Weapon fire: quick descending triangle burst ──
  private genWeaponFire(): Promise<AudioBuffer> {
    return this.render(0.1, (ctx) => {
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(800, 0);
      osc.frequency.exponentialRampToValueAtTime(200, 0.1);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.25, 0);
      gain.gain.exponentialRampToValueAtTime(0.01, 0.1);
      osc.connect(gain).connect(ctx.destination);
      osc.start(0);
      osc.stop(0.1);
    });
  }

  // ── Boss defeat: dramatic ascending arpeggio C5-E5-G5-C6 ──
  private genBossDefeat(): Promise<AudioBuffer> {
    return this.render(1.0, (ctx) => {
      const notes = [523, 659, 784, 1047];
      const starts = [0, 0.2, 0.4, 0.6];
      const durs = [0.2, 0.2, 0.2, 0.4];
      for (let i = 0; i < notes.length; i++) {
        const osc = ctx.createOscillator();
        osc.type = "square";
        osc.frequency.value = notes[i];
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.3, starts[i]);
        gain.gain.exponentialRampToValueAtTime(0.01, starts[i] + durs[i]);
        osc.connect(gain).connect(ctx.destination);
        osc.start(starts[i]);
        osc.stop(starts[i] + durs[i]);
      }
    });
  }

  // ── Level complete: fast ascending arpeggio ──
  private genLevelComplete(): Promise<AudioBuffer> {
    return this.render(0.8, (ctx) => {
      const notes = [523, 659, 784, 1047];
      for (let i = 0; i < notes.length; i++) {
        const t = i * 0.12;
        const osc = ctx.createOscillator();
        osc.type = "square";
        osc.frequency.value = notes[i];
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.25, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.25);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.25);
      }
    });
  }

  // ── Power-up: rising bright sweep ──
  private genPowerUp(): Promise<AudioBuffer> {
    return this.render(0.3, (ctx) => {
      const osc = ctx.createOscillator();
      osc.type = "square";
      osc.frequency.setValueAtTime(400, 0);
      osc.frequency.exponentialRampToValueAtTime(1200, 0.25);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.25, 0);
      gain.gain.exponentialRampToValueAtTime(0.01, 0.3);
      osc.connect(gain).connect(ctx.destination);
      osc.start(0);
      osc.stop(0.3);
    });
  }
}
