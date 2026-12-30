import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Proves that a story came from this server. The art route draws whatever the story describes,
 * so without this anyone could send it their own text and skip the word checks.
 *
 * The signing key comes from the API key, so tickets survive a restart and need no extra setup.
 */
export function signStory(
  themeId: string,
  entries: Record<string, string>,
  story: unknown,
  secret = process.env.OPENAI_API_KEY ?? "",
): string {
  if (!secret) throw new Error("OPENAI_API_KEY environment variable is not set");
  return createHmac("sha256", `story-ticket:${secret}`).update(JSON.stringify([themeId, entries, story])).digest("hex");
}

export function isSigned(
  ticket: unknown,
  themeId: string,
  entries: Record<string, string>,
  story: unknown,
  secret?: string,
): boolean {
  if (typeof ticket !== "string") return false;
  const expected = Buffer.from(signStory(themeId, entries, story, secret));
  const given = Buffer.from(ticket);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
