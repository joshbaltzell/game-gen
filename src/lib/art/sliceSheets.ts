"use client";

import { CAST_CELLS, CAST_COLS, CAST_ROWS, HERO_CELLS, OLD_CAST_CELLS, SECOND_CAST_CELLS, type CastCell } from "./castLayout";
import { findSprites } from "./findSprites";

/** Sprites are stored at twice their size in the game, so they stay sharp when zoomed. */
export const SPRITE_SCALE = 2;

export type SpriteImages = Record<string, HTMLCanvasElement>;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("The art couldn't be read."));
    image.src = src;
  });
}

function makeCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("This browser can't draw images.");
  return { canvas, context };
}

/**
 * Cuts a sprite sheet into one canvas per sprite.
 *
 * Within a group, every frame shares one scale and one canvas size, with the feet on the
 * bottom edge and the body centered, so animations don't jump around.
 */
async function sliceSheet(src: string, cells: CastCell[]): Promise<SpriteImages> {
  const image = await loadImage(src);
  const { width, height } = image;
  const sheet = makeCanvas(width, height);
  sheet.context.drawImage(image, 0, 0);
  const pixels = sheet.context.getImageData(0, 0, width, height);
  const { labels, sprites } = findSprites(pixels.data, width, height, CAST_COLS, CAST_ROWS);

  const groups = new Map<string, number[]>();
  cells.forEach((cell, i) => {
    if (!sprites[i]) return;
    const name = cell.group ?? cell.key;
    groups.set(name, [...(groups.get(name) ?? []), i]);
  });

  const out: SpriteImages = {};
  for (const members of groups.values()) {
    const first = sprites[members[0]]!;
    const scale = (cells[members[0]].height * SPRITE_SCALE) / (first.bottom - first.top);
    let reach = 0;
    let tallest = 0;
    for (const i of members) {
      const s = sprites[i]!;
      reach = Math.max(reach, s.centerX - s.left, s.right - s.centerX);
      tallest = Math.max(tallest, s.bottom - s.top);
    }

    for (const i of members) {
      const s = sprites[i]!;
      const w = s.right - s.left;
      const h = s.bottom - s.top;
      const cut = makeCanvas(w, h);
      const cutPixels = cut.context.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const from = (s.top + y) * width + s.left + x;
          if (!s.blobs.has(labels[from])) continue;
          const to = (y * w + x) * 4;
          cutPixels.data.set(pixels.data.subarray(from * 4, from * 4 + 4), to);
        }
      }
      cut.context.putImageData(cutPixels, 0, 0);

      const frame = makeCanvas(reach * 2 * scale, tallest * scale);
      frame.context.imageSmoothingEnabled = true;
      frame.context.imageSmoothingQuality = "high";
      frame.context.drawImage(
        cut.canvas,
        (reach - (s.centerX - s.left)) * scale,
        (tallest - h) * scale,
        w * scale,
        h * scale,
      );
      out[cells[i].key] = frame.canvas;
    }
  }
  return out;
}

export const sliceHero = (src: string) => sliceSheet(src, HERO_CELLS);
export const sliceCast = (src: string) => sliceSheet(src, CAST_CELLS);
/** For games saved before superpowers had pictures. */
export const sliceSecondCast = (src: string) => sliceSheet(src, SECOND_CAST_CELLS);
/** For games saved when the hero shared a sheet with everyone else. */
export const sliceOldCast = (src: string) => sliceSheet(src, OLD_CAST_CELLS);

/** Cuts the world sheet into its stacked chapter backdrops. */
export async function sliceWorld(src: string, count: number): Promise<HTMLCanvasElement[]> {
  const image = await loadImage(src);
  const band = image.height / count;
  // The model's band edges can be off by a few pixels. Trim so neighbors don't show.
  const trim = Math.round(band * 0.03);
  return Array.from({ length: count }, (_, i) => {
    const { canvas, context } = makeCanvas(image.width, band - trim * 2);
    context.drawImage(image, 0, i * band + trim, image.width, band - trim * 2, 0, 0, canvas.width, canvas.height);
    return canvas;
  });
}

/** A small picture for the cartridge label: the hero in front of the first backdrop. */
export function drawCover(sprites: SpriteImages | null, backdrop: HTMLCanvasElement | null): string | null {
  if (!backdrop) return null;
  const { canvas, context } = makeCanvas(480, 360);
  const scale = Math.max(canvas.width / backdrop.width, canvas.height / backdrop.height);
  const w = backdrop.width * scale;
  const h = backdrop.height * scale;
  context.drawImage(backdrop, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);

  const place = (key: string, height: number, x: number, bottom: number, flip = false) => {
    const sprite = sprites?.[key] ?? sprites?.[key.replace("attack-1", "attack")];
    if (!sprite) return;
    const width = (sprite.width / sprite.height) * height;
    context.save();
    context.translate(x, bottom);
    if (flip) context.scale(-1, 1);
    context.drawImage(sprite, -width / 2, -height, width, height);
    context.restore();
  };
  place("boss-overlord", 250, 350, 345, true);
  place("sidekick-1", 90, 66, 190);
  place("hero-attack-1", 205, 155, 350);
  return canvas.toDataURL("image/webp", 0.85);
}
