import type Phaser from "phaser";
import { Actor } from "./Actor";
import type { ArenaData, BossType } from "@/types/game";

const HEALTH: Record<BossType, number> = { charger: 4, orbiter: 8, overlord: 12 };
const BOX: Record<BossType, [number, number]> = { charger: [92, 92], orbiter: [80, 84], overlord: [78, 112] };
/** After a hit lands, the boss can't be hurt again for this long. */
const IMMUNE_MS = 480;

export type HitResult = "hurt" | "blocked" | "dead";

/** What a boss can do to the level around it. */
export interface BossWorld {
  playerX(): number;
  playerY(): number;
  shoot(x: number, y: number, vx: number, vy: number): void;
  shockwave(x: number, dir: 1 | -1): void;
  shake(strength: number): void;
}

/**
 * Three bosses, one per chapter:
 *
 * - charger: rushes from wall to wall. Only open to attack while dizzy from hitting one.
 * - orbiter: hovers behind a ring of orbs and shoots. Break the ring or come from above.
 * - overlord: leaps around the arena. Shockwaves on the floor, shots from the ledges, and
 *   everything faster once it's at half health.
 */
export class Boss extends Actor {
  readonly maxHp: number;
  hp: number;
  /** Shield orbs, for the orbiter. Null is an orb that has been popped. */
  orbs: (Phaser.GameObjects.Image | null)[] = [];
  dead = false;

  private mode: "windup" | "charge" | "dizzy" | "wait" | "leap" = "windup";
  private modeMs = 0;
  private immuneMs = 0;
  private clock = 0;
  private shotMs = 0;
  private spin = 0;
  /** Where the orbiter is in its side-to-side path. */
  private sway = 0;
  private regrowMs = 0;
  private leaps = 0;
  private readonly hoverY: number;
  private readonly centerX: number;

  constructor(
    scene: Phaser.Scene,
    private readonly arena: ArenaData,
    private readonly world: BossWorld,
  ) {
    const x = arena.right - 260;
    const [w, h] = BOX[arena.boss];
    super(scene, x, arena.floorY - (arena.boss === "orbiter" ? 150 : 0), w, h, `boss-${arena.boss}`);
    this.hp = this.maxHp = HEALTH[arena.boss];
    this.facing = -1;
    this.hoverY = this.y;
    this.centerX = (arena.left + arena.right) / 2;
    this.view.setDepth(12);
    if (arena.boss === "orbiter") {
      this.body.setAllowGravity(false);
      this.growOrbs();
    }
  }

  get kind(): BossType {
    return this.arena.boss;
  }

  get raging(): boolean {
    return this.hp <= this.maxHp / 2;
  }

  /** 0 at full health, close to 1 near the end. Bosses speed up with it. */
  private get anger(): number {
    return 1 - this.hp / this.maxHp;
  }

  get immune(): boolean {
    return this.immuneMs > 0;
  }

  /** Only the charger has a guard up, and only while it isn't dizzy. */
  get guarded(): boolean {
    return this.kind === "charger" && this.mode !== "dizzy";
  }

  hit(): HitResult {
    if (this.dead || this.immune || this.guarded) return "blocked";
    this.hp--;
    this.immuneMs = IMMUNE_MS;
    this.squash(1.2, 0.82);
    this.view.setTintFill(0xffffff);
    this.scene.time.delayedCall(90, () => this.view.active && this.view.clearTint());
    if (this.hp <= 0) {
      this.dead = true;
      this.body.setVelocity(0, 0);
      this.body.enable = false;
      this.orbs.forEach((orb) => orb?.destroy());
      this.orbs = [];
      return "dead";
    }
    if (this.kind === "charger") this.enter("windup");
    if (this.kind === "orbiter") this.growOrbs();
    if (this.kind === "overlord" && this.raging) this.show("boss-overlord-rage");
    return "hurt";
  }

  /** Runs even while time is stopped, so a frozen boss can be hit more than once. */
  recover(delta: number): void {
    if (this.dead) return;
    this.immuneMs = Math.max(0, this.immuneMs - delta);
    this.view.setAlpha(this.immune && Math.floor(this.immuneMs / 60) % 2 === 0 ? 0.55 : 1);
  }

  update(delta: number): void {
    if (this.dead) return;
    this.clock += delta;
    this.modeMs += delta;
    if (this.kind === "charger") this.updateCharger();
    else if (this.kind === "orbiter") this.updateOrbiter(delta);
    else this.updateOverlord();
  }

  private enter(mode: Boss["mode"]): void {
    this.mode = mode;
    this.modeMs = 0;
  }

  private facePlayer(): void {
    this.facing = this.world.playerX() < this.x ? -1 : 1;
  }

