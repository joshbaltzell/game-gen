import Phaser from "phaser";
import { art } from "../art/ArtKit";

/**
 * A moving thing: an invisible box that Arcade Physics moves, and a picture that follows it.
 *
 * Keeping them apart means squash, stretch, and differently sized drawings never change how
 * something collides.
 */
export class Actor {
  readonly box: Phaser.GameObjects.Zone;
  readonly body: Phaser.Physics.Arcade.Body;
  readonly view: Phaser.GameObjects.Image;
  facing: 1 | -1 = 1;
  squashX = 1;
  squashY = 1;
  private artKey = "";
  protected sizeScale = 1;
  private baseScale = 1;

  constructor(
    readonly scene: Phaser.Scene,
    x: number,
    feetY: number,
    width: number,
    height: number,
    artKey: string,
  ) {
    this.box = scene.add.zone(x, feetY - height / 2, width, height);
    scene.physics.add.existing(this.box);
    this.body = this.box.body as Phaser.Physics.Arcade.Body;
    this.view = scene.add.image(x, feetY, "pixel").setOrigin(0.5, 1).setDepth(10);
    this.show(artKey);
  }

  get x(): number {
    return this.body.center.x;
  }

  get y(): number {
    return this.body.center.y;
  }

  get feet(): number {
    return this.body.bottom;
  }

  get active(): boolean {
    return this.box.active;
  }

  get onGround(): boolean {
    return this.body.blocked.down || this.body.touching.down;
  }

  show(artKey: string): void {
    if (artKey === this.artKey) return;
    this.artKey = artKey;
    const found = art(this.scene, artKey);
    this.view.setTexture(found.key);
    this.baseScale = found.scale;
  }

  squash(x: number, y: number): void {
    this.squashX = x;
    this.squashY = y;
  }

  /** Moves the picture onto the box. Runs after physics each frame. */
  syncView(): void {
    if (!this.active) return;
    this.squashX += (1 - this.squashX) * 0.18;
    this.squashY += (1 - this.squashY) * 0.18;
    this.view.setPosition(this.body.center.x, this.body.bottom + 2);
    const size = this.baseScale * this.sizeScale;
    this.view.setScale(size * this.squashX, size * this.squashY);
    this.view.setFlipX(this.facing < 0);
  }

  overlaps(rect: Phaser.Geom.Rectangle): boolean {
    return Phaser.Geom.Intersects.RectangleToRectangle(this.bounds(), rect);
  }

  /** The box, optionally shrunk on every side to forgive near misses. */
  bounds(shrink = 0): Phaser.Geom.Rectangle {
    const b = this.body;
    return new Phaser.Geom.Rectangle(b.x + shrink, b.y + shrink, b.width - shrink * 2, b.height - shrink * 2);
  }

  destroy(): void {
    this.box.destroy();
    this.view.destroy();
  }
}
