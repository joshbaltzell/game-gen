import type { FeelId } from "@/types/feel";

/**
 * Movement numbers shared by the player and the level tests.
 * The tests use them to prove that every gap in a generated level can be crossed.
 */

export const GRAVITY = 1400;

export const PLAYER = {
  runSpeed: 340,
  starSpeedFactor: 1.35,
  acceleration: 2600,
  drag: 2200,
  jumpVelocity: -720,
  /** Holding jump keeps this speed for `jumpHoldMs`. */
  jumpHoldVelocity: -634,
  jumpHoldMs: 180,
  doubleJumpVelocity: -640,
  extraFallGravity: 560,
  maxFallSpeed: 1100,
  glideFallSpeed: 130,
  coyoteMs: 100,
  jumpBufferMs: 120,
} as const;

export const SPRING_VELOCITY = -1120;

/** How each feel changes the hero and the camera. Jumps may only get longer, never shorter, so levels stay finishable. */
export interface Feel {
  runSpeed: number;
  acceleration: number;
  /** In the air, where quick control matters most. */
  airAcceleration: number;
  drag: number;
  gravity: number;
  jump: number;
  /** World pixels visible from top to bottom. Smaller is closer. */
  view: number;
  /** How quickly the camera catches up, from 0 to 1. */
  follow: number;
  /** How far ahead the camera looks at full speed. */
  lookAhead: number;
  /** Extra chunks per level, because fast heroes finish sooner. */
  extraChunks: number;
  /** Chunks of this kind turn up more often. */
  favor?: "combat" | "platforming";
  /** Draws streaks at full speed. */
  streaks?: boolean;
  /** Hard landings knock out enemies close by. */
  thump?: boolean;
}

const base = { acceleration: PLAYER.acceleration, airAcceleration: PLAYER.acceleration, drag: PLAYER.drag, extraChunks: 0 };

export const FEEL: Record<FeelId, Feel> = {
  classic: { ...base, runSpeed: 340, gravity: 1, jump: 1, view: 640, follow: 0.12, lookAhead: 80 },
  // Takes a moment to wind up, then flies. The close camera makes the ground rush past.
  speedy: { ...base, runSpeed: 540, acceleration: 760, airAcceleration: 2300, drag: 1500, gravity: 1.05, jump: 1.04, view: 560, follow: 0.2, lookAhead: 190, extraChunks: 4, streaks: true },
  // Starts and stops at once, with a camera that sticks to the hero.
  precise: { ...base, runSpeed: 365, acceleration: 6400, airAcceleration: 5200, drag: 6400, gravity: 1.18, jump: 1.09, view: 580, follow: 0.4, lookAhead: 24, favor: "platforming" },
  // Long, dreamy jumps and a drifting camera.
  floaty: { ...base, runSpeed: 315, acceleration: 1500, airAcceleration: 1700, drag: 1100, gravity: 0.6, jump: 0.84, view: 740, follow: 0.055, lookAhead: 60 },
  // Pulled right back, so the world looks huge.
  grand: { ...base, runSpeed: 400, gravity: 1, jump: 1.08, view: 900, follow: 0.07, lookAhead: 150, extraChunks: 1 },
  // Slow to start, hard to stop, and the ground shakes.
  heavy: { ...base, runSpeed: 356, acceleration: 1300, airAcceleration: 1700, drag: 1300, gravity: 1.12, jump: 1.08, view: 600, follow: 0.14, lookAhead: 70, favor: "combat", thump: true },
};

/** How high a held single jump rises, in pixels. */
export function jumpHeight(feel: Feel = FEEL.classic): number {
  const v = -PLAYER.jumpHoldVelocity * feel.jump;
  return v * (PLAYER.jumpHoldMs / 1000) + (v * v) / (2 * GRAVITY * feel.gravity);
}

/** How far a running single jump carries, landing `rise` pixels higher (negative for lower). */
export function jumpDistance(rise: number, feel: Feel = FEEL.classic): number {
  const peak = jumpHeight(feel);
  if (rise > peak) return 0;
  const v = -PLAYER.jumpHoldVelocity * feel.jump;
  const up = PLAYER.jumpHoldMs / 1000 + v / (GRAVITY * feel.gravity);
  const fall = (GRAVITY + PLAYER.extraFallGravity) * feel.gravity;
  const down = Math.sqrt((2 * (peak - rise)) / fall);
  return feel.runSpeed * (up + down);
}
