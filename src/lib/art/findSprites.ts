/**
 * Finds the drawings in a sprite sheet by what's connected, not by cutting on grid lines.
 *
 * Image models don't respect a grid exactly: a sword or wing often pokes into the next cell.
 * Every connected blob goes, whole, to the cell that holds its center of mass.
 */

export interface FoundSprite {
  /** Bounds of the drawing on the sheet, in sheet pixels. Right and bottom are exclusive. */
  left: number;
  top: number;
  right: number;
  bottom: number;
  /** The column with half the drawing on each side. An outstretched weapon barely moves it. */
  centerX: number;
  /** Ids in `labels` that belong to this sprite. */
  blobs: Set<number>;
}

export interface SpriteSearch {
  /** One blob id per pixel. 0 means empty. */
  labels: Int32Array;
  sprites: (FoundSprite | null)[];
}

interface Blob {
  id: number;
  size: number;
  sumX: number;
  sumY: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const SOLID_ALPHA = 40;

export function findSprites(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  cols: number,
  rows: number,
): SpriteSearch {
  const labels = new Int32Array(width * height);
  const blobs: Blob[] = [];
  const stack: number[] = [];

  for (let start = 0; start < labels.length; start++) {
    if (labels[start] !== 0 || rgba[start * 4 + 3] < SOLID_ALPHA) continue;
    const blob: Blob = {
      id: blobs.length + 1,
      size: 0,
      sumX: 0,
      sumY: 0,
      left: width,
      top: height,
      right: 0,
      bottom: 0,
    };
    blobs.push(blob);
    labels[start] = blob.id;
    stack.push(start);

    while (stack.length > 0) {
      const at = stack.pop()!;
      const x = at % width;
      const y = (at - x) / width;
      blob.size++;
      blob.sumX += x;
      blob.sumY += y;
      if (x < blob.left) blob.left = x;
      if (y < blob.top) blob.top = y;
      if (x >= blob.right) blob.right = x + 1;
      if (y >= blob.bottom) blob.bottom = y + 1;

      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;
          const next = ny * width + nx;
          if (labels[next] === 0 && rgba[next * 4 + 3] >= SOLID_ALPHA) {
            labels[next] = blob.id;
            stack.push(next);
          }
        }
      }
    }
  }

  const byCell: Blob[][] = Array.from({ length: cols * rows }, () => []);
  for (const blob of blobs) {
    const col = Math.min(cols - 1, Math.floor((blob.sumX / blob.size / width) * cols));
    const row = Math.min(rows - 1, Math.floor((blob.sumY / blob.size / height) * rows));
    byCell[row * cols + col].push(blob);
  }

  const minimum = ((width / cols) * (height / rows)) / 200;
  const sprites = byCell.map((inCell): FoundSprite | null => {
    const main = inCell.reduce<Blob | null>((a, b) => (!a || b.size > a.size ? b : a), null);
    if (!main || main.size < minimum) return null;
    // Sparkles and motion lines would inflate the bounds and shrink the character.
    const parts = inCell.filter((b) => b.size >= main.size * 0.06);
    const size = parts.reduce((sum, b) => sum + b.size, 0);
    const left = Math.min(...parts.map((b) => b.left));
    const top = Math.min(...parts.map((b) => b.top));
    const right = Math.max(...parts.map((b) => b.right));
    const bottom = Math.max(...parts.map((b) => b.bottom));
    const ids = new Set(parts.map((b) => b.id));
    let centerX = left;
    for (let seen = 0; centerX < right && seen < size / 2; centerX++) {
      for (let y = top; y < bottom; y++) if (ids.has(labels[y * width + centerX])) seen++;
    }
    return { left, top, right, bottom, centerX, blobs: ids };
  });

  return { labels, sprites };
}
