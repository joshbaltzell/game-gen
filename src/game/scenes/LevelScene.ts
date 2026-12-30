import Phaser from "phaser";
import { EventBus, type HudState } from "../EventBus";
import { countStars, type GameSession, type LevelStart, type ResumePoint } from "../session";
import { FEEL, GRAVITY, SPRING_VELOCITY, type Feel } from "../physics";
import { art } from "../art/ArtKit";
import { paletteFor } from "../art/palettes";
import { createSlopeTexture, createTileTextures } from "../art/tiles";
import { Actor } from "../entities/Actor";
import { Boss } from "../entities/Boss";
import { Enemy } from "../entities/Enemy";
import { MAX_HEARTS, Player } from "../entities/Player";
import { Projectile, WEAPON_COOLDOWN, WEAPON_LIMIT } from "../entities/Projectile";
import { Sidekick } from "../entities/Sidekick";
import { WEAPON_FOR_STYLE, weaponTypeFromText } from "../entities/weaponFromText";
import { seededRandom } from "@/lib/seededRandom";
import type { ChapterDesign } from "@/types/design";
import { LevelGenerator } from "../levels/LevelGenerator";
import { plainPower, powersFor } from "../powers/gamePowers";
import { Powers, type PowerHost, type Shot } from "../powers/Powers";
import { POWER_IDS, type GamePower } from "@/types/powers";
import { Controls } from "../systems/Controls";
import { Effects } from "../systems/Effects";
import type { AudioManager } from "../systems/AudioManager";
import type { BlockPlacement, BlockPrize, LevelData, PickupKind, PlatformData, WeaponType } from "@/types/game";

const WEAPONS: WeaponType[] = ["fireball", "boomerang", "wave", "lob", "bounce", "spread"];
/** On tall screens, keep at least this much of the level visible from side to side. */
const VIEW_WIDTH = 620;
const COINS_PER_HEART = 25;
const COMBO_MS = 1600;
const BOSS_INTRO_MS = 2600;

type Phase = "play" | "boss-intro" | "boss" | "won" | "over";
type TileBody = Phaser.GameObjects.TileSprite & { body: Phaser.Physics.Arcade.Body };

/** How long an item takes to hop out of its block. */
const HOP_MS = 720;

interface Item {
  view: Phaser.GameObjects.Image;
  x: number;
  y: number;
}
interface Coin extends Item {
  index: number;
}
interface Pickup extends Item {
  kind: PickupKind;
  /** Where it started, while it's still hopping out of a block. */
  hop?: { x: number; y: number; ms: number };
}
interface Block {
  /** Never moves, so bumping the picture can't push the hero around. */
  solid: Phaser.GameObjects.Zone;
  view: Phaser.GameObjects.Image;
  data: BlockPlacement;
  used: boolean;
}
interface Hostile extends Shot {
  half: { x: number; y: number };
}
interface Crystal {
  index: number;
  x: number;
  y: number;
  views: Phaser.GameObjects.Image[];
}
const SNACKS_PER_HEART = 4;
/** How close to a crystal a power has to be used. */
const CRYSTAL_REACH = 190;
interface Mover {
  tile: TileBody;
  data: PlatformData;
  clock: number;
}
interface Crumble {
  tile: TileBody;
  state: "solid" | "shaking" | "gone";
  ms: number;
}

export class LevelScene extends Phaser.Scene {
  private session!: GameSession;
  private level!: LevelData;
  private start!: LevelStart;
  private phase: Phase = "play";

  private player!: Player;
  private sidekick!: Sidekick;
  private fx!: Effects;
  private audio?: AudioManager;
  private controls!: Controls;
  private feel: Feel = FEEL.classic;
  private powers!: Powers;
  private gamePowers: GamePower[] = [];
  private crystals: Crystal[] = [];
  private opened = new Set<number>();
  private snacks = 0;
  private frameMs = 16;

  private statics!: Phaser.Physics.Arcade.StaticGroup;
  private ledges!: Phaser.Physics.Arcade.StaticGroup;
  private movers: Mover[] = [];
  private crumbles: Crumble[] = [];
  private enemies: Enemy[] = [];
  private coins: Coin[] = [];
  private pickups: Pickup[] = [];
  private springs: Item[] = [];
  private blocks: Block[] = [];
  private blockBodies!: Phaser.Physics.Arcade.StaticGroup;
  private design?: ChapterDesign;
  private gloom?: Phaser.GameObjects.Image;
  /** Whether the hero was standing on something after the last physics step. */
  private footing = false;
  private gustMs = 0;
  private waves: Phaser.GameObjects.TileSprite[] = [];
  private flags: Phaser.GameObjects.Image[] = [];
  /** Whether this level's enemies have been introduced by name. */
  private metEnemies = false;
  private shots: Projectile[] = [];
  private hostiles: Hostile[] = [];
  private boss: Boss | null = null;
  private walls: Phaser.GameObjects.GameObject[] = [];
  private door!: Phaser.GameObjects.Image;

  private weapon: WeaponType = "fireball";
  private score = 0;
  private collected = new Set<number>();
  private heartsLost = 0;
  private elapsedMs = 0;
  private fireMs = 0;
  private combo = 0;
  private comboMs = 0;
  private introMs = 0;
  private blockedMs = 0;
  private safeSpot = { x: 0, y: 0 };
  private resumePoint!: ResumePoint;
  private lastHud = "";
  private readonly rect = new Phaser.Geom.Rectangle();

  constructor() {
    super("Level");
  }

  init(start: LevelStart): void {
    this.start = start;
    this.phase = "play";
    this.movers = [];
    this.crumbles = [];
    this.enemies = [];
    this.coins = [];
    this.pickups = [];
    this.springs = [];
    this.blocks = [];
    this.crystals = [];
    this.snacks = 0;
    this.gloom = undefined;
    this.footing = false;
    this.gustMs = 0;
    this.flags = [];
    this.metEnemies = false;
    this.shots = [];
    this.hostiles = [];
    this.walls = [];
    this.boss = null;
    this.lastHud = "";
    this.fireMs = this.combo = this.comboMs = this.introMs = this.blockedMs = 0;

    const from = start.resume;
    this.score = from?.score ?? start.score;
    this.collected = new Set(from?.collected);
    this.opened = new Set(from?.opened);
    this.heartsLost = from?.heartsLost ?? 0;
    this.elapsedMs = from?.elapsedMs ?? 0;
  }

  create(): void {
    this.session = this.registry.get("session") as GameSession;
    this.audio = this.registry.get("audio") as AudioManager | undefined;
    this.feel = FEEL[this.session.dev?.feel ?? this.session.story?.design?.feel ?? "classic"];
    this.level = LevelGenerator.generate(this.start.chapter, this.session.seed, this.feel);
    this.weapon =
      this.start.resume?.weapon ?? this.start.weapon ?? this.weaponFromWords();
    this.fx = new Effects(this);
    this.controls = new Controls(this);
    createTileTextures(this, paletteFor(this.session.themeId, this.start.chapter));

    this.design = this.session.story?.design?.chapters[this.start.chapter];
    // Any lighter than half, and jumps leave the screen.
    const pull = Math.max(0.5, this.feel.gravity * (this.design?.twist === "low_gravity" ? 0.68 : 1));
    this.physics.world.gravity.y = GRAVITY * pull;
    this.buildPlatforms();
    this.buildScenery();
    this.buildBlocks();
    this.buildItems();
    this.level.enemies.forEach((place) => this.enemies.push(new Enemy(this, place, this.start.chapter)));

    const at = this.startPosition();
    this.safeSpot = at;
    this.resumePoint = this.start.resume ?? this.snapshot(-1);
    this.physics.world.setBounds(0, -2000, this.level.width, this.level.height + 4000);
    this.player = new Player(this, at.x, at.y, this.audio, this.feel);
    this.sidekick = new Sidekick(this, this.player);
    this.setUpPowers();
    if (this.design?.twist === "slippery") {
      this.player.grip = 0.5;
      this.player.body.setDragX(this.feel.drag * 0.18);
    }
    if (this.design?.twist === "dark") this.gloom = this.makeGloom();
    this.player.onJump = (kind) => {
      this.fx.dust(this.player.x, this.player.feet);
      if (kind === "boost") {
        this.sidekick.boost();
        this.fx.burst(this.player.x, this.player.feet, [0xffffff, 0xffe066], 8, 110);
      }
    };
    this.player.onLand = (speed) => {
      if (speed > 300) this.fx.dust(this.player.x, this.player.feet, 6);
      if (this.feel.thump && speed > 560) this.thump();
      // Each bounce is under half the last, so it settles within a hop or two. Not in boss fights, where it ruins dodging.
      if (this.design?.twist === "bouncy" && speed > 450 && this.phase === "play") {
        this.player.launch(-speed * 0.45);
        this.audio?.play("sfx-jump", 1.5);
      }
    };

    this.addColliders();
    this.setUpCamera();
    this.scene.launch("Backdrop", { chapter: this.start.chapter });
    this.audio?.startMusic({ chapter: this.start.chapter, boss: false });

    this.events.on("postupdate", this.syncViews, this);
    this.physics.world.on("worldstep", this.followSlope, this);
    this.scale.on("resize", this.fitCamera, this);
    // Phaser doesn't call a method named `shutdown` by itself. It has to be registered.
    this.events.once("shutdown", this.cleanUp, this);
    this.sendHud();
  }

