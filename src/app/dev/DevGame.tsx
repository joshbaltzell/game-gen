"use client";

import { useEffect, useMemo, useState } from "react";
import { PlayScreen } from "@/components/game/PlayScreen";
import type { GameSession, LevelStart } from "@/game/session";
import { buildSession } from "@/lib/buildSession";
import type { FeelId } from "@/types/feel";
import type { PowerId } from "@/types/powers";
import { SAMPLES } from "@/lib/games";

interface DevGameProps {
  sample: string | null;
  chapter: number;
  atBoss: boolean;
  power?: PowerId;
  feel?: FeelId;
  all: boolean;
}

export function DevGame({ sample, chapter, atBoss, power, feel, all }: DevGameProps) {
  const [session, setSession] = useState<GameSession | null>(null);

  useEffect(() => {
    const game = SAMPLES.find((s) => s.id === `sample-${sample}`) ?? SAMPLES[0];
    buildSession(sample ? game : { ...game, cast: null }).then((built) =>
      setSession({ ...built, dev: { power, feel, all } }),
    );
  }, [sample, power, feel, all]);

  const startAt = useMemo<LevelStart>(
    () => ({
      chapter,
      score: 0,
      weapon: null,
      resume: atBoss ? { checkpoint: 2, score: 0, weapon: null, collected: [], opened: [], usedBlocks: [], heartsLost: 0, elapsedMs: 0 } : null,
    }),
    [chapter, atBoss],
  );

  return session && <PlayScreen session={session} gameId="dev" startAt={startAt} />;
}
