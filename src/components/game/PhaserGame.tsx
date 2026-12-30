"use client";

import { useEffect, useRef } from "react";
import { startGame } from "@/game/main";
import type { GameSession } from "@/game/session";

interface PhaserGameProps {
  session: GameSession;
  muted: boolean;
}

/** Hosts the canvas. All other communication goes through the EventBus. */
export default function PhaserGame({ session, muted }: PhaserGameProps) {
  const container = useRef<HTMLDivElement>(null);
  const startMuted = useRef(muted);

  useEffect(() => {
    if (!container.current) return;
    const game = startGame(container.current, session, startMuted.current);
    // Phaser checks the size now and then, and can miss a phone turning.
    const watcher = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (game.isBooted && width > 0 && height > 0) game.scale.setParentSize(width, height);
    });
    watcher.observe(container.current);
    return () => {
      watcher.disconnect();
      game.destroy(true);
    };
  }, [session]);

  return <div ref={container} className="h-full w-full" aria-hidden="true" />;
}
