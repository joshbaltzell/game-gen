import type Phaser from "phaser";
import { powerArt, type Art } from "../art/ArtKit";
import type { Enemy } from "../entities/Enemy";
import type { Player } from "../entities/Player";
import type { Sidekick } from "../entities/Sidekick";
import type { AudioManager, SfxKey } from "../systems/AudioManager";
import type { Controls } from "../systems/Controls";
import type { Effects } from "../systems/Effects";
import { powerInfo, type GamePower, type PowerId } from "@/types/powers";

interface Spot {
  x: number;
  y: number;
}
export interface Shot {
  view: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  life: number;
  /** Bounced back by the hero, so it hits the boss instead. */
  turned?: boolean;
}

/** What a superpower can see and do in the level. */
export interface PowerHost {
  readonly scene: Phaser.Scene;
  readonly player: Player;
  readonly sidekick: Sidekick;
  readonly fx: Effects;
  readonly audio?: AudioManager;
  enemies(): Enemy[];
  defeat(enemy: Enemy): void;
  /** Where the boss is, during a fight. */
  bossSpot(): (Spot & { reach: number }) | null;
  hitBoss(x: number, y: number): void;
  shots(): Shot[];
  coins(): Spot[];
  collect(coin: Spot): void;
  bricks(): Spot[];
  smash(brick: Spot): void;
  /** Tops of ledges and blocks. */
  perches(): Spot[];
  /** Whether a body at this spot would be stuck in something solid. */
  solidAt(x: number, y: number): boolean;
  /** Keeps a position inside the level, or inside the arena during a fight. */
  clampX(x: number): number;
  addStep(x: number, y: number, art: Art): { destroy(): void };
  addSnack(x: number, y: number): void;
  safeSpot(): Spot;
  setHearts(hearts: number): void;
}

interface Behavior {
  /** Runs on a press. Returning false means nothing happened, so there's no wait. */
  start?(p: Powers): boolean | void;
  /** Each frame while active, or every frame for held and always-on powers. */
  update?(p: Powers, delta: number): void;
  end?(p: Powers): void;
  /** A second press ends it early. */
  toggles?: boolean;
  /** Over as soon as it starts, though what it leaves behind may last. */
  instant?: boolean;
}

const COLORS = [0x8fe3ff, 0xff9ecd, 0xb8ff9b];
const HISTORY_MS = 3000;

/** Runs whichever superpower the hero has now. */
export class Powers {
  power: GamePower;
  /** Which of the game's powers this is, for its picture. */
  slot = 0;
  /** Milliseconds left of the current use. */
  active = 0;
  /** Milliseconds until it can be used again. */
  rest = 0;
  /** From 0 to 1, for held powers. */
  charge = 1;
  /** Where enemies think the hero is. */
  lure: Spot | null = null;
  timeStopped = false;
  /** Counts down after a use, so prizes nearby can tell. */
  usedMs = 0;
  /** Where the last use happened, since many powers carry the hero away. */
  usedAt: Spot = { x: 0, y: 0 };

  // Read and written by the behaviors below.
  held = false;
  pressed = false;
  jumpHeld = false;
  age = 0;
  full = false;
  target: Spot | null = null;
  props: Phaser.GameObjects.Image[] = [];
  readonly history: { x: number; feet: number; hearts: number; ms: number }[] = [];
  private bufferMs = 0;
  private spits: { view: Phaser.GameObjects.Image; dir: number; life: number; struck: Set<object> }[] = [];
  private steps: { solid: { destroy(): void }; life: number }[] = [];
  private bombs: { view: Phaser.GameObjects.Image; fuse: number }[] = [];
  private readonly lines: Phaser.GameObjects.Graphics;
  private clock = 0;

  constructor(
    readonly host: PowerHost,
    powers: GamePower[],
    slot: number,
  ) {
    this.lines = host.scene.add.graphics().setDepth(19);
    this.power = powers[slot % powers.length];
    this.slot = slot % powers.length;
    this.settle();
  }

  get id(): PowerId {
    return this.power.id;
  }
  get color(): number {
    return COLORS[this.slot % COLORS.length];
  }
  get always(): boolean {
    return powerInfo(this.id).use === "always";
  }
  /** Being used right now, or a moment ago. */
  get using(): boolean {
    return this.active > 0 || this.usedMs > 0;
  }
  /** From 0 to 1, for the meter on screen. */
  get level(): number {
    const { use, rest, lasts } = powerInfo(this.id);
    if (use === "always") return 1;
    if (use === "hold") return this.charge;
    if (this.active > 0 && lasts > 0) return this.active / lasts;
    return this.rest > 0 ? 1 - this.rest / Math.max(1, rest) : 1;
  }

  give(power: GamePower, slot: number): void {
    this.stop();
    this.clearProps();
    this.power = power;
    this.slot = slot;
    this.settle();
  }

  /** Ends whatever is running, for falls and boss entrances. */
  stop(): void {
    if (this.active > 0) this.finish();
    this.resetHero();
  }

  private settle(): void {
    this.active = this.rest = this.age = this.usedMs = 0;
    this.charge = 1;
    this.full = false;
    this.target = null;
    this.resetHero();
  }

  private resetHero(): void {
    const { player, sidekick } = this.host;
    player.move = player.pose = player.absorb = null;
    player.floating = player.flipped = player.rams = player.phasing = false;
    player.speedScale = player.tiny && this.id === "tiny" ? 1.2 : 1;
    player.spin = player.viewLift = 0;
    player.extraHops = this.id === "air_hop" ? 3 : 0;
    player.canGlide = this.id === "glide";
    player.setLow(false);
    if (this.id !== "tiny") player.setTiny(false);
    player.view.setAlpha(1);
    sidekick.ridden = false;
    sidekick.errand = null;
    this.lure = null;
    this.timeStopped = false;
    this.lines.clear();
  }

