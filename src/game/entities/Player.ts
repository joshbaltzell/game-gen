import type Phaser from "phaser";
import { Actor } from "./Actor";
import { FEEL, PLAYER, type Feel } from "../physics";
import type { Controls } from "../systems/Controls";
import type { AudioManager } from "../systems/AudioManager";

export const MAX_HEARTS = 3;
const HURT_MS = 1400;
const STAR_MS = 8000;
const STAR_TINTS = [0xffe066, 0xff9ecd, 0x9be7ff, 0xb8ff9b];

export type JumpKind = "jump" | "boost";

export class Player extends Actor {
  hearts = MAX_HEARTS;
  attackMs = 0;
  starMs = 0;
  celebrating = false;
  big = false;
  canGlide = false;
  gliding = false;
  /** Set by the level's twist. 1 is normal grip. */
  grip = 1;
  /** Set by the scene while the hero is on a hillside, to lean into it. */
  lean = 0;
  // ─── Set by superpowers ───
  /** Multiplies top speed. */
  speedScale = 1;
  /** Jumps in the air beyond the sidekick's boost. */
  extraHops = 0;
  /** While set, the hero moves exactly this way and ignores the controls. */
  move: { vx: number; vy: number } | null = null;
  /** Turns gravity off, so the power can steer up and down. */
  floating = false;
  /** Upside down, falling into the sky. */
  flipped = false;
  /** Can't be hurt for this long, and passes through enemies. */
  guardMs = 0;
  /** Knocks out enemies by touching them. */
  rams = false;
  /** Passes through blocks. */
  phasing = false;
  /** Drawn this way instead of the usual animation. */
  pose: string | null = null;
  /** Turns the picture around its middle, in degrees. */
  spin = 0;
  /** Raises the picture off the ground, for riding. */
  viewLift = 0;
  /** Gets the first say when a hit lands. Returning true soaks it up. */
  absorb: (() => boolean) | null = null;
  tiny = false;
  low = false;

  /** Set by the scene when the sidekick gives a mid-air boost. */
  onJump: (kind: JumpKind) => void = () => {};
  onLand: (speed: number) => void = () => {};

  private hurtMs = 0;
  private coyoteMs = 0;
  private bufferMs = 0;
  private holdMs = 0;
  private holding = false;
  /** Only a jump the player started can be cut short. Springs and stomps always go full height. */
  private canCut = false;
  private hopsLeft = 1;
  private wasOnGround = true;
  private fallSpeed = 0;
  private runMs = 0;
  private landMs = 0;
  private idleMs = 0;
  private skidding = false;

  constructor(
    scene: Phaser.Scene,
    x: number,
    feetY: number,
    private readonly audio?: AudioManager,
    readonly feel: Feel = FEEL.classic,
  ) {
    super(scene, x, feetY, 30, 58, "hero-idle-0");
    this.view.setDepth(20);
    this.body.setDragX(feel.drag);
    this.body.setMaxVelocity(feel.runSpeed, PLAYER.maxFallSpeed);
    this.body.setCollideWorldBounds(true);
    // The world has no floor, so pits work.
    this.body.world.setBoundsCollision(true, true, false, false);
  }

  get isSafe(): boolean {
    return this.hurtMs > 0 || this.starMs > 0 || this.guardMs > 0;
  }

  get hasStar(): boolean {
    return this.starMs > 0;
  }

  /** Whether a jump in the air is still available. */
  get boostReady(): boolean {
    return this.hopsLeft > 0;
  }

  get topSpeed(): number {
    return this.feel.runSpeed * this.speedScale * (this.hasStar ? PLAYER.starSpeedFactor : 1);
  }

