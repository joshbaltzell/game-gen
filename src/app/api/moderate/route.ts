import { NextResponse } from "next/server";
import { getThemeById } from "@/data/themes";
import { cleanEntries, findFlaggedFields } from "@/lib/server/entries";
import { checkLimits } from "@/lib/server/rateLimit";
import { describeUpstreamError, fail } from "@/lib/server/errors";

/** Checks the words before the form moves on. The story route checks them again. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const theme = getThemeById(body?.themeId);
  const entries = theme && cleanEntries(theme, body.entries);
  if (!entries) return fail(400, "Fill in every blank first.");

  const limited = checkLimits(request, "moderate", 5);
  if (limited) return fail(429, limited.message);

  try {
    return NextResponse.json({ flaggedFields: await findFlaggedFields(entries) });
  } catch (error) {
    const { status, message } = describeUpstreamError(error);
    return fail(status, message);
  }
}
