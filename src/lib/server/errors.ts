import { NextResponse } from "next/server";

export function fail(status: number, message: string, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

/** Turns an OpenAI SDK error into something a player can act on. Details go to the log only. */
export function describeUpstreamError(error: unknown): { status: number; message: string } {
  const status = (error as { status?: number } | null)?.status;
  console.error("OpenAI request failed:", status ?? "", (error as Error | null)?.message ?? error);
  if ((error as Error | null)?.message?.includes("OPENAI_API_KEY")) {
    return { status: 503, message: "This server has no OpenAI key yet. Add OPENAI_API_KEY to .env.local." };
  }
  if (status === 401 || status === 403) {
    return { status: 502, message: "OpenAI rejected this server's key. Check the key and its model access." };
  }
  if (status === 404) {
    return { status: 502, message: "The AI model this server asks for isn't available. Check the model names." };
  }
  if (status === 429) {
    return { status: 429, message: "The AI is busy or out of credit. Wait a minute, then try again." };
  }
  if (status === 400) {
    return { status: 422, message: "The AI turned down that combination of words. Change a few and try again." };
  }
  return { status: 502, message: "The AI didn't answer. Try again." };
}
