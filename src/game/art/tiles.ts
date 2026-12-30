import type Phaser from "phaser";
import { seededRandom } from "@/lib/seededRandom";
import type { TilePalette } from "./palettes";

/** Tiles are drawn on a coarse grid, then doubled, to match the chunky pixels of the sprites. */
const PIXEL = 2;
const GRID = 32;

type Paint = (x: number, y: number, w: number, h: number, color: string) => void;

function texture(scene: Phaser.Scene, key: string, w: number, h: number, draw: (paint: Paint) => void): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const canvas = scene.textures.createCanvas(key, w * PIXEL, h * PIXEL);
  if (!canvas) return;
  const context = canvas.getContext();
  draw((x, y, pw, ph, color) => {
    context.fillStyle = color;
    context.fillRect(x * PIXEL, y * PIXEL, pw * PIXEL, ph * PIXEL);
  });
  canvas.refresh();
}

function drawBody(paint: Paint, c: TilePalette, height: number, seed: number): void {
  const random = seededRandom(seed);
  paint(0, 0, GRID, height, c.body);
  if (c.style === "metal") {
    for (let y = 0; y < height; y += 16) {
      paint(0, y, GRID, 1, c.bodyDark);
      paint(0, y + 1, GRID, 1, c.bodyLight);
      const seam = (y / 16) % 2 === 0 ? 0 : 16;
      paint(seam, y, 1, 16, c.bodyDark);
      for (const x of [seam + 3, (seam + 28) % GRID]) paint(x, y + 4, 2, 2, c.bodyDark);
    }
  } else if (c.style === "brick") {
    for (let y = 0; y < height; y += 8) {
      paint(0, y, GRID, 1, c.bodyDark);
      paint(0, y + 1, GRID, 1, c.bodyLight);
      const shift = (y / 8) % 2 === 0 ? 0 : 8;
      for (let x = shift; x < GRID; x += 16) paint(x, y, 1, 8, c.bodyDark);
    }
  } else {
    for (let i = 0; i < height; i++) {
      const x = Math.floor(random() * (GRID - 4));
      const y = Math.floor(random() * (height - 2));
      const size = 1 + Math.floor(random() * 3);
      paint(x, y, size + 1, size > 2 ? 2 : 1, random() < 0.6 ? c.bodyDark : c.bodyLight);
    }
  }
}

function drawTop(paint: Paint, c: TilePalette, seed: number): void {
  const random = seededRandom(seed);
  paint(0, 0, GRID, 1, c.outline);
  paint(0, 1, GRID, 4, c.top);
  paint(0, 1, GRID, 1, c.topLight);
  if (c.style === "grass" || c.style === "sand") {
    // Uneven fringe that hangs over the soil.
    for (let x = 0; x < GRID; x += 2) {
      const drop = c.style === "grass" ? 1 + Math.floor(random() * 4) : 1 + Math.floor(random() * 2);
      paint(x, 5, 2, drop, c.top);
      paint(x, 5 + drop, 2, 1, c.bodyDark);
    }
  } else {
    paint(0, 5, GRID, 1, c.bodyDark);
  }
}

/** Draws one hillside, with the same soil and topsoil as the ground it joins. */
export function createSlopeTexture(scene: Phaser.Scene, key: string, width: number, leftY: number, rightY: number, bottom: number): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const high = Math.min(leftY, rightY);
  const canvas = scene.textures.createCanvas(key, width, bottom - high);
  if (!canvas) return;
  const context = canvas.getContext();
  const fill = scene.textures.get("tile-fill").getSourceImage() as HTMLCanvasElement;
  const top = scene.textures.get("tile-top").getSourceImage() as HTMLCanvasElement;
  const size = GRID * PIXEL;
  for (let x = 0; x < width; x += PIXEL) {
    const y = Math.round((leftY + ((rightY - leftY) * x) / width - high) / PIXEL) * PIXEL;
    for (let at = y - (y % size); at < canvas.height; at += size) {
      context.drawImage(fill, x % size, 0, PIXEL, size, x, at, PIXEL, size);
    }
    context.clearRect(x, 0, PIXEL, y);
    context.drawImage(top, x % size, 0, PIXEL, 22, x, y, PIXEL, 22);
  }
  canvas.refresh();
}

