/**
 * Model choices live here so a retirement is a one-line change.
 * Check https://developers.openai.com/api/docs/deprecations before picking a new one.
 */
export const STORY_MODEL = process.env.STORY_MODEL || "gpt-6-luna";
export const IMAGE_MODEL = process.env.IMAGE_MODEL || "gpt-image-2.5-flare";
export const MODERATION_MODEL = "omni-moderation-latest";

export type ImageQuality = "low" | "medium" | "high";

const QUALITIES: ImageQuality[] = ["low", "medium", "high"];

function quality(value: string | undefined, fallback: ImageQuality): ImageQuality {
  return QUALITIES.includes(value as ImageQuality) ? (value as ImageQuality) : fallback;
}

export const HERO_QUALITY = quality(process.env.HERO_QUALITY, "low");
export const CAST_QUALITY = quality(process.env.CAST_QUALITY, "low");
export const WORLD_QUALITY = quality(process.env.WORLD_QUALITY, "low");
