import { describe, expect, it } from "vitest";
import { LevelGenerator } from "./LevelGenerator";
import { FEEL, jumpDistance, jumpHeight } from "@/game/physics";
import type { LevelData, PlatformData } from "@/types/game";

const SEEDS = Array.from({ length: 150 }, (_, i) => i * 104729 + 1);
/** Players don't jump on the last possible pixel, so tests leave some slack. */
const SLACK = 0.88;
/** Long jumps should feel comfortable, not just possible. */
const COMFORT = 0.8;

const each = (check: (level: LevelData, label: string) => void) => {
  for (const chapter of [0, 1, 2]) {
    for (const seed of SEEDS) check(LevelGenerator.generate(chapter, seed), `chapter ${chapter} seed ${seed}`);
  }
};

/** Where a platform is at a given time. Matches how `LevelScene` moves them. */
function placeAt(p: PlatformData, ms: number) {
  const t = p.move ? (1 - Math.cos((ms / p.move.ms) * Math.PI)) / 2 : 0;
  const left = p.x + (p.move?.dx ?? 0) * t;
  return { left, right: left + p.width, y: p.y + (p.move?.dy ?? 0) * t };
}

/** Players can wait for a moving platform, but two moving ones have to be close at the same moment. */
function canReach(from: PlatformData, to: PlatformData): boolean {
  const moments = from.move || to.move ? Array.from({ length: 120 }, (_, i) => i * 125) : [0];
  return moments.some((ms) => {
    const a = placeAt(from, ms);
    const b = placeAt(to, ms);
    const gap = Math.max(0, b.left - a.right, a.left - b.right);
    const rise = a.y - b.y;
    return rise <= jumpHeight() * SLACK && gap <= jumpDistance(rise) * COMFORT;
  });
}

/** Walking up or down a hillside joins the ground at its two ends. */
const walkable = (level: LevelData, a: PlatformData, b: PlatformData) =>
  level.slopes.some((s) => {
    const [l, r] = a.x < b.x ? [a, b] : [b, a];
    return l.x + l.width === s.x && l.y === s.leftY && r.x === s.x + s.width && r.y === s.rightY;
  });

const contains = (p: PlatformData, x: number, y: number) =>
  p.kind === "ground" && x >= p.x && x <= p.x + p.width && y === p.y;