/** Draws this level's ground and ledge textures. They cost nothing and always tile. */
export function createTileTextures(scene: Phaser.Scene, c: TilePalette): void {
  texture(scene, "tile-top", GRID, GRID, (paint) => {
    drawBody(paint, c, GRID, 11);
    drawTop(paint, c, 5);
  });
  texture(scene, "tile-fill", GRID, GRID, (paint) => drawBody(paint, c, GRID, 23));
  const ledge = (key: string, colors: TilePalette) =>
    texture(scene, key, GRID, 14, (paint) => {
      drawBody(paint, colors, 14, 31);
      drawTop(paint, colors, 9);
      paint(0, 13, GRID, 1, colors.outline);
    });
  ledge("tile-ledge", c);
  // The moving and crumbling kinds have to be readable at a glance.
  ledge("tile-moving", { ...c, style: "metal", top: "#ffd23f", topLight: "#fff3b0" });
  texture(scene, "tile-crumble", GRID, 14, (paint) => {
    drawBody(paint, { ...c, style: "brick" }, 14, 31);
    paint(0, 0, GRID, 1, c.outline);
    paint(0, 1, GRID, 2, c.bodyLight);
    paint(0, 13, GRID, 1, c.outline);
    for (const [x, y, w, h] of [[6, 2, 1, 5], [7, 6, 3, 1], [9, 7, 1, 4], [21, 3, 1, 4], [19, 7, 3, 1], [19, 8, 1, 4]]) {
      paint(x, y, w, h, c.outline);
    }
  });
  texture(scene, "spring", 24, 16, (paint) => {
    paint(2, 13, 20, 3, c.outline);
    for (const y of [5, 8, 11]) paint(6, y, 12, 1, "#e8e8f4");
    paint(5, 6, 2, 1, "#a7a7bf");
    paint(17, 9, 2, 1, "#a7a7bf");
    paint(1, 0, 22, 5, c.outline);
    paint(2, 1, 20, 3, "#ff4d6d");
    paint(3, 1, 18, 1, "#ffb3c1");
  });
  texture(scene, "spikes", GRID, 16, (paint) => {
    for (let i = 0; i < 4; i++) {
      for (let y = 0; y < 14; y++) {
        const half = Math.floor(y / 4) + 1;
        paint(i * 8 + 4 - half, y + 1, half * 2, 1, y < 3 ? "#ffffff" : "#c9cede");
        paint(i * 8 + 3 + half, y + 1, 1, 1, "#5d6278");
      }
    }
    paint(0, 14, GRID, 2, c.outline);
  });
  texture(scene, "door", 36, 48, (paint) => {
    paint(2, 2, 32, 46, c.outline);
    paint(4, 0, 28, 4, c.outline);
    paint(4, 4, 28, 44, c.bodyLight);
    paint(8, 8, 20, 40, c.outline);
    paint(9, 9, 18, 39, "#fff6c2");
    paint(12, 13, 12, 35, "#ffffff");
  });
  const block = (key: string, face: string, light: string, dark: string, mark?: (paint: Paint) => void) =>
    texture(scene, key, GRID, GRID, (paint) => {
      paint(1, 0, 30, GRID, c.outline);
      paint(0, 1, GRID, 30, c.outline);
      paint(2, 2, 28, 28, face);
      paint(2, 2, 28, 2, light);
      paint(2, 2, 2, 28, light);
      paint(2, 28, 28, 2, dark);
      paint(28, 2, 2, 28, dark);
      mark?.(paint);
    });
  block("block-prize", "#ffc02e", "#fff0a8", "#c97a12", (paint) => {
    for (const [dx, dy, color] of [[1, 1, "#8a4a08"], [0, 0, "#ffffff"]] as const) {
      paint(15 + dx, 7 + dy, 2, 18, color);
      paint(7 + dx, 15 + dy, 18, 2, color);
      paint(11 + dx, 11 + dy, 10, 10, color);
    }
  });
  block("block-used", c.body, c.bodyLight, c.bodyDark);
  block("block-brick", c.body, c.bodyLight, c.bodyDark, (paint) => {
    for (const y of [10, 20]) paint(2, y, 28, 1, c.outline);
    for (const [x, y] of [[15, 2], [8, 11], [22, 11], [15, 21]]) paint(x, y, 1, 9, c.outline);
  });
  texture(scene, "sign", 28, 26, (paint) => {
    paint(12, 14, 4, 12, "#4a2d16");
    paint(0, 0, 28, 17, "#33200f");
    paint(2, 2, 24, 13, "#d9a05b");
    paint(2, 2, 24, 2, "#f3cd8f");
    for (const y of [6, 9, 12]) paint(6, y, y === 12 ? 9 : 16, 1, "#6b4322");
  });
  texture(scene, "bush", 40, 18, (paint) => {
    for (const [x, y, r] of [[9, 11, 8], [20, 8, 9], [31, 11, 8]]) {
      for (let d = -r; d <= r; d++) {
        const half = Math.round(Math.sqrt(r * r - d * d));
        if (y + d < 18 && y + d >= 0) paint(x - half, y + d, half * 2, 1, d < -r + 3 ? c.topLight : c.top);
      }
    }
    paint(4, 16, 32, 2, c.bodyDark);
  });
  texture(scene, "wave", GRID, 10, (paint) => {
    for (let x = 0; x < GRID; x++) {
      const y = Math.round(3 + Math.sin((x / GRID) * Math.PI * 2) * 2.4);
      paint(x, y, 1, 10 - y, "#dddddd");
      paint(x, y, 1, 2, "#ffffff");
    }
  });
  texture(scene, "pixel", 2, 2, (paint) => paint(0, 0, 2, 2, "#ffffff"));
}
