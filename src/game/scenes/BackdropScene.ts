import Phaser from "phaser";
import { paletteFor } from "../art/palettes";
import type { GameSession } from "../session";
import type { Weather } from "@/types/design";

const PARALLAX = 0.16;

/** [color, size, fall speed, sideways drift, count] in pixels per second. Negative speed rises. */
const WEATHER: Record<Exclude<Weather, "none">, [number, number, number, number, number]> = {
  rain: [0xbfe3ff, 2, 720, -120, 90],
  snow: [0xffffff, 3, 70, -25, 70],
  leaves: [0x9bd35a, 4, 60, -70, 26],
  embers: [0xff9a3c, 2.5, -70, 25, 46],
  bubbles: [0xd6f6ff, 4, -55, 8, 34],
  sparkles: [0xfff2a8, 2, -14, 10, 44],
};

/**
 * The scenery, in a scene of its own behind the level. That keeps the level camera's zoom from
 * affecting it. The picture isn't drawn to repeat, so every other copy is mirrored to hide the seam.
 */
export class BackdropScene extends Phaser.Scene {
  private panels: Phaser.GameObjects.Image[] = [];
  private haze?: Phaser.GameObjects.Rectangle;
  private chapter = 0;
  private bits: { view: Phaser.GameObjects.Image; x: number; y: number; depth: number }[] = [];
  private weather: Weather = "none";

  constructor() {
    super("Backdrop");
  }

  create(data: { chapter: number }): void {
    this.chapter = data.chapter;
    this.panels = [];
    const session = this.registry.get("session") as GameSession;
    const palette = paletteFor(session.themeId, this.chapter);
    this.cameras.main.setBackgroundColor(palette.haze);

    const key = `backdrop-${this.chapter}`;
    if (this.textures.exists(key)) {
      this.panels = [0, 1, 2].map((i) => this.add.image(0, 0, key).setOrigin(0, 0).setData("copy", i));
    }
    const haze = Phaser.Display.Color.HexStringToColor(palette.haze).color;
    this.haze = this.add.rectangle(0, 0, 10, 10, haze, this.panels.length > 0 ? 0.24 : 0).setOrigin(0, 0);

    this.weather = session.story?.design?.chapters[this.chapter]?.weather ?? "none";
    this.bits = [];
    if (this.weather !== "none") {
      const [color, size, , , count] = WEATHER[this.weather];
      this.bits = Array.from({ length: count }, () => {
        const depth = 0.5 + Math.random();
        const view = this.add.image(0, 0, "pixel").setTint(color).setAlpha(0.35 + depth * 0.35);
        view.setDisplaySize(size * 1.5 * depth, (this.weather === "rain" ? 18 : size * 1.5) * depth);
        return { view, x: Math.random(), y: Math.random(), depth };
      });
    }

    this.scene.sendToBack();
    this.scale.on("resize", this.place, this);
    this.events.once("shutdown", () => this.scale.off("resize", this.place, this));
    this.place();
  }

  update(time: number, delta: number): void {
    this.place();
    if (this.weather === "none") return;
    const [, , fall, drift] = WEATHER[this.weather];
    const { width, height } = this.scale;
    const camera = this.scene.get("Level").cameras?.main?.worldView.x ?? 0;
    const wrap = (n: number) => n - Math.floor(n);
    for (const bit of this.bits) {
      bit.y = wrap(bit.y + (fall * bit.depth * delta) / 1000 / height);
      bit.x = wrap(bit.x + (drift * bit.depth * delta) / 1000 / width);
      const sway = Math.sin(time / 700 + bit.depth * 20) * 14;
      bit.view.setPosition(wrap(bit.x - (camera * 0.35 * bit.depth) / width) * width + sway, bit.y * height);
    }
  }

  private place(): void {
    const { width, height } = this.scale;
    this.haze?.setSize(width, height);
    if (this.panels.length === 0) return;

    const level = this.scene.get("Level");
    const view = level.cameras?.main?.worldView;
    const zoom = level.cameras?.main?.zoom ?? 1;
    const source = this.panels[0].texture.getSourceImage();
    const scale = Math.max(height / source.height, width / (source.width * 1.6));
    const panelWidth = source.width * scale;
    const offset = Math.max(0, view?.x ?? 0) * zoom * PARALLAX;
    const first = Math.floor(offset / panelWidth);
    this.panels.forEach((panel, i) => {
      const index = first + i;
      panel
        .setScale(scale)
        .setFlipX(index % 2 === 1)
        .setPosition(Math.round(index * panelWidth - offset), height - source.height * scale);
    });
  }
}
