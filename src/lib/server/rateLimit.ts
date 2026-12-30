/**
 * In-memory rate limiting for the routes that spend money.
 *
 * Counts live in one server process. That covers a single host. If this runs on several
 * instances or on serverless, move the counts to a shared store such as Redis.
 */

export interface Limit {
  max: number;
  windowMs: number;
}

export class RateLimiter {
  private hits = new Map<string, { times: number[]; windowMs: number }>();

  constructor(private readonly now: () => number = Date.now) {}

  /** Records a hit and reports whether it was allowed. */
  take(key: string, limit: Limit): { ok: boolean; retryAfterSeconds: number } {
    const now = this.now();
    const recent = (this.hits.get(key)?.times ?? []).filter((t) => now - t < limit.windowMs);
    this.hits.set(key, { times: recent, windowMs: limit.windowMs });
    if (recent.length >= limit.max) {
      // With a limit of zero there is no first hit to wait for.
      const since = recent[0] ?? now;
      return { ok: false, retryAfterSeconds: Math.ceil((since + limit.windowMs - now) / 1000) };
    }
    recent.push(now);
    if (this.hits.size > 5000) this.prune(now);
    return { ok: true, retryAfterSeconds: 0 };
  }

  private prune(now: number): void {
    for (const [key, { times, windowMs }] of this.hits) {
      if (times.every((t) => now - t >= windowMs)) this.hits.delete(key);
    }
  }
}

const HOUR = 60 * 60 * 1000;
const perHour = readLimit(process.env.MAX_GAMES_PER_HOUR, 12);
const perDay = readLimit(process.env.MAX_GAMES_PER_DAY, 150);

const limiter = new RateLimiter();

/** Zero is a real limit, which pauses new games. Only a missing or unreadable one gets the default. */
export function readLimit(value: string | undefined, fallback: number): number {
  const limit = value?.trim() ? Number(value) : NaN;
  return Number.isFinite(limit) && limit >= 0 ? limit : fallback;
}

/**
 * Visitors can write anything in this header, so it's ignored unless a proxy is in front.
 * Even then, only the last address counts, because that's the one the proxy added.
 */
export function clientAddress(request: Request, behindProxy = process.env.BEHIND_PROXY === "true"): string {
  if (!behindProxy) return "everyone";
  return request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "unknown";
}

/** Returns an error message if this caller, or everyone together, is over the limit. */
export function checkLimits(
  request: Request,
  route: string,
  callsPerGame = 1,
): { message: string; retryAfterSeconds: number } | null {
  const mine = limiter.take(`${route}:${clientAddress(request)}`, {
    max: perHour * callsPerGame,
    windowMs: HOUR,
  });
  if (!mine.ok) {
    const minutes = Math.max(1, Math.ceil(mine.retryAfterSeconds / 60));
    return {
      message: `You've made a lot of games this hour. Try again in ${minutes} min, or replay a saved one.`,
      retryAfterSeconds: mine.retryAfterSeconds,
    };
  }
  const everyone = limiter.take(`${route}:*`, { max: perDay * callsPerGame, windowMs: 24 * HOUR });
  if (!everyone.ok) {
    return {
      message: "Today's limit for new games has been reached. Saved games still work.",
      retryAfterSeconds: everyone.retryAfterSeconds,
    };
  }
  return null;
}
