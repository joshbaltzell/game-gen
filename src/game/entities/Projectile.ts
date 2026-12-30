import type Phaser from "phaser";
import { art } from "../art/ArtKit";
import type { Player } from "./Player";
import type { WeaponType } from "@/types/game";

export const WEAPON_COOLDOWN: Record<WeaponType, number> = {
  fireball: 280,
  boomerang: 420,
  wave: 340,
  lob: 380,
  bounce: 340,
  spread: 460,
};
export const WEAPON_LIMIT: Record<WeaponType, number> = {
  fireball: 3,
  boomerang: 1,
  wave: 1,
  lob: 2,
  bounce: 2,
  spread: 6,
};

const SIZE: Record<WeaponType, [number, number]> = {
  fireball: [24, 24],
  boomerang: [54, 54],
  wave: [84, 84],
  lob: [38, 38],
  bounce: [36, 36],
  spread: [22, 22],
};
const SPEED: Record<WeaponType, number> = { fireball: 640, boomerang: 520, wave: 0, lob: 400, bounce: 470, spread: 600 };
const GRAVITY = 1500;
const LIFE_MS: Record<WeaponType, number> = {
  fireball: 1100,
  boomerang: 3500,
  wave: 190,
  lob: 1800,
  bounce: 1900,
  spread: 520,
};

/**
 * One shot from the hero.
 *
 * - fireball: fast and straight, bending slightly toward a target. Stops at the first hit.
 * - boomerang: flies out, bending the same way, then comes back. Hits everything once each way.
 * - wave: a short, wide swing in front of the hero.
 * - lob: thrown in a high arc. Bursts where it lands, hitting everything close by.
 * - bounce: skips along the ground.
 * - spread: three short-range shots in a fan.
 */
export class Projectile {
  readonly view: Phaser.GameObjects.Image;
  alive = true;
  private age = 0;
  private vx: number;
  private vy = 0;
  private returning = false;
  /** Things already hit, so one swing can't land on every frame. */
  private readonly struck = new Set<object>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly player: Player,
    readonly type: WeaponType,
    aimAt: { x: number; y: number } | null,
    /** Which shot of a spread this is: -1, 0, or 1. */
    fan = 0,
    color?: number,
  ) {
    const dir = player.facing;
    const look = type === "boomerang" || type === "lob" || type === "bounce" ? art(scene, "weapon-icon") : { key: `shot-${type === "spread" ? "fireball" : type}`, scale: 1 };
    this.view = scene.add
      .image(player.x + dir * 26, player.y - 2, look.key)
      .setScale(look.scale)
      .setDepth(22)
      .setFlipX(dir < 0);
    this.vx = dir * SPEED[type];
    if (type === "wave" && color !== undefined) this.view.setTint(color);
    if ((type === "fireball" || type === "boomerang") && aimAt) {
      const steep = (aimAt.y - player.y) / Math.max(60, Math.abs(aimAt.x - player.x));
      this.vy = Math.abs(this.vx) * Math.max(-0.4, Math.min(0.4, steep));
    }
    if (type === "lob") this.vy = -470;
    if (type === "spread") this.vy = fan * 210;
    if (type === "wave") this.followSwing();
  }

  get stopsOnHit(): boolean {
    return this.type !== "boomerang" && this.type !== "wave";
  }

  bounds(out: Phaser.Geom.Rectangle): Phaser.Geom.Rectangle {
    const [w, h] = SIZE[this.type];
    return out.setTo(this.view.x - w / 2, this.view.y - h / 2, w, h);
  }

  /** Records a hit. Returns false if this shot already hit that target. */
  strike(target: object): boolean {
    if (this.struck.has(target)) return false;
    this.struck.add(target);
    return true;
  }

  update(delta: number): void {
    this.age += delta;
    if (this.age > LIFE_MS[this.type]) {
      this.destroy();
      return;
    }
    const seconds = delta / 1000;
    if (this.type === "wave") {
      this.followSwing();
      return;
    }
    if (this.type === "boomerang") {
      this.view.rotation += delta * 0.02 * Math.sign(this.vx || 1);
      if (!this.returning && this.age > 520) {
        this.returning = true;
        this.struck.clear();
      }
      if (this.returning) {
        const dx = this.player.x - this.view.x;
        const dy = this.player.y - this.view.y;
        const distance = Math.hypot(dx, dy);
        if (distance < 34) {
          this.destroy();
          return;
        }
        this.vx = (dx / distance) * 620;
        this.vy = (dy / distance) * 620;
      }
    }
    if (this.type === "lob" || this.type === "bounce") {
      this.vy += GRAVITY * seconds;
      this.view.rotation += delta * 0.014 * Math.sign(this.vx);
    }
    this.view.x += this.vx * seconds;
    this.view.y += this.vy * seconds;
  }

  /** Skips off the ground. */
  bounceAt(floorY: number): void {
    this.view.y = floorY - SIZE.bounce[1] / 2;
    this.vy = -430;
  }

  private followSwing(): void {
    const dir = this.player.facing;
    const t = Math.min(1, this.age / LIFE_MS.wave);
    this.view.setPosition(this.player.x + dir * 44, this.player.y - 4);
    this.view.setFlipX(dir < 0);
    this.view.setRotation(dir * (-0.9 + t * 1.6));
    this.view.setAlpha(1 - t * t);
  }

  destroy(): void {
    this.alive = false;
    this.view.destroy();
  }
}