  private setUpPowers(): void {
    const { dev } = this.session;
    this.gamePowers = dev?.all ? POWER_IDS.map(plainPower) : dev?.power ? [plainPower(dev.power)] : powersFor(this.session);
    this.powers = new Powers(this.powerHost(), this.gamePowers, dev?.all ? 0 : this.start.chapter);
    this.level.crystals.forEach((c, index) => {
      if (!this.opened.has(index)) this.addCrystal(index, c.x, c.y);
    });
    this.announcePower();
    if (dev?.all) {
      const step = (by: number) => () => this.givePower(this.powers.slot + by + this.gamePowers.length);
      this.input.keyboard?.on("keydown-CLOSED_BRACKET", step(1));
      this.input.keyboard?.on("keydown-OPEN_BRACKET", step(-1));
    }
  }

  private givePower(slot: number): void {
    const next = slot % this.gamePowers.length;
    this.powers.give(this.gamePowers[next], next);
    this.announcePower();
    // The crystals show whichever power would open them.
    this.crystals.forEach((c) => this.dressCrystal(c));
  }

  private announcePower(): void {
    const { name, id } = this.powers.power;
    EventBus.emit("power-ready", { name, id });
  }

  private powerHost(): PowerHost {
    const standing = (b: Block) => b.solid.active;
    const arena = () => (this.inArena ? this.level.arena : null);
    return {
      scene: this,
      player: this.player,
      sidekick: this.sidekick,
      fx: this.fx,
      audio: this.audio,
      enemies: () => this.enemies,
      defeat: (enemy) => this.defeatEnemy(enemy),
      bossSpot: () => {
        const boss = this.phase === "boss" && this.boss && !this.boss.dead ? this.boss : null;
        return boss && { x: boss.x, y: boss.y, reach: boss.body.width / 2 };
      },
      hitBoss: (x, y) => {
        if (this.boss && this.phase === "boss") this.strikeBoss(this.boss, x, y);
      },
      shots: () => this.hostiles,
      coins: () => this.coins,
      collect: (spot) => {
        const coin = this.coins.find((c) => c === spot);
        if (!coin) return;
        this.coins = this.coins.filter((c) => c !== coin);
        this.collectCoin(coin);
      },
      bricks: () => this.blocks.filter((b) => !b.used).map((b) => b.solid),
      smash: (spot) => {
        const block = this.blocks.find((b) => b.solid === spot);
        if (block) this.bump(block, true);
      },
      perches: () => {
        const x = this.player.x + this.player.facing * 70;
        const nearest = (left: number, right: number) => Phaser.Math.Clamp(x, left + 20, Math.max(left + 20, right - 20));
        return [
          ...this.level.platforms
            .filter((p) => p.kind === "ledge")
            .map((p) => ({ x: nearest(p.x, p.x + p.width), y: p.y })),
          ...[...this.movers, ...this.crumbles.filter((c) => c.state === "solid")].map(({ tile: { body } }) => ({
            x: nearest(body.left, body.right),
            y: body.top,
          })),
          ...this.blocks.filter(standing).map((b) => ({ x: b.solid.x, y: b.data.y })),
        ];
      },
      solidAt: (x, y) => {
        const { width, height } = this.player.body;
        this.rect.setTo(x - width / 2 + 2, y - height / 2 + 2, width - 4, height - 8);
        const { left, right, top, bottom } = this.rect;
        const hits = (l: number, t: number, w: number, h: number) =>
          right > l && left < l + w && bottom > t && top < t + h;
        return (
          this.blocks.some((b) => standing(b) && hits(b.data.x, b.data.y, 64, 64)) ||
          this.level.platforms.some((p) => p.kind === "ground" && hits(p.x, p.y, p.width, p.height + 400)) ||
          // Not hillsides exactly, but enough to stay out from under one.
          ((this.floorAt(x) ?? Infinity) < bottom - 30)
        );
      },
      clampX: (x) => {
        const a = arena();
        return a ? Phaser.Math.Clamp(x, a.left + 30, a.right - 30) : Phaser.Math.Clamp(x, 20, this.level.width - 20);
      },
      addStep: (x, y, { key, scale }) => {
        const solid = this.add.zone(x, y + 10, 116, 20);
        this.ledges.add(solid);
        this.oneWay(solid.body as Phaser.Physics.Arcade.StaticBody);
        const view = this.add.image(x, y - 4, key).setDepth(8);
        const natural = view.width * scale;
        view.setScale((scale * 124) / natural, Math.min((scale * 124) / natural, (scale * 56) / (view.height * scale)));
        view.setOrigin(0.5, 0);
        return {
          destroy: () => {
            this.fx.dust(x, y + 10, 4);
            solid.destroy();
            view.destroy();
          },
        };
      },
      addSnack: (x, y) => {
        const snack = { ...this.item("grow-item", x, y, 9), kind: "snack" as const };
        this.pickups.push(snack);
      },
      safeSpot: () => this.safeSpot,
      setHearts: (hearts) => (this.player.hearts = Math.min(MAX_HEARTS, hearts)),
    };
  }

  // ─── Power crystals ────────────────────────────────────────────────────

  private addCrystal(index: number, x: number, y: number): void {
    const shell = this.add.image(x, y, "crystal").setDepth(9);
    const crystal: Crystal = { index, x, y, views: [shell] };
    this.crystals.push(crystal);
    this.dressCrystal(crystal);
  }

  private dressCrystal(crystal: Crystal): void {
    crystal.views[1]?.destroy();
    crystal.views[1] = this.powers.prop(crystal.x, crystal.y, 34, 9.5);
  }

  /** Opens any crystal beside the hero while they're using their power. */
  private updateCrystals(): void {
    const { player, powers } = this;
    const bob = Math.sin(this.time.now / 420) * 5;
    this.crystals = this.crystals.filter((c) => {
      c.views.forEach((view) => (view.y = c.y + bob));
      const reach = powers.always ? 90 : CRYSTAL_REACH;
      const { usedAt } = powers;
      const near =
        Math.hypot(player.x - c.x, player.y - c.y) < reach ||
        (powers.using && Math.hypot(usedAt.x - c.x, usedAt.y - c.y) < CRYSTAL_REACH);
      if (!near || !(powers.using || powers.always)) return true;
      c.views.forEach((view) => view.destroy());
      this.opened.add(c.index);
      this.score += 1000;
      this.fx.burst(c.x, c.y, [0xffe066, 0x8fe3ff, 0xff9ecd, 0xffffff], 26, 340);
      this.fx.popup(c.x, c.y - 50, `${powers.power.name} opened it!`, "#ffe066");
      this.addHeart(c.x, c.y);
      return false;
    });
  }

