import { NextResponse } from "next/server";
import { getThemeById } from "@/data/themes";
import { getOpenAIClient } from "@/lib/server/openai";
import { STORY_MODEL } from "@/lib/server/models";
import { buildStoryRequest, readStory, storySchema } from "@/lib/server/storyPrompt";
import { cleanEntries, cleanStory, findFlaggedFields } from "@/lib/server/entries";
import { signStory } from "@/lib/server/ticket";
import { checkLimits } from "@/lib/server/rateLimit";
import { describeUpstreamError, fail } from "@/lib/server/errors";

export const maxDuration = 60;

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const theme = getThemeById(body?.themeId);
  if (!theme) return fail(400, "Pick a theme first.");
  const entries = cleanEntries(theme, body.entries);
  if (!entries) return fail(400, "Fill in every blank first.");

  const limited = checkLimits(request, "story");
  if (limited) return fail(429, limited.message);

  try {
    const flaggedFields = await findFlaggedFields(entries);
    if (flaggedFields.length > 0) {
      return fail(422, "Some of those words aren't allowed. Swap them and try again.", { flaggedFields });
    }

    const storyRequest = {
      model: STORY_MODEL,
      ...buildStoryRequest(theme, entries),
      reasoning: { effort: "low" as const },
      // A finished story uses about 2,000. A low limit cuts off one that has started repeating itself.
      max_output_tokens: 3500,
      text: {
        format: {
          type: "json_schema" as const,
          name: "game_story",
          strict: true,
          schema: storySchema(theme.levelCount),
        },
      },
    };
    let story = null;
    for (let attempt = 1; attempt <= 2 && !story; attempt++) {
      const response = await getOpenAIClient().responses.create(storyRequest);
      story = cleanStory(readStory(response.output_text), theme.levelCount);
      if (!story) console.error(`Story attempt ${attempt} was unreadable:`, response.status, response.incomplete_details);
    }
    if (!story) return fail(502, "The story came back garbled. Try again.");
    return NextResponse.json({ story, ticket: signStory(theme.id, entries, story) });
  } catch (error) {
    const { status, message } = describeUpstreamError(error);
    return fail(status, message);
  }
}