  update(controls: Controls, delta: number): void {
    const { use, lasts } = powerInfo(this.id);
    const behavior = BEHAVIORS[this.id];
    this.clock += delta;
    this.usedMs -= delta;
    if (this.active <= 0) this.rest -= delta;
    this.remember(delta);
    this.lines.clear();

    this.held = controls.power;
    this.pressed = controls.powerPressed;
    this.jumpHeld = controls.jump;
    // A press just before it's ready still counts.
    this.bufferMs = this.pressed ? 140 : this.bufferMs - delta;

    if (use !== "press") behavior.update?.(this, delta);
    else if (this.active > 0) {
      this.age += delta;
      this.active -= delta;
      behavior.update?.(this, delta);
      if (this.active > 0 && behavior.toggles && this.pressed && this.age > 150) {
        this.active = 0;
        this.bufferMs = 0;
      }
      if (this.active <= 0) this.finish();
    } else if (this.bufferMs > 0 && this.rest <= 0) {
      this.bufferMs = 0;
      this.age = 0;
      // Noted first, because starting can move the hero.
      this.mark();
      if (behavior.start?.(this) !== false) {
        if (lasts > 0 && !behavior.instant) this.active = lasts;
        else this.rest = powerInfo(this.id).rest;
      }
    }
    this.updateSpits(delta);
    this.updateSteps(delta);
    this.updateBombs(delta);
  }

  /** Notes a use, for prizes that open when a power is used beside them. */
  mark(ms = 350): void {
    this.usedMs = ms;
    this.usedAt = { x: this.host.player.x, y: this.host.player.y };
  }

  finish(): void {
    this.active = 0;
    BEHAVIORS[this.id].end?.(this);
    this.resetHero();
    this.clearProps();
    this.rest = powerInfo(this.id).rest;
  }

  /** Undoes a fall, for the power that can. Returns true if it did. */
  catchFall(): boolean {
    if (this.id !== "rewind" || this.rest > 0) return false;
    const spot = this.host.safeSpot();
    this.host.player.placeAt(spot.x, spot.y);
    this.rest = powerInfo("rewind").rest;
    this.say("Never happened!");
    this.mark();
    return true;
  }

  /** Called for every coin, however it was picked up. */
  countCoin(): void {
    if (this.id !== "magnet" || ++this.age % 10 !== 0) return;
    const { x, y } = this.host.player;
    this.explode(x, y, 280);
    this.puff(x, y, 70, 0, -40);
    this.mark();
  }

  // ─── Tools for the behaviors ───

  /** Pictures of this power, drawn by the game's artist. */
  prop(x: number, y: number, height: number, depth = 21): Phaser.GameObjects.Image {
    return this.picture(this.look(), x, y, height, depth);
  }

  /** What a power that isn't in use yet looks like. */
  preview(power: GamePower, slot: number, x: number, y: number): Phaser.GameObjects.Image {
    return this.picture(powerArt(this.host.scene, power, slot), x, y, 44, 9);
  }

  private look() {
    return powerArt(this.host.scene, this.power, this.slot);
  }

  private picture({ key, scale }: Art, x: number, y: number, height: number, depth: number) {
    const view = this.host.scene.add.image(x, y, key).setDepth(depth);
    const natural = view.height * scale;
    return view.setScale((scale * height) / natural);
  }

  keep(view: Phaser.GameObjects.Image): Phaser.GameObjects.Image {
    this.props.push(view);
    return view;
  }

  clearProps(): void {
    this.props.forEach((view) => view.destroy());
    this.props = [];
  }

  /** A picture that drifts off and fades. */
  puff(x: number, y: number, height: number, vx = 0, vy = 0, ms = 420): void {
    const view = this.prop(x, y, height, 18).setAlpha(0.85);
    this.host.scene.tweens.add({
      targets: view,
      x: x + vx,
      y: y + vy,
      alpha: 0,
      scale: view.scale * 1.5,
      duration: ms,
      onComplete: () => view.destroy(),
    });
  }

  /** A fading copy of the hero, for speed and teleports. */
  afterimage(alpha = 0.5): void {
    const { player, scene } = this.host;
    const from = player.view;
    const copy = scene.add
      .image(from.x, from.y, from.texture.key)
      .setOrigin(from.originX, from.originY)
      .setScale(from.scaleX, from.scaleY)
      .setFlip(from.flipX, from.flipY)
      .setAngle(from.angle)
      .setDepth(17)
      .setAlpha(alpha)
      .setTintFill(this.color);
    scene.tweens.add({ targets: copy, alpha: 0, duration: 260, onComplete: () => copy.destroy() });
  }

  every(ms: number, delta: number): boolean {
    return Math.floor(this.clock / ms) !== Math.floor((this.clock - delta) / ms);
  }

  sound(key: SfxKey, rate = 1): void {
    this.host.audio?.play(key, rate);
  }

  say(text: string): void {
    const { player, fx } = this.host;
    fx.popup(player.x, player.body.top - 12, text, "#ffe066");
  }

  /** Knocks out everything within reach. */
  blast(x: number, y: number, radius: number, { bricks = false, shots = true } = {}): number {
    let hits = 0;
    for (const enemy of this.host.enemies()) {
      if (Math.hypot(enemy.x - x, enemy.y - y) > radius) continue;
      this.host.defeat(enemy);
      hits++;
    }
    const boss = this.host.bossSpot();
    if (boss && Math.hypot(boss.x - x, boss.y - y) < radius + boss.reach) this.host.hitBoss(x, y);
    if (bricks) {
      for (const b of this.host.bricks()) if (Math.hypot(b.x - x, b.y - y) < radius + 20) this.host.smash(b);
    }
    if (shots) for (const s of this.host.shots()) if (Math.hypot(s.view.x - x, s.view.y - y) < radius) s.life = 0;
    return hits;
  }