  /** A heavy hero's landing, which knocks out anything standing close by. */
  private thump(): void {
    const { x, feet } = this.player;
    this.fx.shake(0.005, 140);
    this.fx.dust(x, feet, 10);
    for (const e of [...this.enemies]) {
      if (Math.abs(e.x - x) < 105 && Math.abs(e.feet - feet) < 30) this.defeatEnemy(e);
    }
  }

  private weaponColor(): number | undefined {
    const color = this.session.story?.design?.weaponColor;
    return color ? Phaser.Display.Color.HexStringToColor(color).color : undefined;
  }

  private weaponFromWords(): WeaponType {
    const style = this.session.story?.design?.weaponStyle;
    return style ? WEAPON_FOR_STYLE[style] : weaponTypeFromText(this.session.entries.heroWeapon ?? "");
  }

  private startPosition(): { x: number; y: number } {
    const index = this.start.resume?.checkpoint ?? -1;
    return this.level.checkpoints[index] ?? this.level.playerStart;
  }

  private cleanUp(): void {
    this.events.off("postupdate", this.syncViews, this);
    // The physics world is already gone if the whole game is closing.
    this.physics.world?.off("worldstep", this.followSlope, this);
    this.scale.off("resize", this.fitCamera, this);
    this.audio?.stopMusic();
    this.scene.stop("Backdrop");
  }

  // ─── Building the level ────────────────────────────────────────────────

  private tile(x: number, y: number, width: number, height: number, key: string): Phaser.GameObjects.TileSprite {
    return this.add.tileSprite(x + width / 2, y + height / 2, width, height, key);
  }

  /** The same, in pieces. Some phones can't draw a picture wider than 4,096 pixels. */
  private tiles(x: number, y: number, width: number, height: number, key: string): Phaser.GameObjects.TileSprite[] {
    const piece = 2048;
    return Array.from({ length: Math.ceil(width / piece) }, (_, i) =>
      this.tile(x + i * piece, y, Math.min(piece, width - i * piece), height, key),
    );
  }

  private buildPlatforms(): void {
    this.statics = this.physics.add.staticGroup();
    this.ledges = this.physics.add.staticGroup();
    const ts = this.level.tileSize;
    const outline = Phaser.Display.Color.HexStringToColor(
      paletteFor(this.session.themeId, this.start.chapter).outline,
    ).color;

    for (const p of this.level.platforms) {
      if (p.kind === "ground") {
        this.tiles(p.x, p.y + ts, p.width, p.height - ts, "tile-fill").forEach((t) => t.setDepth(2));
        this.tiles(p.x, p.y, p.width, ts, "tile-top").forEach((t) => t.setDepth(3));
        const top = this.add.zone(p.x + p.width / 2, p.y + ts / 2, p.width, ts);
        const joinsHill = (x: number) => this.level.slopes.some((s) => s.x === x || s.x + s.width === x);
        for (const x of [p.x, p.x + p.width - 4]) {
          if (joinsHill(x === p.x ? x : p.x + p.width)) continue;
          this.add.rectangle(x, p.y, 4, p.height, outline).setOrigin(0, 0).setDepth(4);
        }
        this.statics.add(top);
        const body = top.body as Phaser.Physics.Arcade.StaticBody;
        // The body reaches the bottom of the world so nothing slips in from the side.
        body.setSize(p.width, p.height + 400, false);
        body.position.set(p.x, p.y);
        body.updateCenter();
        // The hero is centered on a hillside, so their front edge reaches the next ground before their feet do.
        if (joinsHill(p.x)) body.checkCollision.left = false;
        if (joinsHill(p.x + p.width)) body.checkCollision.right = false;
        continue;
      }

      const key = p.kind === "moving" ? "tile-moving" : p.kind === "crumble" ? "tile-crumble" : "tile-ledge";
      const tile = this.tile(p.x, p.y, p.width, p.height, key).setDepth(5);
      if (p.kind === "ledge") {
        this.ledges.add(tile);
        this.oneWay(tile.body as Phaser.Physics.Arcade.StaticBody);
        continue;
      }
      this.physics.add.existing(tile);
      const body = tile.body as Phaser.Physics.Arcade.Body;
      body.setAllowGravity(false).setImmovable(true);
      this.oneWay(body);
      if (p.kind === "moving") this.movers.push({ tile: tile as TileBody, data: p, clock: 0 });
      else this.crumbles.push({ tile: tile as TileBody, state: "solid", ms: 0 });
    }
  }

  /** Hillsides, hills behind the action, plants, signs, and whatever fills the pits. */
  private buildScenery(): void {
    const { slopes, platforms, width, height, liquidY, signs } = this.level;
    slopes.forEach((s, i) => {
      const key = `slope-${i}`;
      createSlopeTexture(this, key, s.width, s.leftY, s.rightY, height);
      this.add.image(s.x, Math.min(s.leftY, s.rightY), key).setOrigin(0, 0).setDepth(2);
    });
    for (const p of platforms) {
      if (p.hillTo === undefined) continue;
      this.tile(p.x + 6, p.y + 12, p.width - 12, p.hillTo - p.y - 12, "tile-fill").setDepth(1).setTint(0xa9a9c4);
    }

    const liquid = Phaser.Display.Color.HexStringToColor(this.design?.liquidColor ?? "#3aa0ff").color;
    this.add.rectangle(0, liquidY + 14, width, height - liquidY, liquid).setOrigin(0, 0).setDepth(0.4);
    this.waves = this.tiles(0, liquidY - 4, width, 20, "wave");
    this.waves.forEach((w) => w.setDepth(0.5).setTint(liquid));

    // The same seed plants the same bushes, so a level always looks like itself.
    const random = seededRandom(this.session.seed + this.start.chapter);
    for (const p of platforms) {
      if (p.kind !== "ground") continue;
      for (let x = p.x + 60; x < p.x + p.width - 60; x += 150 + random() * 330) {
        this.add.image(x, p.y + 3, "bush").setOrigin(0.5, 1).setDepth(1.5).setScale(0.8 + random() * 0.7);
      }
    }
    for (const s of signs) this.add.image(s.x, s.y + 2, "sign").setOrigin(0.5, 1).setScale(1.15).setDepth(6);
  }

  private buildBlocks(): void {
    this.blockBodies = this.physics.add.staticGroup();
    const usedBefore = new Set(this.start.resume?.usedBlocks);
    this.level.blocks.forEach((data, index) => {
      const used = usedBefore.has(index);
      const x = data.x + 32;
      const y = data.y + 32;
      const solid = this.add.zone(x, y, 64, 64);
      this.blockBodies.add(solid);
      const look = data.kind === "brick" ? "block-brick" : used ? "block-used" : "block-prize";
      const view = this.add.image(x, y, look).setDepth(7);
      this.blocks.push({ solid, view, data, used });
      // A used brick is a broken one. It stays in the list so the others keep their places.
      if (used && data.kind === "brick") {
        solid.destroy();
        view.destroy();
      }
    });
  }

  /** Hits a block from below, or from anywhere if a power is `forced` on it. */
  private bump(block: Block, forced = false): void {
    if (block.used) return;
    const { view, solid, data } = block;
    const { x, y } = solid;
    // Anything standing on top gets knocked out.
    for (const enemy of [...this.enemies]) {
      if (Math.abs(enemy.x - x) < 50 && Math.abs(enemy.feet - data.y) < 8) this.defeatEnemy(enemy);
    }
    if (data.kind === "brick" && (this.player.big || forced)) {
      block.used = true;
      solid.destroy();
      view.destroy();
      this.score += 50;
      this.audio?.play("sfx-enemy-hit", 0.7);
      this.fx.burst(x, y, [0xffffff, 0xc48c55, 0x784a24], 16, 260);
      this.fx.shake(0.004, 90);
      return;
    }
    this.tweens.add({ targets: view, y: { from: y - 16, to: y }, duration: 190, ease: "Back.easeOut" });
    if (data.kind === "brick") {
      this.audio?.play("sfx-enemy-hit", 1.7);
      return;
    }
    block.used = true;
    view.setTexture("block-used");
    this.releasePrize(data.prize ?? "coin", x, y);
  }

