/** How a whole game handles: the hero's weight and speed, and how the camera follows. */
export const FEELS = ["classic", "speedy", "precise", "floaty", "grand", "heavy"] as const;
export type FeelId = (typeof FEELS)[number];