  ring(x: number, y: number, radius: number, color = this.color): void {
    const circle = this.host.scene.add.circle(x, y, radius).setStrokeStyle(7, color).setDepth(24).setScale(0.15);
    this.host.scene.tweens.add({
      targets: circle,
      scale: 1,
      alpha: 0,
      duration: 340,
      ease: "Quad.easeOut",
      onComplete: () => circle.destroy(),
    });
  }

  rope(to: Spot): void {
    const { player } = this.host;
    this.lines.lineStyle(9, 0x231a3d, 1).lineBetween(player.x, player.y, to.x, to.y);
    this.lines.lineStyle(5, this.color, 1).lineBetween(player.x, player.y, to.x, to.y);
  }

  glow(height: number, length: number): void {
    const { player } = this.host;
    const x = player.facing > 0 ? player.x + 22 : player.x - 22 - length;
    for (const [share, color, alpha] of [
      [1, this.color, 0.35],
      [0.7, this.color, 0.8],
      [0.35, 0xffffff, 1],
    ]) {
      const h = height * share * (1 + Math.sin(this.clock / 24) * 0.12);
      this.lines.fillStyle(color, alpha).fillRoundedRect(x, player.y - h / 2, length, h, h / 2);
    }
  }

  private remember(delta: number): void {
    const { player } = this.host;
    this.history.forEach((h) => (h.ms += delta));
    while (this.history.length > 0 && this.history[0].ms > HISTORY_MS) this.history.shift();
    const last = this.history[this.history.length - 1];
    if (player.onGround && (!last || last.ms > 80)) {
      this.history.push({ x: player.x, feet: player.feet, hearts: player.hearts, ms: 0 });
    }
  }

  // ─── Things a power leaves behind, which outlast a change of power ───

  spit(): void {
    const { player } = this.host;
    this.spits.push({
      view: this.prop(player.x + player.facing * 30, player.y - 4, 46, 22),
      dir: player.facing,
      life: 900,
      struck: new Set(),
    });
  }

  private updateSpits(delta: number): void {
    this.spits = this.spits.filter((s) => {
      s.life -= delta;
      s.view.x += (s.dir * 780 * delta) / 1000;
      s.view.angle += delta * 1.1 * s.dir;
      for (const enemy of this.host.enemies()) {
        if (Math.abs(enemy.x - s.view.x) < 46 && Math.abs(enemy.y - s.view.y) < 50) this.host.defeat(enemy);
      }
      const boss = this.host.bossSpot();
      if (boss && !s.struck.has(this) && Math.hypot(boss.x - s.view.x, boss.y - s.view.y) < boss.reach + 26) {
        s.struck.add(this);
        this.host.hitBoss(s.view.x, s.view.y);
      }
      for (const b of this.host.bricks()) if (Math.hypot(b.x - s.view.x, b.y - s.view.y) < 52) this.host.smash(b);
      if (s.life <= 0) s.view.destroy();
      return s.life > 0;
    });
  }

  addStep(x: number, y: number): void {
    if (this.steps.length >= 3) this.steps.shift()!.solid.destroy();
    this.steps.push({ solid: this.host.addStep(x, y, this.look()), life: powerInfo("cloud_step").lasts });
  }

  private updateSteps(delta: number): void {
    this.steps = this.steps.filter((s) => {
      s.life -= delta;
      if (s.life <= 0) s.solid.destroy();
      return s.life > 0;
    });
  }

  addBomb(): void {
    const { player } = this.host;
    this.bombs.push({ view: this.prop(player.x + player.facing * 16, player.feet - 20, 40, 11), fuse: powerInfo("bomb").lasts });
  }

  private updateBombs(delta: number): void {
    const { player, fx } = this.host;
    this.bombs = this.bombs.filter((b) => {
      b.fuse -= delta;
      b.view.setAngle(Math.sin(b.fuse / 40) * 10);
      if (b.fuse < 300) b.view.setTint(Math.floor(b.fuse / 50) % 2 ? 0xffffff : 0xff6a5a);
      if (b.fuse > 0) return true;
      const { x, y } = b.view;
      this.explode(x, y, 150);
      if (Math.hypot(player.x - x, player.y - y) < 150) {
        // Rides the blast without getting hurt.
        player.guardMs = Math.max(player.guardMs, 250);
        player.launch(-960);
      }
      fx.burst(x, y, [0xffc629, 0xff7a2f, 0xffffff], 22, 320);
      b.view.destroy();
      this.mark();
      return false;
    });
  }

  explode(x: number, y: number, radius: number): void {
    this.ring(x, y, radius);
    this.blast(x, y, radius, { bricks: true });
    this.host.fx.shake(0.008, 180);
    this.sound("sfx-enemy-hit", 0.5);
  }
}