  private releasePrize(prize: BlockPrize, x: number, y: number): void {
    if (prize === "coin") {
      this.score += 100;
      this.audio?.play("sfx-coin");
      const coin = this.item("collectible", x, y - 40, 20).view;
      this.tweens.add({ targets: coin, y: y - 130, duration: 380, ease: "Quad.easeOut", onComplete: () => coin.destroy() });
      return;
    }
    this.audio?.play("sfx-power-up", 0.8);
    const key = prize === "grow" ? "grow-item" : "weapon-icon";
    const item = this.item(key, x, y - 58, 9);
    if (prize === "power") {
      item.view.destroy();
      item.view = this.powers.preview(this.gamePowers[this.nextSlot], this.nextSlot, x, y - 58);
    }
    // Hops off the block to the ground beside the hero, so it never lands out of reach.
    const side = this.player.x < x ? -1 : 1;
    const land = { x: x + side * 26, y: y + 192 + 32 - 26 };
    this.pickups.push({ ...item, ...land, kind: prize, hop: { x: item.x, y: item.y, ms: 0 } });
  }

  /** The power that the next pickup gives. */
  private get nextSlot(): number {
    return (this.powers.slot + 1) % this.gamePowers.length;
  }

  /** Darkness with a pool of light around the hero. */
  private makeGloom(): Phaser.GameObjects.Image {
    if (!this.textures.exists("gloom")) {
      const canvas = this.textures.createCanvas("gloom", 512, 512)!;
      const context = canvas.getContext();
      const light = context.createRadialGradient(256, 256, 34, 256, 256, 130);
      light.addColorStop(0, "rgba(12,8,30,0)");
      light.addColorStop(1, "rgba(12,8,30,0.72)");
      context.fillStyle = light;
      context.fillRect(0, 0, 512, 512);
      canvas.refresh();
    }
    return this.add.image(0, 0, "gloom").setScale(9).setDepth(18);
  }

  /** Keeps the hero's feet on hillsides. Arcade Physics only knows about boxes. */
  private followSlope(): void {
    const body = this.player.body;
    const x = body.center.x;
    const slope = this.level.slopes.find((s) => x >= s.x && x <= s.x + s.width);
    this.player.lean = 0;
    if (slope) {
      const steep = (slope.rightY - slope.leftY) / slope.width;
      const surface = slope.leftY + steep * (x - slope.x);
      const below = body.bottom - surface;
      // Walking downhill follows the hill. Jumping or falling only stops on touching it.
      // A steep hill can also rise faster than a slow jump does.
      if ((body.velocity.y >= 0 || below > 6) && below < 90 && (below >= 0 || (this.footing && below > -22))) {
        body.y = surface - body.height;
        body.velocity.y = 0;
        body.blocked.down = true;
        body.updateCenter();
        this.player.lean = Phaser.Math.RadToDeg(Math.atan(steep)) * 0.55;
      }
    }
    // A fast hero can leave a hill a few pixels below the ground it joins, too deep for the engine to push them out.
    const joined = slope
      ? undefined
      : this.level.platforms.find(
          (p) =>
            p.kind === "ground" &&
            x >= p.x &&
            x <= p.x + p.width &&
            this.level.slopes.some((s) => s.x + s.width === p.x || s.x === p.x + p.width),
        );
    if (joined && body.velocity.y >= 0 && body.bottom > joined.y && body.bottom < joined.y + 50) {
      body.y = joined.y - body.height;
      body.velocity.y = 0;
      body.blocked.down = true;
      body.updateCenter();
    }
    this.footing = body.blocked.down || body.touching.down;
  }

  /** The ground or hillside height at a point, or null over a pit. */
  private floorAt(x: number): number | null {
    const slope = this.level.slopes.find((s) => x >= s.x && x <= s.x + s.width);
    if (slope) return slope.leftY + ((slope.rightY - slope.leftY) * (x - slope.x)) / slope.width;
    return this.level.platforms.find((p) => p.kind === "ground" && x >= p.x && x <= p.x + p.width)?.y ?? null;
  }

  private oneWay(body: Phaser.Physics.Arcade.Body | Phaser.Physics.Arcade.StaticBody): void {
    body.checkCollision.down = body.checkCollision.left = body.checkCollision.right = false;
  }

  private item(key: string, x: number, y: number, depth = 8): Item {
    const look = art(this, key);
    return { view: this.add.image(x, y, look.key).setScale(look.scale).setDepth(depth), x, y };
  }

  private buildItems(): void {
    this.level.collectibles.forEach((c, index) => {
      if (!this.collected.has(index)) this.coins.push({ ...this.item("collectible", c.x, c.y), index });
    });

    const resumeX = this.start.resume ? this.startPosition().x : -1;
    for (const p of this.level.pickups) {
      // Skip power-ups behind the restart point so they can't be farmed.
      if (p.x < resumeX) continue;
      const key = p.kind === "star" ? "power-up" : p.kind === "heart" ? "heart" : "weapon-icon";
      this.pickups.push({ ...this.item(key, p.x, p.y), kind: p.kind });
    }

    for (const h of this.level.hazards) {
      this.tile(h.x, h.y - 30, h.width, 32, "spikes").setDepth(4);
    }
    for (const s of this.level.springs) {
      const view = this.add.image(s.x, s.y, "spring").setOrigin(0.5, 1).setDepth(6);
      this.springs.push({ view, x: s.x, y: s.y });
    }

    const reached = this.start.resume?.checkpoint ?? -1;
    this.level.checkpoints.forEach((c, i) => {
      const flag = this.item("checkpoint", c.x, c.y, 4).view.setOrigin(0.5, 1);
      if (i > reached) flag.setTint(0x55506b).setAlpha(0.75);
      this.flags.push(flag);
    });

    const { exit } = this.level;
    this.door = this.add.image(exit.x, exit.y, "door").setOrigin(0.5, 1).setScale(1.25).setDepth(3).setTint(0x55506b);
  }

  private addColliders(): void {
    this.physics.add.collider(this.player.box, this.blockBodies, (_hero, other) => {
      if (!this.player.body.touching.up) return;
      const block = this.blocks.find((b) => b.solid === other);
      if (block) this.bump(block);
    }, () => !this.player.phasing);
    this.physics.add.collider(
      this.player.box,
      this.enemies.map((e) => e.box),
      undefined,
      (_hero, other) => this.enemies.some((e) => e.box === other && e.frozen),
    );
    const walkers = [this.player, ...this.enemies.filter((e) => e.kind !== "flyer")].map((a) => a.box);
    this.physics.add.collider(walkers, this.statics);
    this.physics.add.collider(walkers, this.ledges);
    for (const { tile } of this.movers) this.physics.add.collider(this.player.box, tile);
    for (const crumble of this.crumbles) {
      this.physics.add.collider(this.player.box, crumble.tile, () => {
        if (crumble.state === "solid" && this.player.body.touching.down) {
          crumble.state = "shaking";
          crumble.ms = 0;
        }
      });
    }
  }

  // ─── Camera ────────────────────────────────────────────────────────────

  private setUpCamera(): void {
    const camera = this.cameras.main;
    camera.setBackgroundColor("rgba(0,0,0,0)");
    camera.startFollow(this.player.box, true, this.feel.follow, Math.max(0.08, this.feel.follow * 0.8));
    this.fitCamera();
    camera.centerOn(this.player.x, this.player.y);
  }

  private fitCamera = (): void => {
    const { width, height } = this.scale;
    if (width === 0 || height === 0) return;
    this.cameras.main.setSize(width, height).setZoom(this.idealZoom());
    this.setCameraBounds();
  };

  private get inArena(): boolean {
    return this.phase === "boss" || this.phase === "boss-intro";
  }

