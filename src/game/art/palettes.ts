export type TileStyle = "grass" | "metal" | "sand" | "brick";

export interface TilePalette {
  style: TileStyle;
  /** Lit top edge. */
  top: string;
  topLight: string;
  body: string;
  bodyDark: string;
  bodyLight: string;
  outline: string;
  /** Tint laid over the backdrop so the action stands out from it. */
  haze: string;
}

const p = (
  style: TileStyle,
  top: string,
  topLight: string,
  body: string,
  bodyDark: string,
  bodyLight: string,
  outline: string,
  haze: string,
): TilePalette => ({ style, top, topLight, body, bodyDark, bodyLight, outline, haze });

/** One palette per theme and chapter. Chapters get darker as the story does. */
const PALETTES: Record<string, TilePalette[]> = {
  space: [
    p("metal", "#8fe3ff", "#e2faff", "#5a6b9c", "#3d4a75", "#7d90c4", "#1a1f42", "#2b3a7a"),
    p("metal", "#ffb45c", "#ffe6b8", "#6a5486", "#473661", "#8d74ad", "#21153a", "#3c2560"),
    p("metal", "#ff6f91", "#ffc4d1", "#4a4468", "#2f2a49", "#6b6391", "#150f2b", "#25153f"),
  ],
  fantasy: [
    p("grass", "#79d94c", "#c8f58a", "#9a6a42", "#744a2b", "#bd8a5a", "#33200f", "#a9d8e8"),
    p("grass", "#4fae72", "#9be3a4", "#6b5a4d", "#4b3d34", "#8d7a69", "#221812", "#3f5a5c"),
    p("brick", "#c3a6ff", "#ece0ff", "#6a6488", "#474263", "#8d86ad", "#1c1833", "#2c2250"),
  ],
  underwater: [
    p("sand", "#ffe08a", "#fff6cf", "#d59a5b", "#ab733d", "#efbd80", "#4a2a12", "#8fdcec"),
    p("sand", "#ff9ec2", "#ffdbe8", "#8a6a9c", "#644a76", "#ab8abd", "#2a1a3a", "#1f5f86"),
    p("brick", "#6ff0cf", "#d3fff2", "#3f6a86", "#294b63", "#5b8caa", "#0c2233", "#0b2b4a"),
  ],
  jungle: [
    p("grass", "#8fdc3f", "#dcf78c", "#a06a3a", "#784a24", "#c48c55", "#351d0b", "#cfe6b0"),
    p("grass", "#b9b13c", "#eee68b", "#7a5a3c", "#573d26", "#9c7a55", "#291808", "#6b5a3a"),
    p("brick", "#59d9a0", "#c2ffe0", "#5d7566", "#3f5448", "#7f9a89", "#14231b", "#173a3a"),
  ],
};

export function paletteFor(themeId: string, chapter: number): TilePalette {
  const set = PALETTES[themeId] ?? PALETTES.fantasy;
  return set[Math.min(chapter, set.length - 1)];
}