describe("LevelGenerator", () => {
  it("can always be finished with single jumps", () => {
    each((level, label) => {
      const start = level.platforms.find((p) => contains(p, level.playerStart.x, level.playerStart.y))!;
      const seen = new Set([start]);
      const queue = [start];
      while (queue.length > 0) {
        const at = queue.pop()!;
        for (const next of level.platforms) {
          if (!seen.has(next) && (canReach(at, next) || walkable(level, at, next))) {
            seen.add(next);
            queue.push(next);
          }
        }
      }
      const exit = level.platforms.find((p) => contains(p, level.exit.x, level.exit.y));
      expect(exit, label).toBeDefined();
      expect(seen.has(exit!), `${label}: exit unreachable`).toBe(true);
    });
  });

  it("gives the same level for the same seed, and different ones otherwise", () => {
    expect(LevelGenerator.generate(1, 42)).toEqual(LevelGenerator.generate(1, 42));
    expect(LevelGenerator.generate(1, 42)).not.toEqual(LevelGenerator.generate(1, 43));
  });

  it("puts checkpoints on ground, away from spikes and enemies", () => {
    each((level, label) => {
      expect(level.checkpoints.length, label).toBe(3);
      for (const c of level.checkpoints) {
        expect(level.platforms.some((p) => contains(p, c.x - 40, c.y) && contains(p, c.x + 40, c.y)), label).toBe(true);
        expect(level.hazards.some((h) => c.x > h.x - 64 && c.x < h.x + h.width + 64), label).toBe(false);
        expect(level.enemies.some((e) => e.kind !== "flyer" && c.x > e.minX && c.x < e.maxX), label).toBe(false);
      }
    });
  });

  it("never needs a jump over spikes wider than the player can clear", () => {
    each((level, label) => {
      for (const h of level.hazards) expect(h.width, label).toBeLessThan(jumpDistance(0) * 0.7);
    });
  });

  it("keeps coins and pickups out of the platforms", () => {
    each((level, label) => {
      for (const item of [...level.collectibles, ...level.pickups]) {
        const inside = level.platforms.some(
          (p) => !p.move && item.x > p.x && item.x < p.x + p.width && item.y + 14 > p.y && item.y - 14 < p.y + p.height,
        );
        expect(inside, `${label}: item at ${item.x},${item.y}`).toBe(false);
      }
    });
  });

  it("keeps walkers on the surface they start on", () => {
    each((level, label) => {
      for (const e of level.enemies.filter((e) => e.kind !== "flyer")) {
        const floor = level.platforms.find((p) => p.y === e.y && p.x <= e.minX && p.x + p.width >= e.maxX);
        expect(floor, `${label}: ${e.kind} at ${e.x},${e.y}`).toBeDefined();
        expect(e.maxX - e.minX, label).toBeGreaterThanOrEqual(64);
      }
    });
  });

  it("ends every hillside on ground at the right height", () => {
    each((level, label) => {
      for (const s of level.slopes) {
        const left = level.platforms.some((p) => p.kind === "ground" && p.x + p.width === s.x && p.y === s.leftY);
        const right = level.platforms.some((p) => p.kind === "ground" && p.x === s.x + s.width && p.y === s.rightY);
        expect(left && right, `${label}: slope at ${s.x}`).toBe(true);
      }
    });
  });

  it("hangs blocks over flat ground, with room to stand under them and nothing inside", () => {
    each((level, label) => {
      for (const b of level.blocks) {
        const under = level.platforms.some((p) => contains(p, b.x, b.y + 256) && contains(p, b.x + 64, b.y + 256));
        expect(under, `${label}: block at ${b.x}`).toBe(true);
        const inside = (o: { x: number; y: number }) => o.x > b.x - 10 && o.x < b.x + 74 && o.y > b.y - 10 && o.y < b.y + 74;
        expect([...level.collectibles, ...level.pickups].some(inside), `${label}: item in block at ${b.x}`).toBe(false);
      }
    });
  });

  it("nearly always has a growing snack to find, and varied ground", () => {
    let snacks = 0;
    let hilly = 0;
    let count = 0;
    each((level) => {
      count++;
      if (level.blocks.some((b) => b.prize === "grow")) snacks++;
      if (level.slopes.length >= 2) hilly++;
    });
    expect(snacks / count).toBeGreaterThan(0.95);
    expect(hilly / count).toBeGreaterThan(0.95);
  });

  it("gets longer and more dangerous each chapter", () => {
    const average = (chapter: number, of: (l: LevelData) => number) =>
      SEEDS.reduce((sum, seed) => sum + of(LevelGenerator.generate(chapter, seed)), 0) / SEEDS.length;
    expect(average(1, (l) => l.enemies.length)).toBeGreaterThan(average(0, (l) => l.enemies.length));
    expect(average(2, (l) => l.enemies.length)).toBeGreaterThan(average(1, (l) => l.enemies.length));
    expect(average(2, (l) => l.width)).toBeGreaterThan(average(0, (l) => l.width));
  });
});

describe("feels", () => {
  it("never jumps lower or shorter than the levels are built for", () => {
    for (const [name, feel] of Object.entries(FEEL)) {
      expect(jumpHeight(feel), name).toBeGreaterThanOrEqual(jumpHeight() - 1);
      for (const rise of [-128, 0, 64, 128, 192]) {
        expect(jumpDistance(rise, feel), `${name} rising ${rise}`).toBeGreaterThanOrEqual(jumpDistance(rise));
      }
    }
  });

  it("puts a crystal by every sign, over solid ground", () => {
    each((level, label) => {
      expect(level.crystals.length, label).toBe(3);
      for (const c of level.crystals) {
        const under = level.platforms.some((p) => p.kind === "ground" && c.x > p.x && c.x < p.x + p.width && p.y - c.y > 20 && p.y - c.y < 160);
        expect(under, label).toBe(true);
      }
    });
  });
});