  /** Zooms out for a boss, so the whole arena fits when the screen is wide enough. */
  private idealZoom(): number {
    const { width, height } = this.scale;
    const { arena } = this.level;
    const usual = Math.min(height / this.feel.view, width / VIEW_WIDTH);
    const wanted = this.inArena ? Math.min(usual, width / (arena.right - arena.left)) : usual;
    // Zooming out further would show past the top and bottom of the level.
    return Math.max(wanted, height / this.level.height);
  }

  private easeZoom(): void {
    this.setCameraBounds();
    this.cameras.main.zoomTo(this.idealZoom(), 500, "Sine.easeInOut", true, (_camera: unknown, progress: number) => {
      if (progress === 1) this.setCameraBounds();
    });
  }

  /** How far to the side of the hero to look: the way they face, or toward the boss in a fight. */
  private lookAhead(): number {
    if (this.phase !== "boss" || !this.boss) {
      const pace = Math.min(1, Math.abs(this.player.body.velocity.x) / this.feel.runSpeed);
      const half = this.cameras.main.worldView.width / 2;
      return this.player.facing * Math.min(half * 0.55, this.feel.lookAhead * (0.4 + pace * 0.6));
    }
    const most = Math.max(0, this.cameras.main.worldView.width / 2 - 90);
    return Phaser.Math.Clamp((this.boss.x - this.player.x) / 2, -most, most);
  }

  private setCameraBounds(): void {
    const camera = this.cameras.main;
    const { arena, width, height } = this.level;
    if (this.inArena) {
      const seen = Math.max(arena.right - arena.left, this.scale.width / this.idealZoom());
      camera.setBounds((arena.left + arena.right - seen) / 2, 0, seen, height);
    } else {
      camera.setBounds(0, 0, width, height);
    }
  }

  // ─── Each frame ────────────────────────────────────────────────────────

  update(_time: number, rawDelta: number): void {
    // A long stall, such as a hidden tab, shouldn't turn into one giant step.
    const delta = Math.min(rawDelta, 50);
    this.frameMs = delta;
    if (this.phase === "over") return;

    this.controls.update();
    if (this.phase === "boss-intro") {
      this.updateIntro(delta);
      this.controls.clear();
    }
    if (this.phase === "won" && this.player.celebrating) this.controls.clear();
    if (this.phase === "play" || this.phase === "boss") this.elapsedMs += delta;

    this.powers.update(this.controls, delta);
    this.player.update(this.controls, delta);
    // Flying powers stop at the top of the sky.
    if (this.player.body.y < -40 && this.player.body.velocity.y < 0) this.player.body.setVelocityY(0);
    this.updateCrystals();
    this.updateStreaks();
    this.updateTwist(delta);
    this.updateMovers(delta);
    this.updateCrumbles(delta);
    this.updateItems(delta);
    this.updateShooting(delta);
    this.updateEnemies(delta);
    if (this.boss) this.boss.body.moves = !this.powers.timeStopped;
    if (this.phase === "boss") this.boss?.recover(delta);
    if (this.phase === "boss" && !this.powers.timeStopped) this.boss?.update(delta);
    this.updateHostiles(delta);
    if (this.boss && this.phase === "boss") this.checkBossContact(this.boss);

    this.blockedMs -= delta;
    this.comboMs -= delta;
    if (this.comboMs <= 0) this.combo = 0;

    this.checkHazards();
    this.checkProgress();
    this.checkFall();
    const camera = this.cameras.main;
    camera.followOffset.x += (-this.lookAhead() - camera.followOffset.x) * (this.feel.streaks ? 0.07 : 0.04);
    camera.followOffset.y = 40;
    this.sendHud();
  }

  private syncViews(): void {
    if (!this.player.active) return;
    this.player.syncView();
    this.sidekick.update(this.frameMs);
    for (const enemy of this.enemies) enemy.syncView();
    this.boss?.syncView();
  }

  /** Lines rushing past at full speed. */
  private updateStreaks(): void {
    const { velocity } = this.player.body;
    if (!this.feel.streaks || Math.abs(velocity.x) < this.feel.runSpeed * 0.9 || Math.random() > 0.35) return;
    const view = this.cameras.main.worldView;
    const ahead = velocity.x > 0;
    const y = view.y + Math.random() * view.height;
    const streak = this.add
      .rectangle(ahead ? view.right + 60 : view.x - 60, y, 60 + Math.random() * 90, 3, 0xffffff, 0.4)
      .setDepth(1.2);
    this.tweens.add({
      targets: streak,
      x: ahead ? view.x - 100 : view.right + 100,
      duration: 260,
      onComplete: () => streak.destroy(),
    });
  }

  private updateTwist(delta: number): void {
    for (const w of this.waves) w.tilePositionX = this.time.now / 34;
    if (this.gloom) {
      this.gloom.setPosition(this.player.x, this.player.y);
      // Bosses bring their own lights. A fight you can't see isn't fair.
      const goal = this.phase === "play" ? 1 : 0.35;
      this.gloom.alpha += (goal - this.gloom.alpha) * 0.05;
    }
    if (this.design?.twist === "windy" && this.phase !== "won") {
      // A gust every few seconds that pushes, but never harder than the hero can run.
      this.gustMs += delta;
      if (this.gustMs % 5200 > 3600) {
        const { body } = this.player;
        body.setAccelerationX(body.acceleration.x - 750);
        if (Math.random() < 0.5) {
          const view = this.cameras.main.worldView;
          const streak = this.add
            .rectangle(view.right, view.y + Math.random() * view.height, 90, 3, 0xffffff, 0.5)
            .setDepth(25);
          this.tweens.add({ targets: streak, x: view.x - 100, duration: 520, onComplete: () => streak.destroy() });
        }
      }
    }
  }

  private updateMovers(delta: number): void {
    const world = this.physics.world;
    if (world.isPaused) return;
    for (const mover of this.movers) {
      const { move, x, y, width, height } = mover.data;
      if (!move) continue;
      if (this.powers.timeStopped) {
        mover.tile.body.setVelocity(0, 0);
        continue;
      }
      mover.clock += delta;
      const t = (1 - Math.cos((mover.clock / move.ms) * Math.PI)) / 2;
      const goalX = x + width / 2 + move.dx * t;
      const goalY = y + height / 2 + move.dy * t;
      const body = mover.tile.body;
      const seconds = delta / 1000;
      body.setVelocity((goalX - body.center.x) / seconds / 2, (goalY - body.center.y) / seconds / 2);
      // Keep the hero planted on a platform that's going down.
      const p = this.player.body;
      const riding = p.touching.down && Math.abs(p.bottom - body.top) < 6 && p.right > body.left && p.left < body.right;
      if (riding && body.velocity.y > 0 && p.velocity.y >= 0) p.setVelocityY(body.velocity.y + 30);
    }
  }

  private updateCrumbles(delta: number): void {
    for (const c of this.crumbles) {
      if (c.state === "solid") continue;
      c.ms += delta;
      if (c.state === "shaking") {
        c.tile.setAngle(Math.sin(c.ms / 18) * 1.6);
        if (c.ms > 420) {
          c.state = "gone";
          c.ms = 0;
          c.tile.body.enable = false;
          c.tile.setAngle(0);
          this.fx.burst(c.tile.x, c.tile.y, [0xffffff, 0xb0a8c8], 10, 130);
          this.tweens.add({ targets: c.tile, alpha: 0, duration: 160 });
        }
      } else if (c.ms > 2600) {
        c.state = "solid";
        c.tile.body.enable = true;
        this.tweens.add({ targets: c.tile, alpha: 1, duration: 200 });
      }
    }
  }

  private near(item: { x: number; y: number }, reach: number): boolean {
    const b = this.player.body;
    return item.x > b.left - reach && item.x < b.right + reach && item.y > b.top - reach && item.y < b.bottom + reach;
  }