const BEHAVIORS: Record<PowerId, Behavior> = {
  dash: {
    start(p) {
      const { player } = p.host;
      player.move = { vx: player.facing * 980, vy: 0 };
      player.guardMs = 260;
      player.pose = "hero-air-attack";
      p.sound("sfx-weapon-fire", 0.6);
    },
    update(p, delta) {
      p.afterimage();
      if (p.every(50, delta)) p.puff(p.host.player.x, p.host.player.y, 40, -p.host.player.facing * 30);
    },
    end(p) {
      p.host.player.body.setVelocityX(p.host.player.facing * p.host.player.topSpeed);
    },
  },

  roll: {
    start(p) {
      const { player } = p.host;
      player.rams = true;
      player.speedScale = 1.7;
      player.setLow(true);
      player.pose = "hero-duck";
      p.keep(p.prop(player.x, player.y, 58, 21).setAlpha(0.75));
      p.sound("sfx-jump", 0.6);
    },
    update(p, delta) {
      const { player } = p.host;
      player.spin += delta * 1.1 * player.facing;
      // Rolls on by itself, so nobody has to hold a direction.
      player.body.setVelocityX(player.facing * player.topSpeed);
      p.props[0]?.setPosition(player.x, player.y).setAngle(player.spin);
      if (p.every(70, delta)) p.afterimage(0.3);
      const boss = p.host.bossSpot();
      if (boss && Math.hypot(boss.x - player.x, boss.y - player.y) < boss.reach + 30) p.host.hitBoss(player.x, player.y);
      for (const b of p.host.bricks()) if (Math.hypot(b.x - player.x, b.y - player.y) < 58) p.host.smash(b);
    },
  },

  slide: {
    start(p) {
      const { player } = p.host;
      const diving = !player.onGround;
      player.rams = true;
      player.move = diving ? { vx: player.facing * 520, vy: 760 } : { vx: player.facing * 680, vy: 60 };
      player.setLow(!diving);
      player.pose = diving ? "hero-air-attack" : "hero-duck";
      p.full = diving;
      p.sound("sfx-weapon-fire", 0.8);
    },
    update(p, delta) {
      const { player } = p.host;
      if (p.every(45, delta)) p.puff(player.x - player.facing * 20, player.feet - 14, 26, -player.facing * 30, -8);
      const boss = p.host.bossSpot();
      if (boss && Math.hypot(boss.x - player.x, boss.y - player.y) < boss.reach + 26) {
        p.host.hitBoss(player.x, player.y);
        player.guardMs = 300;
        player.move = null;
        player.launch(-420);
        p.active = 0;
      } else if (p.full && player.onGround) {
        p.full = false;
        player.move = { vx: player.facing * 560, vy: 60 };
        player.setLow(true);
        player.pose = "hero-duck";
        p.active = 260;
      } else if (p.full) p.active = Math.max(p.active, 60);
      // Slides off an edge into a normal fall.
      else if (!player.onGround && p.age > 60 && player.move) player.move.vy = 220;
    },
  },

  hover: {
    update(p, delta) {
      const { player } = p.host;
      const flying = p.held && p.charge > 0;
      player.floating = flying;
      player.pose = flying ? "hero-rise" : null;
      if (flying) {
        p.charge = Math.max(0, p.charge - delta / powerInfo("hover").lasts);
        const { body } = player;
        body.setVelocityY(Math.max(-430, body.velocity.y - delta * 2.6));
        p.mark(200);
        // The exhaust scorches whatever is underneath.
        for (const e of p.host.enemies()) {
          if (Math.abs(e.x - player.x) < 40 && e.y > player.y && e.y - player.feet < 90) p.host.defeat(e);
        }
        if (p.every(70, delta)) {
          p.puff(player.x - player.facing * 8, player.feet + 6, 30, (Math.random() - 0.5) * 30, 60);
          p.sound("sfx-weapon-fire", 0.45);
        }
      } else if (player.onGround) p.charge = Math.min(1, p.charge + delta / 380);
    },
  },

  glide: {
    update(p, delta) {
      const { player } = p.host;
      if (!player.gliding) return;
      p.mark(200);
      if (p.every(160, delta)) p.puff(player.x, player.y - 24, 26, -player.facing * 34, -14);
    },
  },

  air_hop: {
    update(p) {
      const { player } = p.host;
      const rising = !player.onGround && player.body.velocity.y < -500;
      if (rising && !p.full) p.puff(player.x, player.feet, 34, 0, 34);
      p.full = rising;
    },
  },

  super_jump: {
    update(p, delta) {
      const { player } = p.host;
      if (p.held && player.onGround) {
        if (!p.full) p.charge = 0;
        p.full = true;
        p.charge = Math.min(1, p.charge + delta / powerInfo("super_jump").lasts);
        player.speedScale = 0.25;
        player.pose = "hero-duck";
        player.squash(1 + p.charge * 0.3, 1 - p.charge * 0.3);
        if (p.every(90, delta)) p.host.fx.dust(player.x, player.feet, 2);
        return;
      }
      if (p.full) {
        player.speedScale = 1;
        player.pose = null;
        if (!p.held && player.onGround) {
          player.launch(-(640 + 680 * p.charge));
          player.guardMs = 350;
          p.puff(player.x, player.feet - 10, 60, 0, 20);
          p.host.fx.dust(player.x, player.feet, 8);
          p.sound("sfx-jump", 0.6);
          p.mark(700);
        }
        p.full = false;
        p.charge = 1;
      }
      // Smashes up through bricks.
      if (player.body.velocity.y < -500) {
        if (p.usedMs > 0) p.afterimage(0.25);
        for (const b of p.host.bricks()) {
          if (Math.abs(b.x - player.x) < 50 && player.body.top - b.y < 60 && player.body.top > b.y) p.host.smash(b);
        }
      }
    },
  },

  grapple: {
    start(p) {
      const { player } = p.host;
      const boss = p.host.bossSpot();
      const near = [
        ...p.host.perches(),
        ...p.host.enemies().map((e) => ({ x: e.x, y: e.y })),
        ...(boss ? [boss] : []),
      ]
        .map((s) => ({ x: s.x, y: s.y, ahead: (s.x - player.x) * player.facing, up: player.y - s.y }))
        .filter((s) => s.ahead > 20 && s.ahead < 440 && s.up > -40 && s.up < 400)
        // Higher is better than closer, because climbing is the point.
        .sort((a, b) => a.ahead - a.up * 0.6 - (b.ahead - b.up * 0.6))[0];
      p.target = near ?? null;
      p.sound("sfx-weapon-fire", 1.5);
      if (!near) {
        // Nothing to grab, so it catches the air and tugs anyway.
        player.launch(-520);
        player.body.setVelocityX(player.facing * player.topSpeed);
        p.puff(player.x + player.facing * 80, player.y - 60, 36);
        p.active = 0;
        return;
      }
      p.keep(p.prop(near.x, near.y, 34, 22));
      player.phasing = true;
      player.rams = true;
      player.pose = "hero-rise";
    },
    update(p) {
      const { player } = p.host;
      if (!p.target) {
        p.active = 0;
        return;
      }
      p.rope(p.target);
      const dx = p.target.x - player.x;
      const dy = p.target.y - 34 - player.y;
      const distance = Math.hypot(dx, dy);
      if (distance < 30) {
        const boss = p.host.bossSpot();
        if (boss && Math.hypot(boss.x - player.x, boss.y - player.y) < boss.reach + 50) p.host.hitBoss(player.x, player.y);
        player.guardMs = 250;
        p.active = 0;
        return;
      }
      const speed = Math.min(950, distance * 28);
      player.move = { vx: (dx / distance) * speed, vy: (dy / distance) * speed };
    },
    end(p) {
      const { player } = p.host;
      if (p.target) player.launch(-360);
      p.target = null;
    },
  },

  blink: {
    start(p) {
      const { player, fx } = p.host;
      p.afterimage(0.8);
      fx.burst(player.x, player.y, [p.color, 0xffffff], 12, 200);
      p.puff(player.x, player.y, 60);
      let x = p.host.clampX(player.x + player.facing * 250);
      // Backs up until there's room to appear.
      while (p.host.solidAt(x, player.y) && Math.abs(x - player.x) > 12) x -= player.facing * 10;
      const { y } = player.body.velocity;
      player.body.reset(x, player.y - 2);
      player.body.setVelocity(player.facing * player.topSpeed, Math.min(y, 0) - 60);
      player.guardMs = 320;
      p.puff(x, player.y, 60);
      fx.burst(x, player.y, [p.color, 0xffffff], 12, 200);
      p.sound("sfx-power-up", 1.7);
      const boss = p.host.bossSpot();
      if (boss && Math.hypot(boss.x - x, boss.y - player.y) < boss.reach + 40) p.host.hitBoss(x, player.y);
    },
  },

  gravity_flip: {
    toggles: true,
    start(p) {
      const { player } = p.host;
      player.flipped = true;
      p.target = { x: 0, y: Math.max(70, player.feet - 440) };
      player.body.setVelocityY(-300);
      p.sound("sfx-jump", 0.5);
    },
    update(p, delta) {
      const { player } = p.host;
      const { body } = player;
      const roof = p.target!.y;
      if (body.y <= roof) {
        body.y = roof;
        body.updateCenter();
        if (body.velocity.y < 0) body.setVelocityY(0);
        // Something to run on, but only where the feet are.
        if (p.every(60, delta)) p.puff(player.x, roof - 10, 24, 0, -12, 500);
        player.pose = Math.abs(body.velocity.x) > 40 ? `hero-run-${Math.floor(p.age / 58) % 8}` : "hero-idle-0";
      } else player.pose = "hero-fall";
      // A warning before the drop.
      player.view.setAlpha(p.active < 900 && Math.floor(p.active / 90) % 2 ? 0.5 : 1);
    },
    end(p) {
      p.host.player.body.setVelocityY(60);
      p.sound("sfx-jump", 0.8);
    },
  },

  bubble: {
    toggles: true,
    start(p) {
      const { player } = p.host;
      player.floating = true;
      player.pose = "hero-peak";
      player.launch(-240);
      player.absorb = () => {
        p.finish();
        return true;
      };
      p.keep(p.prop(player.x, player.y, 104, 23).setAlpha(0.6));
      p.sound("sfx-jump", 1.6);
    },
    update(p) {
      const { player } = p.host;
      const { body } = player;
      const rise = p.jumpHeld ? -230 : -45 + Math.sin(p.age / 260) * 40;
      body.setVelocityY(body.velocity.y + (rise - body.velocity.y) * 0.09);
      p.props[0]?.setPosition(player.x, player.y).setAngle(Math.sin(p.age / 400) * 8);
    },
    end(p) {
      const { player, fx } = p.host;
      fx.burst(player.x, player.y, [p.color, 0xffffff], 18, 260);
      p.sound("sfx-coin", 0.7);
      player.launch(-460);
    },
  },

  cloud_step: {
    instant: true,
    start(p) {
      const { player } = p.host;
      if (player.onGround) p.addStep(player.x + player.facing * 90, player.feet - 120);
      else {
        p.addStep(player.x, player.feet + 6);
        player.body.setVelocityY(Math.max(0, Math.min(60, player.body.velocity.y)));
      }
      p.sound("sfx-jump", 1.2);
      p.host.fx.dust(player.x, player.feet + 6, 6);
    },
  },

  ground_pound: {
    start(p) {
      const { player } = p.host;
      p.full = false;
      // From the ground, it hops first so there's somewhere to fall from.
      p.target = { x: 0, y: player.onGround ? 260 : 130 };
      player.move = { vx: 0, vy: player.onGround ? -560 : -120 };
      player.pose = "hero-duck";
      player.guardMs = 1500;
      p.keep(p.prop(player.x, player.feet, 44, 21));
    },
    update(p) {
      const { player } = p.host;
      p.props[0]?.setPosition(player.x, player.feet + 4);
      if (p.age < p.target!.y) {
        player.spin = (p.age / p.target!.y) * 360 * player.facing;
        return;
      }
      if (!p.full) {
        p.full = true;
        player.spin = 0;
        player.move = { vx: 0, vy: 1150 };
        return;
      }
      p.afterimage(0.35);
      const below = p.host.bricks().find((b) => Math.abs(b.x - player.x) < 50 && Math.abs(b.y - 32 - player.feet) < 26);
      if (below) p.host.smash(below);
      const boss = p.host.bossSpot();
      const onBoss = boss && Math.hypot(boss.x - player.x, boss.y - player.feet) < boss.reach + 10;
      if (below || (!player.onGround && !onBoss)) return;
      p.explode(player.x, player.feet - 20, 185);
      p.host.fx.dust(player.x, player.feet, 14);
      player.guardMs = 350;
      player.squash(1.5, 0.55);
      p.mark();
      p.active = 0;
      if (onBoss) p.full = true;
    },
    end(p) {
      const { player } = p.host;
      player.guardMs = Math.min(player.guardMs, 350);
      if (!player.onGround) player.launch(-420);
      p.full = false;
    },
  },

  shield: {
    start(p) {
      const { player } = p.host;
      p.keep(p.prop(player.x, player.y, 64, 23));
      player.absorb = () => true;
      p.sound("sfx-power-up", 0.7);
    },
    update(p) {
      const { player } = p.host;
      const x = player.x + player.facing * 30;
      p.props[0]?.setPosition(x, player.y).setAlpha(p.active < 600 && Math.floor(p.active / 80) % 2 ? 0.4 : 1);
      for (const s of p.host.shots()) {
        if (s.turned || Math.hypot(s.view.x - player.x, s.view.y - player.y) > 78) continue;
        const boss = p.host.bossSpot();
        const aim = boss ? Math.atan2(boss.y - s.view.y, boss.x - s.view.x) : player.facing > 0 ? 0 : Math.PI;
        s.turned = true;
        s.vx = Math.cos(aim) * 620;
        s.vy = Math.sin(aim) * 620;
        s.life = 1500;
        s.view.setTint(p.color);
        p.sound("sfx-enemy-hit", 2);
        p.ring(x, player.y, 60);
      }
      p.blast(x, player.y, 58, { shots: false });
    },
  },

  orbit: {
    update(p, delta) {
      const { player } = p.host;
      while (p.props.length < 3) p.keep(p.prop(player.x, player.y, 30, 21)).setData("wait", 0);
      p.props.forEach((view, i) => {
        const wait = (view.getData("wait") as number) - delta;
        view.setData("wait", wait).setVisible(wait <= 0);
        const angle = p.host.scene.time.now / 380 + (i / 3) * Math.PI * 2;
        view.setPosition(player.x + Math.cos(angle) * 78, player.y + Math.sin(angle) * 58);
        if (wait > 0) return;
        const enemy = p.host.enemies().find((e) => Math.hypot(e.x - view.x, e.y - view.y) < 38);
        const shot = p.host.shots().find((s) => Math.hypot(s.view.x - view.x, s.view.y - view.y) < 34);
        const boss = p.host.bossSpot();
        const onBoss = boss && Math.hypot(boss.x - view.x, boss.y - view.y) < boss.reach + 6;
        if (!enemy && !shot && !onBoss) return;
        if (enemy) p.host.defeat(enemy);
        if (shot) shot.life = 0;
        if (onBoss) p.host.hitBoss(view.x, view.y);
        p.host.fx.burst(view.x, view.y, [p.color, 0xffffff], 8);
        view.setData("wait", 4500);
        p.mark();
      });
    },
  },

  whirlwind: {
    start(p) {
      const { player } = p.host;
      player.guardMs = 1100;
      player.pose = "hero-attack-1";
      for (let i = 0; i < 4; i++) p.keep(p.prop(player.x, player.y, 40, 22));
      p.sound("sfx-weapon-fire", 0.5);
    },
    update(p, delta) {
      const { player } = p.host;
      player.squashX = Math.cos(p.age / 45);
      if (player.body.velocity.y > 90) player.body.setVelocityY(90);
      p.props.forEach((view, i) => {
        const angle = p.age / 75 + (i / 4) * Math.PI * 2;
        view.setPosition(player.x + Math.cos(angle) * 62, player.y - 34 + i * 22).setDepth(Math.sin(angle) > 0 ? 22 : 18);
      });
      for (const e of p.host.enemies()) {
        const dx = player.x - e.x;
        const dy = player.y - e.y;
        if (Math.hypot(dx, dy) < 280) e.body.reset(e.x + dx * delta * 0.007, e.y + dy * delta * 0.007);
      }
      p.blast(player.x, player.y, 76);
    },
  },

  freeze: {
    instant: true,
    start(p) {
      const { player, fx } = p.host;
      for (const e of p.host.enemies()) if (Math.hypot(e.x - player.x, e.y - player.y) < 360) e.freeze(powerInfo("freeze").lasts);
      for (const s of p.host.shots()) if (Math.hypot(s.view.x - player.x, s.view.y - player.y) < 360) s.life = 0;
      const boss = p.host.bossSpot();
      if (boss && Math.hypot(boss.x - player.x, boss.y - player.y) < 260 + boss.reach) p.host.hitBoss(boss.x, boss.y);
      p.ring(player.x, player.y, 360);
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        p.puff(player.x, player.y, 32, Math.cos(angle) * 240, Math.sin(angle) * 240, 480);
      }
      fx.burst(player.x, player.y, [0x8fe3ff, 0xffffff], 20, 380);
      p.sound("sfx-coin", 0.5);
    },
  },

  bomb: {
    instant: true,
    start(p) {
      p.addBomb();
      p.sound("sfx-coin", 0.4);
    },
  },

  beam: {
    start(p) {
      p.host.player.pose = "hero-attack-1";
      p.host.player.speedScale = 0.3;
      p.sound("sfx-boss-defeat", 1.6);
      p.host.fx.shake(0.004, 600);
    },
    update(p, delta) {
      const { player } = p.host;
      const length = 640;
      p.glow(64, length);
      if (p.every(60, delta)) p.puff(player.x + player.facing * (60 + Math.random() * 500), player.y, 36, player.facing * 120, (Math.random() - 0.5) * 50);
      const hit = (s: Spot, reach: number) => {
        const ahead = (s.x - player.x) * player.facing;
        return ahead > -10 && ahead < length && Math.abs(s.y - player.y) < 34 + reach;
      };
      for (const e of p.host.enemies()) if (hit(e, 22)) p.host.defeat(e);
      for (const b of p.host.bricks()) if (hit(b, 30)) p.host.smash(b);
      for (const s of p.host.shots()) if (hit(s.view, 10)) s.life = 0;
      const boss = p.host.bossSpot();
      if (boss && hit(boss, boss.reach)) p.host.hitBoss(boss.x, player.y);
    },
  },

  fetch: {
    start(p) {
      p.sound("sfx-jump", 2);
      const { player, sidekick } = p.host;
      p.puff(player.x, player.body.top - 20, 34, 0, -20);
      if (Math.abs(sidekick.view.x - player.x) > 300) sidekick.view.setPosition(player.x, player.y - 34);
      p.full = false;
    },
    update(p) {
      const { player, sidekick } = p.host;
      const near = (s: Spot, reach: number) => Math.hypot(s.x - player.x, s.y - player.y) < reach;
      const boss = p.host.bossSpot();
      // One bite of the boss per trip. The rest of the time it dodges about collecting things.
      const goal: Spot | undefined =
        p.host.enemies().find((e) => near(e, 560)) ??
        (boss && !p.full ? boss : undefined) ??
        p.host.coins().find((c) => near(c, 420));
      sidekick.errand = goal ? { x: goal.x, y: goal.y } : null;
      if (!goal) {
        if (p.age > 500) p.active = 0;
        return;
      }
      if (Math.hypot(sidekick.view.x - goal.x, sidekick.view.y - goal.y) > 26) return;
      const enemy = p.host.enemies().find((e) => e === goal);
      if (enemy) p.host.defeat(enemy);
      else if (goal === boss) {
        p.host.hitBoss(goal.x, goal.y);
        p.full = true;
      } else p.host.collect(goal);
    },
  },

  inhale: {
    update(p, delta) {
      const { player, fx } = p.host;
      if (p.full) {
        player.pose = null;
        player.squash(1.22, 0.95);
        p.charge = 1;
        if (!p.pressed) return;
        p.full = false;
        p.spit();
        p.mark();
        player.attackMs = 220;
        p.sound("sfx-weapon-fire", 0.7);
        return;
      }
      if (!p.held) {
        p.age = 0;
        player.pose = null;
        p.charge = 1;
        return;
      }
      p.age += delta;
      p.mark(200);
      player.pose = "hero-attack-0";
      p.charge = 1 - Math.min(1, p.age / powerInfo("inhale").lasts);
      const mouth = { x: player.x + player.facing * 24, y: player.y };
      if (p.every(50, delta)) {
        const far = 120 + Math.random() * 180;
        const y = player.y + (Math.random() - 0.5) * 120;
        p.puff(mouth.x + player.facing * far, y, 16, -player.facing * far, mouth.y - y, 240);
      }
      const swallow = () => {
        p.full = true;
        fx.burst(mouth.x, mouth.y, [p.color, 0xffffff], 10);
        p.sound("sfx-power-up", 0.6);
        p.say("Gulp!");
      };
      for (const e of p.host.enemies()) {
        const ahead = (e.x - player.x) * player.facing;
        if (ahead < 0 || ahead > 330 || Math.abs(e.y - player.y) > 110) continue;
        // Can't fight back while being swallowed.
        e.daze(200);
        e.body.reset(e.x - player.facing * delta * 0.62, e.y + (player.y - e.y) * 0.1);
        if (ahead < 58) {
          p.host.defeat(e);
          return swallow();
        }
      }
      for (const s of p.host.shots()) {
        if (Math.hypot(s.view.x - mouth.x, s.view.y - mouth.y) > 90) continue;
        s.life = 0;
        return swallow();
      }
      // Enough air makes a puff worth spitting, so it's never useless.
      if (p.age > powerInfo("inhale").lasts) swallow();
    },
  },

  mount: {
    toggles: true,
    start(p) {
      const { player, sidekick, fx } = p.host;
      sidekick.ridden = true;
      player.viewLift = 44;
      player.rams = true;
      player.speedScale = 1.4;
      player.absorb = () => {
        p.finish();
        return true;
      };
      player.launch(-380);
      fx.burst(player.x, player.feet, [p.color, 0xffffff], 18, 260);
      p.sound("sfx-power-up", 0.8);
    },
    update(p, delta) {
      const { player } = p.host;
      player.pose = player.attackMs > 0 ? null : "hero-duck";
      for (const b of p.host.bricks()) if (Math.hypot(b.x - player.x, b.y - player.y) < 66) p.host.smash(b);
      const boss = p.host.bossSpot();
      if (boss && Math.hypot(boss.x - player.x, boss.y - player.y) < boss.reach + 34) {
        p.host.hitBoss(player.x, player.y);
        player.guardMs = 400;
        player.launch(-420);
      }
      if (player.onGround && Math.abs(player.body.velocity.x) > 200 && p.every(110, delta)) p.host.fx.dust(player.x, player.feet, 3);
    },
    end(p) {
      p.host.player.launch(-420);
      p.host.fx.burst(p.host.player.x, p.host.player.feet, [p.color, 0xffffff], 12);
    },
  },

  magnet: {
    update(p, delta) {
      const { player } = p.host;
      for (const c of p.host.coins()) {
        const dx = player.x - c.x;
        const dy = player.y - c.y;
        const distance = Math.hypot(dx, dy);
        if (distance > 380) continue;
        const step = Math.min(distance, (delta * (420 - distance)) / 260 + 2);
        c.x += (dx / (distance || 1)) * step;
        c.y += (dy / (distance || 1)) * step;
      }
    },
  },

  tiny: {
    start(p) {
      const { player, fx } = p.host;
      player.setTiny(!player.tiny);
      player.speedScale = player.tiny ? 1.2 : 1;
      p.puff(player.x, player.y, 60);
      fx.burst(player.x, player.y, [p.color, 0xffffff], 12);
      p.sound("sfx-power-up", player.tiny ? 1.8 : 0.7);
    },
  },

  ghost: {
    start(p) {
      const { player } = p.host;
      player.guardMs = powerInfo("ghost").lasts;
      player.phasing = true;
      p.keep(p.prop(player.x, player.y, 74, 21).setAlpha(0.55));
      p.sound("sfx-player-damage", 1.8);
    },
    update(p, delta) {
      const { player } = p.host;
      player.view.setAlpha(p.active < 500 && Math.floor(p.active / 70) % 2 ? 0.8 : 0.4);
      p.props[0]?.setPosition(player.x, player.y - 4 + Math.sin(p.age / 150) * 5).setFlipX(player.facing < 0);
      if (p.every(120, delta)) p.afterimage(0.2);
    },
    end(p) {
      const { player } = p.host;
      player.guardMs = 250;
      // Never lets the hero turn solid inside a block.
      while (p.host.solidAt(player.x, player.y)) player.body.reset(player.x, player.y - 8);
    },
  },

  time_stop: {
    start(p) {
      p.timeStopped = true;
      p.host.scene.cameras.main.flash(160, 200, 220, 255);
      p.ring(p.host.player.x, p.host.player.y, 700);
      p.keep(p.prop(p.host.player.x, p.host.player.y, 40, 23));
      p.sound("sfx-boss-defeat", 0.5);
    },
    update(p, delta) {
      const { player } = p.host;
      const left = p.active / powerInfo("time_stop").lasts;
      p.props[0]?.setPosition(player.x, player.body.top - 34).setAngle(left * 1080);
      if (p.every(500, delta)) p.sound("sfx-coin", 0.4);
    },
  },

  snack_curse: {
    start(p) {
      const { player, fx } = p.host;
      const near = p.host.enemies().filter((e) => Math.hypot(e.x - player.x, e.y - player.y) < 380);
      const boss = p.host.bossSpot();
      p.ring(player.x, player.y, 380);
      p.puff(player.x, player.body.top - 20, 50, 0, -30);
      p.sound("sfx-power-up", 1.3);
      for (const e of near) {
        const spot = { x: e.x, y: e.y };
        p.host.defeat(e);
        p.host.addSnack(spot.x, spot.y);
        fx.burst(spot.x, spot.y, [p.color, 0xffffff], 10);
      }
      if (boss && Math.hypot(boss.x - player.x, boss.y - player.y) < 330) {
        p.host.hitBoss(boss.x, boss.y);
        for (const s of p.host.shots()) {
          s.life = 0;
          p.host.addSnack(s.view.x, s.view.y);
        }
      }
    },
  },

  swap: {
    start(p) {
      const { player, fx } = p.host;
      const from = { x: player.x, feet: player.feet };
      const boss = p.host.bossSpot();
      const enemy = p.host
        .enemies()
        .filter((e) => Math.hypot(e.x - player.x, e.y - player.y) < 560)
        .sort((a, b) => Math.abs(a.x - player.x) - Math.abs(b.x - player.x))[0];
      if (!enemy && !boss) {
        p.say("Nobody to swap with");
        return false;
      }
      p.afterimage(0.8);
      p.sound("sfx-power-up", 1.5);
      player.guardMs = 700;
      if (enemy) {
        const to = { x: enemy.x, feet: enemy.feet };
        enemy.relocate(from.x, from.feet);
        enemy.daze(2600);
        player.body.reset(to.x, to.feet - player.body.halfHeight - 2);
        p.rope({ x: from.x, y: from.feet - 30 });
      } else if (boss) {
        // Bosses are too heavy to swap, so the hero pops out behind it and gets a hit in.
        const x = p.host.clampX(boss.x + Math.sign(boss.x - player.x || 1) * (boss.reach + 80));
        player.body.reset(x, player.y - 4);
        player.facing = boss.x > x ? 1 : -1;
        p.host.hitBoss(boss.x, boss.y);
      }
      for (const s of [from, { x: player.x, feet: player.feet }]) {
        p.puff(s.x, s.feet - 30, 56);
        fx.burst(s.x, s.feet - 30, [p.color, 0xffffff], 10);
      }
      player.launch(-260);
    },
  },

  decoy: {
    start(p) {
      const { player } = p.host;
      p.lure = { x: player.x + player.facing * 30, y: player.y };
      p.keep(p.prop(p.lure.x, player.feet - 34, 72, 19).setFlipX(player.facing < 0));
      player.guardMs = 500;
      p.sound("sfx-power-up", 1.1);
    },
    update(p, delta) {
      const view = p.props[0];
      if (!view || !p.lure) return;
      view.setAngle(Math.sin(p.age / 110) * 7);
      if (p.every(500, delta)) p.host.fx.popup(view.x, view.y - 40, "Hey! Over here!", "#ffffff");
      if (p.active < 500) view.setTint(Math.floor(p.active / 60) % 2 ? 0xffffff : 0xff6a5a);
    },
    end(p) {
      if (p.lure) p.explode(p.lure.x, p.lure.y, 190);
      p.mark();
    },
  },

  rewind: {
    start(p) {
      const { player } = p.host;
      const then = p.history[0];
      if (!then || p.history.length < 3) return false;
      p.afterimage(0.8);
      p.history.slice(0, -1).forEach((h, i) => {
        if (i % 4 === 0) p.puff(h.x, h.feet - 30, 26);
      });
      player.placeAt(p.host.clampX(then.x), then.feet);
      p.host.setHearts(Math.max(player.hearts, then.hearts));
      p.history.length = 0;
      p.host.scene.cameras.main.flash(140, 220, 200, 255);
      p.sound("sfx-power-up", 0.5);
      // Whatever was chasing gets caught in the rewind too.
      p.explode(player.x, player.y, 150);
    },
  },
};
