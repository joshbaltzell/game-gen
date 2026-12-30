import type { WeaponStyle } from "@/types/design";
import type { WeaponType } from "@/types/game";

/** The engine's name for each behavior the story model can choose. */
export const WEAPON_FOR_STYLE: Record<WeaponStyle, WeaponType> = {
  shoot: "fireball",
  return: "boomerang",
  swing: "wave",
  lob: "lob",
  bounce: "bounce",
  spread: "spread",
};

const COMES_BACK = [
  "boomerang",
  "whip",
  "lasso",
  "rope",
  "disc",
  "frisbee",
  "ring",
  "shield",
  "yo-yo",
  "yoyo",
  "vine",
  "hook",
];
const SWINGS = [
  ...["sword", "blade", "dagger", "saber", "axe", "hammer", "mace", "glaive", "machete", "lance", "spear"],
  ...[
    "trident",
    "gauntlet",
    "bat",
    "club",
    "staff",
    "stick",
    "broom",
    "mop",
    "umbrella",
    "spoon",
    "fork",
    "pan",
    "spatula",
  ],
];

/** Picks how the hero's weapon behaves from the words the player typed. Anything unknown shoots. */
export function weaponTypeFromText(text: string): WeaponType {
  const typed = text.toLowerCase();
  const has = (words: string[]) => new RegExp(`\\b(${words.join("|")})s?\\b`).test(typed);
  // Checked first, so "Boomerang Blade" comes back.
  if (has(COMES_BACK)) return "boomerang";
  if (has(SWINGS)) return "wave";
  return "fireball";
}