  update(controls: Controls, delta: number): void {
    const body = this.body;
    const ground = this.onGround && body.velocity.y >= -1;

    if (ground && !this.wasOnGround) {
      this.squash(1.22, 0.8);
      this.onLand(this.fallSpeed);
      if (this.fallSpeed > 420) this.landMs = 110;
    }
    this.wasOnGround = ground;
    this.fallSpeed = body.velocity.y;

    this.tickTimers(delta);

    body.setAllowGravity(!this.move && !this.floating);
    body.setMaxVelocity(
      Math.max(this.topSpeed, Math.abs(this.move?.vx ?? 0)),
      Math.max(PLAYER.maxFallSpeed, Math.abs(this.move?.vy ?? 0)),
    );
    if (this.move) {
      this.gliding = this.skidding = this.holding = false;
      body.setAccelerationX(0).setGravityY(0);
      body.setVelocity(this.move.vx, this.move.vy);
      this.updateLook(ground, Math.abs(body.velocity.x), delta);
      return;
    }

    this.gliding = this.canGlide && !ground && controls.jump && body.velocity.y > 0 && !this.holding && !this.flipped;
    const falling = !ground && body.velocity.y > 0 && !this.gliding;
    // Twice the world's pull, upward, leaves the hero falling into the sky as fast as they'd fall to the ground.
    body.setGravityY(
      this.flipped ? -2 * body.world.gravity.y : falling ? PLAYER.extraFallGravity * this.feel.gravity : 0,
    );
    if (this.gliding && body.velocity.y > PLAYER.glideFallSpeed) body.setVelocityY(PLAYER.glideFallSpeed);
    if (controls.left !== controls.right) {
      this.facing = controls.left ? -1 : 1;
      // Turning is quicker than speeding up, so the hero feels responsive.
      const turning = Math.sign(body.velocity.x) === -this.facing;
      this.skidding = turning && Math.abs(body.velocity.x) > 90;
      const push = ground || this.flipped ? this.feel.acceleration : this.feel.airAcceleration;
      // Slow starters still need to turn around in good time.
      const turn = turning ? Math.max(push * 1.8, 4200) : push;
      body.setAccelerationX(this.facing * turn * this.grip * Math.max(1, this.speedScale));
    } else {
      this.skidding = false;
      body.setAccelerationX(0);
    }

    if (!this.flipped && !this.floating) this.updateJump(controls, ground, delta);
    this.updateLook(ground, Math.abs(body.velocity.x), delta);
  }

  private tickTimers(delta: number): void {
    this.attackMs -= delta;
    this.guardMs -= delta;
    if (this.hurtMs > 0) {
      this.hurtMs -= delta;
      this.view.setAlpha(this.hurtMs > 0 && Math.floor(this.hurtMs / 90) % 2 === 0 ? 0.35 : 1);
    }
    if (this.starMs > 0) {
      this.starMs -= delta;
      if (this.starMs > 0) {
        // Flickers faster near the end as a warning.
        const step = this.starMs < 2000 ? 60 : 120;
        this.view.setTint(STAR_TINTS[Math.floor(this.starMs / step) % STAR_TINTS.length]);
      } else {
        this.view.clearTint();
      }
    }
  }

  private updateJump(controls: Controls, ground: boolean, delta: number): void {
    const body = this.body;
    if (ground) {
      this.coyoteMs = PLAYER.coyoteMs;
      this.hopsLeft = 1 + this.extraHops;
    } else {
      this.coyoteMs -= delta;
    }
    this.bufferMs = controls.jumpPressed ? PLAYER.jumpBufferMs : this.bufferMs - delta;

    if (this.bufferMs > 0 && this.coyoteMs > 0) {
      body.setVelocityY(PLAYER.jumpVelocity * this.feel.jump);
      this.holding = true;
      this.canCut = true;
      this.holdMs = 0;
      this.coyoteMs = 0;
      this.bufferMs = 0;
      this.squash(0.82, 1.2);
      this.audio?.play("sfx-jump");
      this.onJump("jump");
      return;
    }
    if (controls.jumpPressed && !ground && this.hopsLeft > 0) {
      body.setVelocityY(PLAYER.doubleJumpVelocity * this.feel.jump);
      this.hopsLeft--;
      this.holding = false;
      this.canCut = false;
      this.bufferMs = 0;
      this.squash(0.8, 1.22);
      this.audio?.play("sfx-jump", 1.35);
      this.onJump("boost");
      return;
    }

    if (this.holding && controls.jump && body.velocity.y < 0) {
      this.holdMs += delta;
      if (this.holdMs < PLAYER.jumpHoldMs) body.setVelocityY(PLAYER.jumpHoldVelocity * this.feel.jump);
      else this.holding = false;
    } else {
      this.holding = false;
    }
    if (this.canCut && !controls.jump && body.velocity.y < -50) {
      body.setVelocityY(body.velocity.y * 0.6);
    }
    if (body.velocity.y >= 0) this.canCut = false;
  }

