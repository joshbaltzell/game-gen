"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Cartridge } from "./Cartridge";
import { deleteGame, listGames, SAMPLES, type GameSummary } from "@/lib/games";
import { clearProgress } from "@/lib/progress";

const samples: GameSummary[] = SAMPLES.map(({ story, ...game }) => ({ ...game, title: story.title }));

function Row({ games, onDelete }: { games: GameSummary[]; onDelete?: (game: GameSummary) => void }) {
  return (
    <ul className="mt-6 grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
      {games.map((game) => (
        <li key={game.id}>
          <Link href={`/play?game=${game.id}`} className="block transition-transform duration-150 hover:-translate-y-2">
            <Cartridge themeId={game.themeId} title={game.title} cover={game.cover} />
          </Link>
          {onDelete && (
            <button type="button" className="link mt-4 text-sm" onClick={() => onDelete(game)}>
              Delete<span className="sr-only"> {game.title}</span>
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

export function Shelf() {
  const [saved, setSaved] = useState<GameSummary[]>([]);
  const [deleting, setDeleting] = useState<GameSummary | null>(null);

  useEffect(() => {
    // Without storage, such as in some private windows, the shelf just shows the samples.
    listGames().then(setSaved, () => {});
  }, []);

  const confirmDelete = async () => {
    if (!deleting) return;
    await deleteGame(deleting.id);
    clearProgress(deleting.id);
    setSaved((games) => games.filter((g) => g.id !== deleting.id));
    setDeleting(null);
  };

  return (
    <section className="on-dark bg-ink px-6 pb-20 pt-12 text-white">
      <div className="mx-auto max-w-6xl space-y-14">
        {saved.length > 0 && (
          <div>
            <h2 className="text-2xl">Your games</h2>
            <Row games={saved} onDelete={setDeleting} />
          </div>
        )}
        <div>
          <h2 className="text-2xl">Play one now</h2>
          <p className="mt-2 max-w-[38rem] text-white/80">
            These came from the same form you&rsquo;ll fill in. They&rsquo;re ready to go.
          </p>
          <Row games={samples} />
        </div>
      </div>
      {deleting && (
        <div
          role="alertdialog"
          aria-label={`Delete ${deleting.title}?`}
          className="fixed inset-x-4 bottom-6 z-10 mx-auto flex max-w-xl flex-wrap items-center justify-between gap-4 rounded-2xl bg-paper p-5 text-ink"
        >
          <p>
            Delete <strong>{deleting.title}</strong>? You can&rsquo;t get it back.
          </p>
          <span className="flex gap-3">
            <button type="button" className="button button-plain" autoFocus onClick={() => setDeleting(null)}>
              Keep it
            </button>
            <button type="button" className="button bg-tomato" onClick={confirmDelete}>
              Delete
            </button>
          </span>
        </div>
      )}
    </section>
  );
}
