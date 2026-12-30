import type Phaser from "phaser";
import { Actor } from "./Actor";
import type { EnemyPlacement } from "@/types/game";

const WALK_SPEED = [80, 100, 120];
const HOP_EVERY_MS = [1500, 1300, 1050];

export class Enemy extends Actor {
  readonly kind: EnemyPlacement["kind"];
  /** Can't move for this long: frozen solid, or just dizzy. */
  stillMs = 0;
  frozen = false;
  private clock: number;
  private homeY: number;

  constructor(
    scene: Phaser.Scene,
    private place: EnemyPlacement,
    private readonly chapter: number,
  ) {
    super(scene, place.x, place.y + (place.kind === "flyer" ? 20 : 0), 40, 42, `${place.kind}-0`);
    this.kind = place.kind;
    this.homeY = this.y;
    // Offsets each enemy's rhythm so groups don't move in step.
    this.clock = (place.x * 7) % 1000;
    this.facing = -1;
    if (this.kind === "flyer") this.body.setAllowGravity(false);
  }

  update(delta: number, playerX: number, playerY: number): void {
    if (this.stillMs > 0) {
      this.stillMs -= delta;
      this.body.setVelocityX(0);
      if (this.kind === "flyer") this.body.setVelocityY(0);
      if (!this.frozen) this.view.setAngle(Math.sin(this.stillMs / 70) * 12);
      return;
    }
    this.clock += delta;
    if (this.kind === "walker") this.walk();
    else if (this.kind === "flyer") this.fly(playerX, playerY);
    else this.hop(playerX);
  }

  freeze(ms: number): void {
    this.stillMs = ms;
    this.frozen = true;
    this.body.setVelocity(0, 0).setImmovable(true);
    this.view.setAngle(0).setTint(0x7fd4ff);
  }

  daze(ms: number): void {
    this.stillMs = ms;
  }

  /** Moves somewhere else for good, and guards that spot from now on. */
  relocate(x: number, feetY: number): void {
    this.body.reset(x, feetY - this.body.halfHeight - 1);
    const half = (this.place.maxX - this.place.minX) / 2;
    this.place = { ...this.place, x, minX: x - Math.min(half, 40), maxX: x + Math.min(half, 40) };
    this.homeY = this.y;
  }

  private walk(): void {
    this.turnAtEdges();
    this.body.setVelocityX(WALK_SPEED[this.chapter] * this.facing);
    this.show(["walker-0", "walker-1", "walker-2", "walker-1"][Math.floor(this.clock / 130) % 4]);
    // Two walking frames can look alike, so a small waddle carries the motion.
    this.view.setAngle(Math.sin(this.clock / 110) * 4);
  }

  private fly(playerX: number, playerY: number): void {
    this.show(["flyer-0", "flyer-1", "flyer-2", "flyer-1"][Math.floor(this.clock / 85) % 4]);
    const near = Math.abs(playerX - this.x) < 330;
    if (Math.abs(playerX - this.x) > 12) this.facing = playerX < this.x ? -1 : 1;
    const reach = this.chapter === 2 ? 90 : 55;
    const drop = near ? Math.max(-reach, Math.min(reach, playerY - this.homeY)) : 0;
    const goalX = this.place.x + Math.sin(this.clock / 900) * 80;
    const goalY = this.homeY + drop + Math.sin(this.clock / 330) * 26;
    this.body.setVelocity((goalX - this.x) * 1.8, (goalY - this.y) * 1.8);
  }

  private hop(playerX: number): void {
    if (!this.onGround) {
      this.show("hopper-1");
      this.turnAtEdges();
      this.body.setVelocityX(130 * this.facing);
      return;
    }
    this.show("hopper-0");
    this.body.setVelocityX(0);
    const left = HOP_EVERY_MS[this.chapter] - this.clock;
    if (left < 260 && left > 0) this.squash(1.18, 0.78);
    if (left <= 0) {
      this.clock = 0;
      this.facing = playerX < this.x ? -1 : 1;
      this.turnAtEdges();
      this.body.setVelocityY(-560);
      this.squash(0.8, 1.25);
    }
  }

  private turnAtEdges(): void {
    if (this.body.left <= this.place.minX) this.facing = 1;
    else if (this.body.right >= this.place.maxX) this.facing = -1;
  }
}
