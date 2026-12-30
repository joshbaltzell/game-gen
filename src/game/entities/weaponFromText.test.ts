import { describe, expect, it } from "vitest";
import { weaponTypeFromText } from "./weaponFromText";
import { themes } from "@/data/themes";

describe("weaponTypeFromText", () => {
  it.each([
    ["Spaghetti Lasso", "boomerang"],
    ["Boomerang Blade", "boomerang"],
    ["Stone Machete", "wave"],
    ["frying pans", "wave"],
    ["Photon Blaster", "fireball"],
    ["String Cheese", "fireball"],
    ["Battery Cannon", "fireball"],
  ])("%s is a %s", (text, type) => expect(weaponTypeFromText(text)).toBe(type));

  it("gives every theme more than one kind of weapon to discover", () => {
    for (const theme of themes) {
      const suggestions = theme.blanks.find((b) => b.id === "heroWeapon")?.suggestions ?? [];
      expect(new Set(suggestions.map(weaponTypeFromText)).size, theme.id).toBeGreaterThan(1);
    }
  });
});