  private updateLook(ground: boolean, speed: number, delta: number): void {
    this.landMs -= delta;
    this.idleMs += delta;
    // Leans into hills, sprints, and glides. Eased, so it never snaps.
    const forward = ground ? Math.min(1.6, speed / PLAYER.runSpeed) * 4 : this.gliding ? 10 : 0;
    this.view.angle += (this.lean + forward * this.facing - this.view.angle) * 0.2;

    const vy = this.body.velocity.y;
    if (this.pose && !this.celebrating) this.show(this.pose);
    else if (this.celebrating) this.show(Math.floor(this.idleMs / 260) % 2 === 0 ? "hero-cheer-1" : "hero-cheer-0");
    else if (this.hurtMs > HURT_MS - 350) this.show("hero-hurt");
    else if (this.attackMs > 0) {
      const step = this.attackMs > 170 ? 0 : this.attackMs > 70 ? 1 : 2;
      this.show(ground ? `hero-attack-${step}` : "hero-air-attack");
    } else if (this.gliding) this.show("hero-glide");
    else if (!ground) this.show(vy < -170 ? "hero-rise" : vy < 170 ? "hero-peak" : "hero-fall");
    else if (this.skidding) this.show("hero-skid");
    else if (speed > 40) {
      this.runMs += delta * (speed / PLAYER.runSpeed);
      this.show(`hero-run-${Math.floor(this.runMs / 58) % 8}`);
      this.idleMs = 0;
    } else if (this.landMs > 0) this.show("hero-land");
    else {
      this.runMs = 0;
      this.show(this.idleMs % 3200 > 3040 ? "hero-idle-1" : "hero-idle-0");
      // A slow breath, so standing still never looks frozen.
      this.squashY += Math.sin(this.idleMs / 330) * 0.0032;
    }
  }

  /** Throws the hero upward, for stomps, springs, and spikes. Also refills the boost. */
  launch(velocity: number): void {
    this.body.setVelocityY(velocity);
    this.hopsLeft = 1 + this.extraHops;
    this.canCut = false;
    this.holding = false;
    this.squash(0.8, 1.25);
  }

  setBig(big: boolean): void {
    if (big === this.big) return;
    this.big = big;
    this.refit();
    this.squash(big ? 0.7 : 1.3, big ? 1.4 : 0.7);
  }

  setTiny(tiny: boolean): void {
    if (tiny === this.tiny) return;
    this.tiny = tiny;
    this.refit();
    this.squash(tiny ? 1.4 : 0.7, tiny ? 0.7 : 1.4);
  }

  /** Ducks under things, for sliding and rolling. */
  setLow(low: boolean): void {
    if (low === this.low) return;
    this.low = low;
    this.refit();
  }

  /** Changes the body's size without moving the feet. */
  private refit(): void {
    this.sizeScale = this.tiny ? 0.48 : this.big ? 1.26 : 1;
    const [width, tall] = this.tiny ? [18, 28] : this.big ? [34, 72] : [30, 58];
    const height = this.low ? tall * 0.55 : tall;
    const feet = this.feet;
    const { x: vx, y: vy } = this.body.velocity;
    this.body.setSize(width, height, true);
    this.body.reset(this.x, feet - height / 2);
    this.body.setVelocity(vx, vy);
  }

  override syncView(): void {
    super.syncView();
    if (!this.active) return;
    const { center, top } = this.body;
    if (this.spin !== 0) {
      this.view.setOrigin(0.5, 0.5).setPosition(center.x, center.y).setAngle(this.spin);
      return;
    }
    this.view.setOrigin(0.5, this.flipped ? 0 : 1).setFlipY(this.flipped);
    if (this.flipped) this.view.setY(top - 2);
    else this.view.y -= this.viewLift;
  }

  /** Takes a hit. Being big soaks up one. Returns false if the hero was protected. */
  hurt(fromX: number): boolean {
    if (this.isSafe) return false;
    if (this.absorb?.()) {
      this.hurtMs = HURT_MS * 0.6;
      return false;
    }
    if (this.big) this.setBig(false);
    else this.hearts--;
    this.hurtMs = HURT_MS;
    this.launch(-380);
    this.body.setVelocityX(this.x < fromX ? -320 : 320);
    return true;
  }

  /** Puts the hero down somewhere safe, after a fall. */
  placeAt(x: number, feetY: number): void {
    this.body.reset(x, feetY - this.body.halfHeight - 2);
    this.hurtMs = HURT_MS;
  }

  startStar(): void {
    this.starMs = STAR_MS;
    this.hurtMs = 0;
    this.view.setAlpha(1);
  }
}
