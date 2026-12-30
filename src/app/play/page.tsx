"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { PlayScreen } from "@/components/game/PlayScreen";
import type { GameSession } from "@/game/session";
import { buildSession } from "@/lib/buildSession";
import { loadGame } from "@/lib/games";

type Loaded = { id: string; session: GameSession | null };

export default function PlayPage() {
  return (
    <Suspense>
      <Player />
    </Suspense>
  );
}

function Player() {
  const id = useSearchParams().get("game") ?? "";
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    let current = true;
    loadGame(id)
      .then((game) => (game ? buildSession(game) : null))
      .catch(() => null)
      .then((session) => current && setLoaded({ id, session }));
    return () => {
      current = false;
    };
  }, [id]);

  if (loaded?.id !== id) {
    return <main className="play hud-text items-center justify-center text-2xl">Loading the cartridge</main>;
  }
  if (!loaded.session) {
    return (
      <main className="mx-auto max-w-2xl px-6 py-20">
        <h1 className="text-4xl">That game isn&rsquo;t on this device</h1>
        <p className="mt-4">
          Games are saved in the browser that made them. Pick another from the shelf, or make a new one.
        </p>
        <Link href="/" className="button mt-8">
          Go to the shelf
        </Link>
      </main>
    );
  }
  return <PlayScreen key={id} session={loaded.session} gameId={id} />;
}
