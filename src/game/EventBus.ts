import type { LevelResult, LevelStart, ResumePoint } from "./session";
import type { PowerId } from "@/types/powers";
import type { WeaponType } from "@/types/game";

export interface HudState {
  hearts: number;
  maxHearts: number;
  coins: number;
  totalCoins: number;
  score: number;
  weapon: WeaponType;
  starSecondsLeft: number;
  /** Grown by a snack. The next hit shrinks the hero instead of costing a heart. */
  big: boolean;
  power: {
    slot: number;
    id: PowerId;
    name: string;
    /** From 0 to 1: how charged, or how close to being ready. */
    level: number;
    active: boolean;
  };
  /** Opened, and how many there are. */
  crystals: [number, number];
  /** Which signpost the hero is standing at. */
  sign: number | null;
  boss: { hp: number; maxHp: number } | null;
}

/** Messages between React, which draws all text, and Phaser, which draws the world. */
interface GameEvents {
  /** Textures are ready and a level can start. */
  ready: () => void;
  hud: (state: HudState) => void;
  "boss-intro": (chapter: number) => void;
  "boss-fight": () => void;
  "boss-hit": (boss: { hp: number; maxHp: number }) => void;
  "checkpoint-reached": () => void;
  "power-ready": (power: { id: PowerId; name: string }) => void;
  "level-clear": (result: LevelResult) => void;
  "player-down": (resume: ResumePoint) => void;

  "start-level": (start: LevelStart) => void;
  pause: () => void;
  resume: () => void;
  mute: (muted: boolean) => void;
}

type Listeners = { [K in keyof GameEvents]?: Set<GameEvents[K]> };

// No Phaser import here, so React pages can load this while rendering on the server.
class TypedEventBus {
  private listeners: Listeners = {};

  /** Adds a listener and returns a function that removes it. */
  on<K extends keyof GameEvents>(event: K, fn: GameEvents[K]): () => void {
    const set = (this.listeners[event] ??= new Set() as Listeners[K]) as Set<GameEvents[K]>;
    set.add(fn);
    return () => {
      set.delete(fn);
    };
  }

  emit<K extends keyof GameEvents>(event: K, ...args: Parameters<GameEvents[K]>): void {
    const set = this.listeners[event] as Set<(...a: Parameters<GameEvents[K]>) => void> | undefined;
    // Copied first, because a listener may remove itself while this runs.
    for (const fn of [...(set ?? [])]) fn(...args);
  }
}

export const EventBus = new TypedEventBus();
