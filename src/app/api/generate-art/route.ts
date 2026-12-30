import { NextResponse } from "next/server";
import type { ImageGenerateParamsNonStreaming } from "openai/resources/images";
import { getThemeById } from "@/data/themes";
import { getOpenAIClient } from "@/lib/server/openai";
import { CAST_QUALITY, HERO_QUALITY, IMAGE_MODEL, WORLD_QUALITY } from "@/lib/server/models";
import { buildCastPrompt, buildHeroPrompt, buildWorldPrompt } from "@/lib/server/artPrompts";
import { cleanEntries, cleanStory } from "@/lib/server/entries";
import { isSigned } from "@/lib/server/ticket";
import { checkLimits } from "@/lib/server/rateLimit";
import { describeUpstreamError, fail } from "@/lib/server/errors";

export const maxDuration = 180;

/** Draws one of the three art sheets. The prompt is always built here, never sent by the browser. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const theme = getThemeById(body?.themeId);
  const sheet = body?.sheet;
  if (!theme || !["hero", "cast", "world"].includes(sheet)) return fail(400, "Unknown art request.");
  const entries = cleanEntries(theme, body.entries);
  const story = cleanStory(body.story, theme.levelCount);
  if (!entries || !story) return fail(400, "The story is missing. Start again from the form.");

  try {
    // The words were checked when the story was written, so only draw a story written here.
    if (!isSigned(body.ticket, theme.id, entries, body.story)) {
      return fail(403, "That story can't be drawn. Start again from the form.");
    }
  } catch (error) {
    const { status, message } = describeUpstreamError(error);
    return fail(status, message);
  }

  // Three sheets per game, plus room for one retry of each.
  const limited = checkLimits(request, "art", 6);
  if (limited) return fail(429, limited.message);

  const params: ImageGenerateParamsNonStreaming =
    sheet !== "world"
      ? {
          model: IMAGE_MODEL,
          prompt: sheet === "hero" ? buildHeroPrompt(theme, story, entries) : buildCastPrompt(theme, story, entries),
          size: "1536x1024",
          quality: sheet === "hero" ? HERO_QUALITY : CAST_QUALITY,
          background: "transparent",
          output_format: "png",
        }
      : {
          model: IMAGE_MODEL,
          prompt: buildWorldPrompt(theme, story),
          size: "1024x1536",
          quality: WORLD_QUALITY,
          background: "opaque",
          output_format: "webp",
          output_compression: 85,
        };

  try {
    const response = await getOpenAIClient().images.generate(params);
    const image = response.data?.[0]?.b64_json;
    if (!image) return fail(502, "The art came back empty. Try again.");
    const mime = sheet !== "world" ? "image/png" : "image/webp";
    return NextResponse.json({ image: `data:${mime};base64,${image}`, usage: response.usage ?? null });
  } catch (error) {
    const { status, message } = describeUpstreamError(error);
    return fail(status, message);
  }
}
