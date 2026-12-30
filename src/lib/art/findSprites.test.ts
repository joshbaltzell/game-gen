import { describe, expect, it } from "vitest";
import { findSprites } from "./findSprites";

/** Draws filled boxes on an empty sheet. */
function sheet(width: number, height: number, boxes: [number, number, number, number][]) {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (const [x, y, w, h] of boxes) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) rgba[(j * width + i) * 4 + 3] = 255;
  }
  return rgba;
}

describe("findSprites", () => {
  it("finds one sprite per cell with tight bounds", () => {
    const { sprites } = findSprites(
      sheet(200, 100, [
        [30, 20, 40, 60],
        [120, 30, 50, 40],
      ]),
      200,
      100,
      2,
      1,
    );
    expect(sprites[0]).toMatchObject({ left: 30, top: 20, right: 70, bottom: 80 });
    expect(sprites[1]).toMatchObject({ left: 120, top: 30, right: 170, bottom: 70 });
  });

  it("keeps a sword whole when it pokes into the next cell", () => {
    // Body in cell 0 with a blade that crosses x=100, plus a separate sprite in cell 1.
    const boxes: [number, number, number, number][] = [
      [20, 20, 50, 60],
      [70, 40, 45, 6],
      [140, 20, 40, 60],
    ];
    const { sprites } = findSprites(sheet(200, 100, boxes), 200, 100, 2, 1);
    expect(sprites[0]).toMatchObject({ left: 20, right: 115 });
    expect(sprites[1]).toMatchObject({ left: 140, right: 180 });
  });

  it("ignores sparkles when measuring, and reports empty cells", () => {
    const { sprites } = findSprites(
      sheet(200, 100, [
        [30, 30, 40, 50],
        [5, 5, 3, 3],
      ]),
      200,
      100,
      2,
      1,
    );
    expect(sprites[0]).toMatchObject({ left: 30, top: 30 });
    expect(sprites[1]).toBeNull();
  });
});
