import Phaser from "phaser";
import { SPRITE_SCALE } from "@/lib/art/sliceSheets";
import { CAST_CELLS, HERO_CELLS, OLD_CAST_CELLS } from "@/lib/art/castLayout";
import { POWER_SIGNS, type GamePower } from "@/types/powers";
import type { GameSession } from "../session";

const GENERATED = "generated:";
const heights = new Map([...OLD_CAST_CELLS, ...HERO_CELLS, ...CAST_CELLS].map((cell) => [cell.key, cell.height]));

/** Poses that games saved with the older, smaller sheet don't have, and the nearest one they do. */
const OLDER: Record<string, string> = {
  "hero-idle-0": "hero-idle",
  "hero-idle-1": "hero-idle",
  "hero-run-3": "hero-run-1",
  "hero-run-4": "hero-run-0",
  "hero-run-5": "hero-run-1",
  "hero-run-6": "hero-run-2",
  "hero-run-7": "hero-run-1",
  "hero-skid": "hero-idle",
  "hero-duck": "hero-idle",
  "hero-rise": "hero-jump",
  "hero-peak": "hero-jump",
  "hero-fall": "hero-jump",
  "hero-land": "hero-idle",
  "hero-attack-0": "hero-attack",
  "hero-attack-1": "hero-attack",
  "hero-attack-2": "hero-attack",
  "hero-air-attack": "hero-attack",
  "hero-hurt": "hero-jump",
  "hero-glide": "hero-jump",
  "hero-cheer-0": "hero-idle",
  "hero-cheer-1": "hero-jump",
  "walker-2": "walker-1",
  "flyer-2": "flyer-1",
  "boss-charger-act": "boss-charger",
  "boss-orbiter-act": "boss-orbiter",
  "grow-item": "power-up",
};

/** Stand-in textures for each sprite, used when that sprite wasn't generated. */
const STAND_INS: Record<string, string> = {
  "hero-idle": "hero-idle",
  "hero-run-0": "hero-run-0",
  "hero-run-1": "hero-run-1",
  "hero-run-2": "hero-run-2",
  "hero-jump": "hero-jump-0",
  "hero-attack": "hero-attack-1",
  "sidekick-0": "shield-orb",
  "sidekick-1": "shield-orb",
  "walker-0": "enemy-a",
  "walker-1": "enemy-a",
  "flyer-0": "enemy-b",
  "flyer-1": "enemy-b",
  "hopper-0": "enemy-a",
  "hopper-1": "enemy-a",
  "boss-overlord-rage": "boss-overlord",
  "weapon-icon": "weapon-pickup",
  heart: "stand-in-heart",
  checkpoint: "stand-in-flag",
  hazard: "spikes",
};

export interface Art {
  key: string;
  /** Multiply the texture by this to get its size in the game. */
  scale: number;
}

/** Copies the generated sprites into Phaser. */
export function loadGeneratedSprites(scene: Phaser.Scene, session: GameSession): void {
  for (const [key, canvas] of Object.entries(session.sprites ?? {})) {
    const name = GENERATED + key;
    if (scene.textures.exists(name)) scene.textures.remove(name);
    const texture = scene.textures.addCanvas(name, canvas);
    // Generated art has soft edges. Nearest-neighbor scaling makes them crawl.
    texture?.setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
}

/** Finds the best texture for a sprite: the generated one, or its stand-in. */
export function art(scene: Phaser.Scene, key: string): Art {
  if (scene.textures.exists(GENERATED + key)) return { key: GENERATED + key, scale: 1 / SPRITE_SCALE };
  if (OLDER[key]) return art(scene, OLDER[key]);
  const standIn = STAND_INS[key] ?? key;
  const source = scene.textures.get(standIn).getSourceImage();
  return { key: standIn, scale: (heights.get(key) ?? source.height) / source.height };
}

/** This game's own drawing of a power, or a plain sign for games that don't have one. */
export function powerArt(scene: Phaser.Scene, power: GamePower, slot: number): Art {
  const drawn = `${GENERATED}power-${slot}`;
  if (scene.textures.exists(drawn)) return { key: drawn, scale: 1 / SPRITE_SCALE };
  const key = `sign-${power.id}`;
  if (!scene.textures.exists(key)) {
    const canvas = scene.textures.createCanvas(key, 96, 96)!;
    const context = canvas.getContext();
    context.font = "72px sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(POWER_SIGNS[power.id], 48, 54);
    canvas.refresh();
    canvas.setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
  return { key, scale: 0.5 };
}