  private updateItems(delta: number): void {
    const bob = Math.sin(this.time.now / 300);
    this.coins = this.coins.filter((coin) => {
      coin.view.x = coin.x;
      coin.view.y = coin.y + Math.sin(this.time.now / 300 + coin.x / 90) * 4;
      if (!this.near(coin, 20)) return true;
      this.collectCoin(coin);
      return false;
    });
    this.pickups = this.pickups.filter((pickup) => {
      if (pickup.hop) {
        // On the game's own clock, so pausing or a hit freeze can't lose the item.
        pickup.hop.ms += delta;
        const t = Math.min(1, pickup.hop.ms / HOP_MS);
        pickup.view.x = Phaser.Math.Linear(pickup.hop.x, pickup.x, t);
        pickup.view.y = Phaser.Math.Linear(pickup.hop.y, pickup.y, Phaser.Math.Easing.Bounce.Out(t));
        if (t === 1) pickup.hop = undefined;
        return true;
      }
      pickup.view.y = pickup.y + bob * 7;
      if (!this.near(pickup, 22)) return true;
      this.takePickup(pickup);
      return false;
    });
    for (const spring of this.springs) {
      const body = this.player.body;
      if (body.velocity.y >= 0 && Math.abs(this.player.x - spring.x) < 36 && Math.abs(body.bottom - spring.y) < 26) {
        this.player.launch(SPRING_VELOCITY * Math.max(1, Math.sqrt(this.feel.gravity)));
        this.audio?.play("sfx-jump", 0.7);
        this.fx.dust(spring.x, spring.y, 6);
        spring.view.setScale(1, 1.7);
        this.tweens.add({ targets: spring.view, scaleY: 1, duration: 320, ease: "Back.easeOut" });
      }
    }
  }

  private collectCoin(coin: Coin): void {
    this.collected.add(coin.index);
    this.score += 100;
    this.audio?.play("sfx-coin");
    this.fx.burst(coin.x, coin.y, [0xffe066, 0xffffff], 6, 110);
    coin.view.destroy();
    this.powers.countCoin();
    if (this.collected.size % COINS_PER_HEART === 0) this.addHeart(coin.x, coin.y);
  }

  private addHeart(x: number, y: number): void {
    this.audio?.play("sfx-power-up");
    if (this.player.hearts < MAX_HEARTS) {
      this.player.hearts++;
      this.fx.popup(x, y - 16, "+1 heart", "#ff8a7a");
    } else {
      this.score += 500;
      this.fx.popup(x, y - 16, "+500");
    }
  }

  private takePickup(pickup: Pickup): void {
    this.fx.burst(pickup.x, pickup.y, [0xffe066, 0xffffff, 0x8fe3ff], 12);
    pickup.view.destroy();
    if (pickup.kind === "heart") {
      this.addHeart(pickup.x, pickup.y);
      return;
    }
    this.audio?.play("sfx-power-up");
    if (pickup.kind === "star") {
      this.player.startStar();
      this.score += 500;
      this.fx.popup(pickup.x, pickup.y - 16, "Star power!", "#ffe066");
    } else if (pickup.kind === "grow") {
      this.player.setBig(true);
      this.score += 500;
      this.fx.freeze(160);
      this.fx.popup(pickup.x, pickup.y - 50, `${this.session.story?.design?.growName ?? "Power Snack"}!`, "#b8ff9b");
    } else if (pickup.kind === "snack") {
      this.score += 300;
      this.snacks++;
      if (this.snacks % SNACKS_PER_HEART === 0) this.addHeart(pickup.x, pickup.y);
      else this.fx.popup(pickup.x, pickup.y - 30, "Yum!", "#b8ff9b");
    } else if (pickup.kind === "power") {
      this.givePower(this.nextSlot);
      this.score += 500;
    } else {
      this.weapon = WEAPONS[(WEAPONS.indexOf(this.weapon) + 1) % WEAPONS.length];
      this.score += 150;
      const names: Record<WeaponType, string> = {
        fireball: "Blast!",
        boomerang: "Boomerang!",
        wave: "Big swing!",
        lob: "Lob!",
        bounce: "Bouncer!",
        spread: "Triple shot!",
      };
      this.fx.popup(pickup.x, pickup.y - 16, names[this.weapon], "#8fe3ff");
    }
  }

  // ─── Fighting ──────────────────────────────────────────────────────────

  private updateShooting(delta: number): void {
    this.fireMs -= delta;
    const canFire = this.fireMs <= 0 && this.shots.length < WEAPON_LIMIT[this.weapon];
    if (this.controls.firePressed && canFire && this.phase !== "won") {
      const target = this.nearestTarget();
      for (const fan of this.weapon === "spread" ? [-1, 0, 1] : [0]) {
        this.shots.push(new Projectile(this, this.player, this.weapon, target, fan, this.weaponColor()));
      }
      this.fireMs = WEAPON_COOLDOWN[this.weapon];
      this.player.attackMs = 220;
      this.audio?.play("sfx-weapon-fire", this.weapon === "wave" ? 1.4 : 1);
    }

    const glow = this.weaponColor();
    for (const shot of this.shots) {
      // A trail in the weapon's own color.
      if (glow !== undefined && shot.type !== "wave" && Math.random() < 0.4) {
        this.fx.burst(shot.view.x, shot.view.y, [glow], 1, 40);
      }
      shot.update(delta);
      if (shot.alive) this.checkShot(shot);
    }
    this.shots = this.shots.filter((shot) => shot.alive);
  }

  private nearestTarget(): { x: number; y: number } | null {
    const { x, y, facing } = this.player;
    const targets: { x: number; y: number }[] = [...this.enemies];
    if (this.boss && this.phase === "boss") targets.push(this.boss);
    let best: { x: number; y: number } | null = null;
    let bestDistance = 460;
    for (const t of targets) {
      const ahead = (t.x - x) * facing;
      if (ahead <= 0 || Math.abs(t.y - y) > 220) continue;
      if (ahead < bestDistance) {
        best = t;
        bestDistance = ahead;
      }
    }
    return best;
  }

  private checkShot(shot: Projectile): void {
    const box = shot.bounds(this.rect);

    for (const enemy of this.enemies) {
      if (enemy.overlaps(box) && shot.strike(enemy)) {
        this.defeatEnemy(enemy);
        if (shot.stopsOnHit) return shot.destroy();
      }
    }

    if (this.boss && this.phase === "boss") {
      for (const orb of this.boss.orbs) {
        if (!orb || !Phaser.Geom.Intersects.RectangleToRectangle(box, orb.getBounds())) continue;
        this.fx.burst(orb.x, orb.y, [0xc77dff, 0xffffff], 8);
        this.audio?.play("sfx-enemy-hit", 1.5);
        this.boss.popOrb(orb);
        if (shot.stopsOnHit) return shot.destroy();
      }
      if (this.boss.overlaps(box) && shot.strike(this.boss)) {
        this.strikeBoss(this.boss, shot.view.x, shot.view.y);
        if (shot.stopsOnHit) return shot.destroy();
      }
    }

    if (shot.type === "boomerang" || shot.type === "wave") return;
    const floor = this.floorAt(shot.view.x);
    if (floor === null || box.bottom - 6 <= floor) return;
    if (shot.type === "bounce" && box.bottom - floor < 40) {
      shot.bounceAt(floor);
      return;
    }
    this.fx.burst(shot.view.x, shot.view.y, [0xffc629, 0xff7a2f], shot.type === "lob" ? 14 : 5, 90);
    if (shot.type === "lob") {
      for (const enemy of [...this.enemies]) {
        if (Math.hypot(enemy.x - shot.view.x, enemy.y - shot.view.y) < 90) this.defeatEnemy(enemy);
      }
    }
    shot.destroy();
  }

