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
  private hits = new Map<string, number[]>();

  constructor(private readonly now: () => number = Date.now) {}

  /** Records a hit and reports whether it was allowed. */
  take(key: string, limit: Limit): { ok: boolean; retryAfterSeconds: number } {
    const now = this.now();
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < limit.windowMs);
    if (recent.length >= limit.max) {
      this.hits.set(key, recent);
      return { ok: false, retryAfterSeconds: Math.ceil((recent[0] + limit.windowMs - now) / 1000) };
    }
    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 5000) this.prune(now, limit.windowMs);
    return { ok: true, retryAfterSeconds: 0 };
  }

  private prune(now: number, windowMs: number): void {
    for (const [key, times] of this.hits) {
      if (times.every((t) => now - t >= windowMs)) this.hits.delete(key);
    }
  }
}

const HOUR = 60 * 60 * 1000;
const perHour = Number(process.env.MAX_GAMES_PER_HOUR) || 12;
const perDay = Number(process.env.MAX_GAMES_PER_DAY) || 150;

const limiter = new RateLimiter();

function clientAddress(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0].trim() || request.headers.get("x-real-ip") || "local";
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
