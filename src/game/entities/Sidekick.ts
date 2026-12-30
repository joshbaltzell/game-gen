import type Phaser from "phaser";
import { art } from "../art/ArtKit";
import type { Player } from "./Player";

/** The companion from the player's words. Follows the hero and powers the mid-air boost. */
export class Sidekick {
  readonly view: Phaser.GameObjects.Image;
  private readonly idle;
  private readonly cheer;
  /** Somewhere to fly to, for fetching. */
  errand: { x: number; y: number } | null = null;
  /** Grown huge, with the hero on its back. */
  ridden = false;
  private time = 0;
  private boostMs = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
  ) {
    this.idle = art(scene, "sidekick-0");
    this.cheer = art(scene, "sidekick-1");
    this.view = scene.add.image(player.x - 50, player.y - 40, this.idle.key).setDepth(19);
  }

  boost(): void {
    this.boostMs = 340;
    this.view.setPosition(this.player.x, this.player.feet + 12);
  }

  update(delta: number): void {
    this.time += delta;
    const cheering = this.boostMs > 0 || this.player.celebrating;
    const look = cheering ? this.cheer : this.idle;
    this.view.setTexture(look.key).setScale(look.scale);

    if (this.ridden) {
      const gallop = Math.abs(this.player.body.velocity.x) > 40 && this.player.onGround;
      const bounce = gallop ? Math.abs(Math.sin(this.time / 70)) * 7 : 0;
      this.view.setScale(look.scale * 2).setFlipX(this.player.facing < 0);
      this.view.setPosition(this.player.x, this.player.feet - this.view.displayHeight / 2 + 4 - bounce);
      this.view.setAngle(gallop ? Math.sin(this.time / 70) * 5 : 0);
      return;
    }
    this.view.setAngle(0);
    if (this.errand) {
      const dx = this.errand.x - this.view.x;
      const dy = this.errand.y - this.view.y;
      const step = Math.min(1, delta / Math.hypot(dx, dy || 1));
      this.view.x += dx * step;
      this.view.y += dy * step;
      this.view.setFlipX(dx < 0);
      return;
    }
    if (this.boostMs > 0) {
      this.boostMs -= delta;
      this.view.y += delta * 0.05;
      return;
    }
    const x = this.player.x - this.player.facing * 48;
    const y = this.player.y - 34 + Math.sin(this.time / 260) * 7;
    const follow = 1 - Math.exp(-delta / 130);
    this.view.x += (x - this.view.x) * follow;
    this.view.y += (y - this.view.y) * follow;
    this.view.setFlipX(this.player.x < this.view.x);
  }
}