  private updateEnemies(delta: number): void {
    const view = this.cameras.main.worldView;
    const player = this.player;
    const { timeStopped, lure } = this.powers;
    for (const enemy of this.enemies) {
      // Enemies far off screen wait, so they're where the level put them when you arrive.
      const awake = enemy.x > view.x - 300 && enemy.x < view.right + 300;
      // Two things that can't be pushed don't stop each other, so a frozen enemy that moved would sink into the ground.
      enemy.body.moves = awake && !timeStopped && !enemy.frozen;
      if (!awake) continue;
      // Nobody notices a tiny hero, and a decoy beats the real one.
      const seen = lure ?? (player.tiny ? { x: enemy.x - enemy.facing * 9999, y: enemy.y } : player);
      if (!timeStopped) enemy.update(delta, seen.x, seen.y);
      if (enemy.frozen) {
        if (enemy.stillMs <= 0) this.defeatEnemy(enemy);
        continue;
      }
      if (this.phase !== "play" || !enemy.overlaps(player.bounds(3))) continue;

      if (player.hasStar || player.rams) {
        this.defeatEnemy(enemy);
      } else if (player.guardMs <= 0 && this.isStomp(enemy)) {
        player.launch(this.controls.jump ? -660 : -470);
        this.defeatEnemy(enemy);
        this.fx.freeze(45);
      } else if (!timeStopped && !player.tiny && enemy.stillMs <= 0) {
        this.hurtPlayer(enemy.x);
      }
    }
  }

  /** Falling, with the feet above the target's middle. */
  private isStomp(target: Actor): boolean {
    const p = this.player.body;
    const relativeFall = p.velocity.y - target.body.velocity.y;
    return relativeFall > 0 && p.bottom < target.body.top + target.body.height * 0.55;
  }

  private defeatEnemy(enemy: Enemy): void {
    this.combo++;
    this.comboMs = COMBO_MS;
    const points = 200 * Math.min(this.combo, 8);
    this.score += points;
    this.audio?.play("sfx-enemy-hit", 1 + Math.min(this.combo - 1, 6) * 0.09);
    this.fx.burst(enemy.x, enemy.y, [0xff8a7a, 0xffe066, 0xffffff], 12);
    this.fx.popup(enemy.x, enemy.body.top, this.combo > 1 ? `${points}  x${this.combo}` : `${points}`);
    if (!this.metEnemies && this.design?.enemyName) {
      this.metEnemies = true;
      this.fx.popup(enemy.x, enemy.body.top - 34, `Bye, ${this.design.enemyName}!`, "#ffb3a7");
    }
    this.fx.shake(0.003, 90);
    enemy.destroy();
    // Removed right away, because nothing may touch a destroyed enemy again.
    this.enemies = this.enemies.filter((e) => e !== enemy);
  }

  private hurtPlayer(fromX: number): void {
    if (this.phase !== "play" && this.phase !== "boss") return;
    const before = this.player.hearts;
    if (!this.player.hurt(fromX)) return;
    this.heartsLost += before - this.player.hearts;
    this.afterDamage();
  }

  private afterDamage(): void {
    this.combo = 0;
    this.audio?.play("sfx-player-damage");
    this.fx.shake(0.008, 180);
    if (this.player.hearts <= 0) this.goDown();
  }

  private goDown(): void {
    this.phase = "over";
    this.sendHud();
    this.audio?.stopMusic();
    this.physics.world.pause();
    this.fx.burst(this.player.x, this.player.y, [0xe8442e, 0xffffff, 0xffc629], 18, 240);
    this.player.view.setVisible(false);
    const resume = { ...this.resumePoint, heartsLost: this.heartsLost, elapsedMs: this.elapsedMs };
    this.time.delayedCall(700, () => EventBus.emit("player-down", resume));
  }

  // ─── Boss ──────────────────────────────────────────────────────────────

  private startIntro(): void {
    const { arena } = this.level;
    this.phase = "boss-intro";
    this.introMs = 0;
    this.easeZoom();
    this.powers.stop();
    this.powers.history.length = 0;
    this.player.body.setVelocityX(0);
    for (const side of [arena.left - 44, arena.right]) {
      const wall = this.tile(side, arena.floorY - 1100, 44, 1100, "tile-fill").setDepth(7);
      this.statics.add(wall);
      this.walls.push(wall);
    }
    this.boss = new Boss(this, arena, {
      playerX: () => this.powers.lure?.x ?? this.player.x,
      playerY: () => this.powers.lure?.y ?? this.player.y,
      shoot: (x, y, vx, vy) => this.addHostile("boss-projectile", x, y, vx, vy, 1.5, 3600),
      shockwave: (x, dir) => this.addHostile("shockwave", x, arena.floorY - 16, dir * 330, 0, 1.3, 1500),
      shake: (strength) => {
        this.fx.shake(strength, 220);
        this.audio?.play("sfx-enemy-hit", 0.6);
      },
    });
    this.boss.placeOrbs();
    // On narrow screens the arena doesn't fit, so look at the boss while it talks.
    this.cameras.main.startFollow(this.boss.box, true, 0.12, 0.1);
    this.physics.add.collider(this.boss.box, this.statics);
    this.physics.add.collider(this.boss.box, this.ledges);
    this.audio?.startMusic({ chapter: this.start.chapter, boss: true });
    this.audio?.play("sfx-boss-defeat", 0.6);
    this.fx.shake(0.01, 500);
    EventBus.emit("boss-intro", this.start.chapter);
  }

  private updateIntro(delta: number): void {
    this.introMs += delta;
    if (this.boss) this.boss.squash(1 + Math.sin(this.introMs / 90) * 0.03, 1 - Math.sin(this.introMs / 90) * 0.03);
    // Impatient players can skip once they've had a moment to read.
    const skip = this.introMs > 700 && (this.controls.jumpPressed || this.controls.firePressed);
    if (this.introMs > BOSS_INTRO_MS || skip) {
      this.phase = "boss";
      this.cameras.main.startFollow(this.player.box, true, 0.12, 0.1);
      EventBus.emit("boss-fight");
    }
  }

  private checkBossContact(boss: Boss): void {
    if (boss.dead || !boss.overlaps(this.player.bounds(6))) return;
    if (this.player.guardMs > 0) return;
    if (this.player.hasStar) {
      this.strikeBoss(boss, this.player.x, this.player.y);
      return;
    }
    if (this.isStomp(boss)) {
      this.player.launch(-620);
      this.strikeBoss(boss, this.player.x, boss.body.top);
      return;
    }
    // A dizzy or flinching boss is harmless, so getting close to attack is safe.
    const harmless = this.powers.timeStopped || boss.immune || (boss.kind === "charger" && !boss.guarded);
    if (!harmless) this.hurtPlayer(boss.x);
  }

  private strikeBoss(boss: Boss, x: number, y: number): void {
    if (boss.immune) return;
    const result = boss.hit();
    if (result === "blocked") {
      // Star power touches the boss every frame, and once is enough to make the point.
      if (this.blockedMs > 0) return;
      this.blockedMs = 400;
      this.audio?.play("sfx-enemy-hit", 2);
      this.fx.burst(x, y, [0xc9cede, 0xffffff], 5, 90);
      this.fx.popup(x, y - 10, "Blocked", "#c9cede");
      return;
    }
    this.score += 300;
    EventBus.emit("boss-hit", { hp: boss.hp, maxHp: boss.maxHp });
    this.audio?.play("sfx-enemy-hit", 0.8);
    this.fx.burst(x, y, [0xff4d6d, 0xffe066, 0xffffff], 14);
    this.fx.freeze(70);
    this.fx.shake(0.007, 140);
    if (result === "dead") this.winFight(boss);
  }