  private updateCharger(): void {
    this.show(this.mode === "charge" ? "boss-charger-act" : "boss-charger");
    if (this.mode === "windup") {
      this.facePlayer();
      this.body.setVelocityX(0);
      this.view.setAngle(Math.sin(this.modeMs / 24) * 2.5);
      if (this.modeMs > 750 - this.anger * 420) {
        this.view.setAngle(0);
        this.enter("charge");
      }
    } else if (this.mode === "charge") {
      this.body.setVelocityX(this.facing * (430 + this.anger * 260));
      this.view.setAngle(this.facing * 6);
      const atWall =
        this.facing < 0 ? this.body.left <= this.arena.left + 30 : this.body.right >= this.arena.right - 30;
      if (atWall) {
        this.body.setVelocityX(0);
        this.squash(0.75, 1.15);
        this.world.shake(0.012);
        this.enter("dizzy");
      }
    } else {
      this.body.setVelocityX(0);
      this.view.setAngle(Math.sin(this.modeMs / 130) * 9);
      if (this.modeMs > 2300 - this.anger * 700) {
        this.view.setAngle(0);
        this.enter("windup");
      }
    }
  }

  private growOrbs(): void {
    this.regrowMs = 0;
    for (let i = 0; i < 5; i++) {
      this.orbs[i] ??= this.scene.add.image(this.x, this.y, "shield-orb").setScale(1.7).setDepth(13);
    }
  }

  private updateOrbiter(delta: number): void {
    this.facePlayer();
    this.sway += delta / (1700 - this.anger * 700);
    const goalX = this.centerX + Math.sin(this.sway) * 330;
    const goalY = this.hoverY + Math.sin(this.clock / 700) * 46;
    this.body.setVelocity((goalX - this.x) * 2, (goalY - this.y) * 2);

    this.spin += delta * (0.0016 + this.anger * 0.0018);
    this.orbs.forEach((orb, i) => {
      // Six places for five orbs leaves a gap to aim through.
      const angle = this.spin + (i / 6) * Math.PI * 2;
      orb?.setPosition(this.x + Math.cos(angle) * 96, this.y + Math.sin(angle) * 96);
    });
    if (this.orbs.some((orb) => !orb)) {
      this.regrowMs += delta;
      if (this.regrowMs > 4200) this.growOrbs();
    }

    this.shotMs += delta;
    this.show(this.shotMs < 350 && this.clock > 400 ? "boss-orbiter-act" : "boss-orbiter");
    if (this.shotMs > 2300 - this.anger * 1000) {
      this.shotMs = 0;
      this.aimedShots(this.raging ? 2 : 1, 230);
    }
  }

  popOrb(orb: Phaser.GameObjects.Image): void {
    this.orbs = this.orbs.map((o) => (o === orb ? null : o));
    orb.destroy();
  }

  private aimedShots(count: number, speed: number): void {
    const aim = Math.atan2(this.world.playerY() - this.y, this.world.playerX() - this.x);
    for (let i = 0; i < count; i++) {
      const angle = aim + (i - (count - 1) / 2) * 0.34;
      this.world.shoot(this.x, this.y, Math.cos(angle) * speed, Math.sin(angle) * speed);
    }
    this.squash(1.12, 0.9);
  }

  private updateOverlord(): void {
    if (this.mode === "leap") {
      if (this.modeMs > 120 && this.onGround) this.landLeap();
      return;
    }
    this.body.setVelocityX(0);
    this.facePlayer();
    const wait = this.raging ? 720 : 1150;
    if (this.modeMs > wait - 260) this.squash(1.12, 0.84);
    if (this.modeMs > wait) this.startLeap();
  }

  private startLeap(): void {
    this.leaps++;
    const margin = 90;
    // Every second leap goes for the player. The others go to a ledge.
    const perches = this.arena.perches.filter((p) => Math.abs(p.x - this.x) > 120);
    const target =
      this.leaps % 2 === 0
        ? {
            x: Math.max(this.arena.left + margin, Math.min(this.arena.right - margin, this.world.playerX())),
            y: this.arena.floorY,
          }
        : perches[Math.floor(Math.random() * perches.length)];
    const gravity = this.body.world.gravity.y;
    const rise = Math.max(0, this.feet - target.y) + 70;
    const up = Math.sqrt((2 * rise) / gravity);
    const down = Math.sqrt((2 * Math.max(10, target.y - (this.feet - rise))) / gravity);
    this.body.setVelocity((target.x - this.x) / (up + down), -gravity * up);
    this.squash(0.82, 1.2);
    this.enter("leap");
  }

  private landLeap(): void {
    this.body.setVelocityX(0);
    this.squash(1.25, 0.76);
    this.enter("wait");
    this.world.shake(0.01);
    if (Math.abs(this.feet - this.arena.floorY) < 8) {
      this.world.shockwave(this.x - 40, -1);
      this.world.shockwave(this.x + 40, 1);
    } else {
      this.aimedShots(this.raging ? 3 : 1, 290);
    }
  }

  /** Moves the shield along with the picture during the entrance, before the fight starts. */
  placeOrbs(): void {
    this.orbs.forEach((orb, i) => {
      const angle = this.spin + (i / 6) * Math.PI * 2;
      orb?.setPosition(this.x + Math.cos(angle) * 96, this.y + Math.sin(angle) * 96);
    });
  }

  override destroy(): void {
    this.orbs.forEach((orb) => orb?.destroy());
    super.destroy();
  }
}