  private winFight(boss: Boss): void {
    this.phase = "won";
    this.score += 2000;
    this.hostiles.forEach((h) => h.view.destroy());
    this.hostiles = [];
    this.audio?.play("sfx-boss-defeat");
    this.audio?.startMusic({ chapter: this.start.chapter, boss: false });
    for (let i = 0; i < 5; i++) {
      this.time.delayedCall(i * 170, () => {
        const x = boss.x + (Math.random() - 0.5) * 100;
        const y = boss.y + (Math.random() - 0.5) * 80;
        this.fx.burst(x, y, [0xff4d6d, 0xffe066, 0x8fe3ff, 0xffffff], 16, 240);
        this.fx.shake(0.006, 120);
      });
    }
    this.tweens.add({ targets: boss.view, alpha: 0, angle: 20, duration: 800, delay: 200 });
    this.time.delayedCall(1050, () => {
      boss.destroy();
      this.boss = null;
      this.walls.forEach((wall) => wall.destroy());
      this.walls = [];
      this.easeZoom();
      this.door.clearTint();
      this.fx.popup(this.player.x, this.player.body.top, "The way is open!", "#ffe066");
    });
  }

  private addHostile(key: string, x: number, y: number, vx: number, vy: number, scale: number, life: number): void {
    const view = this.add
      .image(x, y, key)
      .setScale(scale)
      .setDepth(21)
      .setFlipX(vx < 0);
    this.hostiles.push({ view, vx, vy, half: { x: view.displayWidth * 0.36, y: view.displayHeight * 0.36 }, life });
  }

  private updateHostiles(delta: number): void {
    const player = this.player.bounds(4);
    if (this.powers.timeStopped) return;
    this.hostiles = this.hostiles.filter((h) => {
      h.life -= delta;
      h.view.x += (h.vx * delta) / 1000;
      h.view.y += (h.vy * delta) / 1000;
      h.view.setAlpha(Math.min(1, h.life / 250));
      this.rect.setTo(h.view.x - h.half.x, h.view.y - h.half.y, h.half.x * 2, h.half.y * 2);
      if (h.turned) {
        const hit = this.phase === "boss" && this.boss?.overlaps(this.rect);
        if (hit) this.strikeBoss(this.boss!, h.view.x, h.view.y);
        if (h.life > 0 && !hit) return true;
        h.view.destroy();
        return false;
      }
      if (h.life > 0 && !Phaser.Geom.Intersects.RectangleToRectangle(player, this.rect)) return true;
      if (h.life > 0) this.hurtPlayer(h.view.x);
      h.view.destroy();
      return false;
    });
  }

  // ─── Progress ──────────────────────────────────────────────────────────

  private checkHazards(): void {
    const b = this.player.body;
    for (const h of this.level.hazards) {
      if (b.right < h.x + 8 || b.left > h.x + h.width - 8 || b.bottom < h.y - 20) continue;
      const { hasStar, guardMs, viewLift } = this.player;
      if (hasStar || guardMs > 0 || viewLift > 0) continue;
      this.hurtPlayer(this.player.facing > 0 ? h.x + h.width : h.x);
      if (b.velocity.y >= 0) this.player.launch(-520);
    }
  }

  private checkProgress(): void {
    const { checkpoints, arena, exit, hazards } = this.level;
    const { player } = this;

    checkpoints.forEach((c, i) => {
      if (i <= this.resumePoint.checkpoint || Math.abs(player.x - c.x) > 40 || this.phase !== "play") return;
      this.resumePoint = this.snapshot(i);
      this.flags.slice(0, i + 1).forEach((flag) => flag.clearTint().setAlpha(1));
      this.audio?.play("sfx-power-up", 1.3);
      this.fx.burst(c.x, c.y - 70, [0xffe066, 0xffffff, 0x8fe3ff], 14);
      EventBus.emit("checkpoint-reached");
    });

    if (this.phase === "play" && player.x > arena.left + 110) this.startIntro();

    if (
      this.phase === "won" &&
      !player.celebrating &&
      !this.boss &&
      Math.abs(player.x - exit.x) < 34 &&
      player.onGround
    ) {
      this.finish();
    }

    // Remember solid ground, so a fall puts the hero back somewhere sensible.
    if (player.onGround) {
      const floor = this.level.platforms.find(
        (p) => p.kind === "ground" && Math.abs(player.feet - p.y) < 4 && player.x > p.x && player.x < p.x + p.width,
      );
      const spiky = hazards.some((h) => player.x > h.x - 60 && player.x < h.x + h.width + 60);
      if (floor && !spiky) {
        const inset = Math.min(48, floor.width / 2);
        this.safeSpot = { x: Phaser.Math.Clamp(player.x, floor.x + inset, floor.x + floor.width - inset), y: floor.y };
      }
    }
  }

  private checkFall(): void {
    if (this.player.body.top < this.level.liquidY + 6) return;
    // The way back is open after a boss, so falls still happen. They just don't cost anything.
    if (this.phase === "won") {
      this.powers.stop();
      this.player.placeAt(this.safeSpot.x, this.safeSpot.y);
      return;
    }
    if (this.powers.catchFall()) return;
    this.powers.stop();
    const splash = Phaser.Display.Color.HexStringToColor(this.design?.liquidColor ?? "#3aa0ff").color;
    this.fx.burst(this.player.x, this.level.liquidY, [splash, 0xffffff], 18, 260);
    this.player.setBig(false);
    this.player.hearts--;
    this.heartsLost++;
    this.player.starMs = Math.min(this.player.starMs, 1);
    this.afterDamage();
    if (this.player.hearts <= 0) return;
    this.player.placeAt(this.safeSpot.x, this.safeSpot.y);
    this.cameras.main.flash(180, 35, 26, 61);
    if (this.design?.liquidName) {
      this.fx.popup(this.safeSpot.x, this.safeSpot.y - 90, `Fell in the ${this.design.liquidName}`, "#d6f6ff");
    }
  }

  private snapshot(checkpoint: number): ResumePoint {
    return {
      checkpoint,
      score: this.score,
      weapon: this.weapon,
      collected: [...this.collected],
      opened: [...this.opened],
      usedBlocks: this.blocks.flatMap((b, i) => (b.used ? [i] : [])),
      heartsLost: this.heartsLost,
      elapsedMs: this.elapsedMs,
    };
  }

  private finish(): void {
    const { player } = this;
    player.celebrating = true;
    player.body.setVelocityX(0);
    this.audio?.stopMusic();
    this.audio?.play("sfx-level-complete");
    this.fx.burst(player.x, player.y, [0xffe066, 0x8fe3ff, 0xff8a7a, 0xffffff], 24, 260);
    const totalCoins = this.level.collectibles.length;
    this.time.delayedCall(1300, () => {
      this.phase = "over";
      EventBus.emit("level-clear", {
        chapter: this.start.chapter,
        score: this.score,
        weapon: this.weapon,
        coins: this.collected.size,
        totalCoins,
        heartsLost: this.heartsLost,
        elapsedMs: this.elapsedMs,
        stars: countStars(this.collected.size, totalCoins, this.heartsLost),
      });
    });
  }

  private nearSign(): number | null {
    const i = this.level.signs.findIndex((s) => Math.abs(this.player.x - s.x) < 130);
    return i >= 0 && Math.abs(this.player.feet - this.level.signs[i].y) < 140 ? i : null;
  }

  private sendHud(): void {
    const showBoss = this.boss && (this.phase === "boss" || this.phase === "boss-intro");
    const state: HudState = {
      hearts: Math.max(0, this.player.hearts),
      maxHearts: MAX_HEARTS,
      coins: this.collected.size,
      totalCoins: this.level.collectibles.length,
      score: this.score,
      weapon: this.weapon,
      starSecondsLeft: Math.max(0, Math.ceil(this.player.starMs / 1000)),
      big: this.player.big,
      power: {
        slot: this.powers.slot,
        id: this.powers.id,
        name: this.powers.power.name,
        level: Math.round(this.powers.level * 20) / 20,
        active: this.powers.active > 0,
      },
      crystals: [this.level.crystals.length - this.crystals.length, this.level.crystals.length],
      sign: this.phase === "play" ? this.nearSign() : null,
      boss: showBoss ? { hp: this.boss!.hp, maxHp: this.boss!.maxHp } : null,
    };
    // Most frames change nothing, and React shouldn't re-render for those.
    const key = JSON.stringify(state);
    if (key === this.lastHud) return;
    this.lastHud = key;
    EventBus.emit("hud", state);
  }
}
