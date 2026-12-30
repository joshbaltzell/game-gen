import Link from "next/link";
import type { ReactNode } from "react";
import { YourWords } from "@/components/YourWords";
import type { GameSession, LevelResult } from "@/game/session";
import type { Progress } from "@/lib/progress";
import { ReadAloud } from "@/components/ReadAloud";
import type { Twist } from "@/types/design";
import { POWER_SIGNS, powerHelp, type GamePower } from "@/types/powers";
import { Controls } from "./PlayScreen";
import { WorldMap } from "./WorldMap";

/** A page laid over the game. Optional scenery fills the space around it. */
export function Card({ title, scene, children }: { title: string; scene?: string | null; children: ReactNode }) {
  return (
    <div
      className="absolute inset-0 z-10 grid touch-auto select-text overflow-y-auto bg-ink/70 bg-cover bg-center p-4 sm:p-8"
      style={scene ? { backgroundImage: `url("${scene}")` } : undefined}
    >
      <section
        role="dialog"
        aria-label={title}
        className="drop-in m-auto w-full max-w-2xl rounded-lg bg-paper p-6 text-ink sm:p-9 [&_:focus-visible]:outline-grape"
      >
        <h1 className="text-[clamp(1.6rem,4vw,2.5rem)]">{title}</h1>
        <div className="mt-4">{children}</div>
      </section>
    </div>
  );
}

function Stars({ count, size = "size-9" }: { count: number; size?: string }) {
  return (
    <span className="inline-flex gap-1" role="img" aria-label={`${count} of 3 stars`}>
      {[0, 1, 2].map((i) => (
        <svg key={i} viewBox="0 0 24 24" className={`${size} stroke-ink ${i < count ? "fill-sun" : "fill-shell"}`}>
          <path
            strokeWidth="1.6"
            strokeLinejoin="round"
            d="m12 2 3 6.6 7 .8-5.200 4.800 1.400 7L12 17.700 5.800 21.200l1.400-7L2 9.400l7-.8z"
          />
        </svg>
      ))}
    </span>
  );
}

const TWIST_NOTES: Record<Exclude<Twist, "none">, string> = {
  low_gravity: "Gravity is weak here, so jumps go high.",
  windy: "Strong gusts blow in from ahead.",
  slippery: "The ground is slippery.",
  dark: "It's dark, so stay sharp.",
  bouncy: "The ground is bouncy.",
};

const PowerHelp = ({ id }: { id: GamePower["id"] }) => <>{powerHelp(id)}.</>;

interface ChapterCardProps {
  session: GameSession;
  chapter: number;
  scene?: string;
  /** Every chapter's backdrop, for the map. */
  scenes: string[];
  hero: string | null;
  boss: string | null;
  power?: GamePower;
  powerPicture: string | null;
  stars: number[];
  onStart: () => void;
  onJumpTo: (chapter: number) => void;
}

export function ChapterCard({ session, chapter, scene, scenes, hero, boss, power, powerPicture, stars, onStart, onJumpTo }: ChapterCardProps) {
  const chapters = session.story?.chapters ?? [];
  const now = chapters[chapter];
  const design = session.story?.design?.chapters[chapter];
  return (
    <Card title={now?.title ?? `Chapter ${chapter + 1}`} scene={scene}>
      <WorldMap
        stops={chapters.map((c, i) => ({ title: c.title, scene: scenes[i] }))}
        current={chapter}
        stars={stars}
        hero={hero}
        onPick={onJumpTo}
      />
      <div className="flex items-end gap-5">
        <p className="flex-1">
          <YourWords text={now?.narrative ?? ""} entries={session.entries} />
        </p>
        {boss && (
          <img
            src={boss}
            alt={now?.bossName ?? "Boss"}
            className="hidden max-h-44 w-36 -scale-x-100 object-contain sm:block"
          />
        )}
      </div>
      {now?.objective && <p className="mt-4 font-bold">{now.objective}</p>}
      {design && (
        <p className="mt-2">
          Watch for {design.enemyName}, and don&rsquo;t fall in the {design.liquidName}.
          {design.twist !== "none" && <strong> {TWIST_NOTES[design.twist]}</strong>}
        </p>
      )}
      {power && (
        <div className="mt-4 flex items-center gap-4">
          <span className="grid size-14 shrink-0 place-items-center text-4xl" aria-hidden="true">
            {powerPicture ? <img src={powerPicture} alt="" className="bob size-14 object-contain" /> : POWER_SIGNS[power.id]}
          </span>
          <p>
            New superpower: <strong>{power.name}</strong>. <PowerHelp id={power.id} /> Use it beside a crystal to break it open.
          </p>
        </div>
      )}
      {chapter === 0 && (
        <div className="mt-5">
          <Controls sidekick={session.entries.sidekick} weapon={session.entries.heroWeapon} power={power} />
        </div>
      )}
      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-4">
        <button type="button" className="button" autoFocus onClick={onStart}>
          Start chapter {chapter + 1}
        </button>
        <ReadAloud key={chapter} text={`${now?.title}. ${now?.narrative} ${now?.objective}`} />
      </div>
    </Card>
  );
}

function clock(ms: number): string {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

interface ClearCardProps {
  result: LevelResult;
  coinName?: string;
  hero: string | null;
  onNext: () => void;
  onReplay: () => void;
}

export function ClearCard({ result, coinName, hero, onNext, onReplay }: ClearCardProps) {
  const enough = result.coins / Math.max(1, result.totalCoins) >= 0.8;
  const goals: [boolean, string][] = [
    [true, "Beat the boss"],
    [enough, `Find 80% of the ${coinName ?? "coins"} (${result.coins} of ${result.totalCoins})`],
    [result.heartsLost <= 1, `Lose no more than 1 heart (lost ${result.heartsLost})`],
  ];
  return (
    <Card title={`Chapter ${result.chapter + 1} complete`}>
      <div className="flex items-center justify-between gap-6">
        <div>
          <Stars count={result.stars} />
          <ul className="mt-4 space-y-1">
            {goals.map(([met, text]) => (
              <li key={text} className={met ? "font-bold" : ""}>
                {met ? "Done: " : "Not yet: "}
                {text}
              </li>
            ))}
          </ul>
          <p className="mt-4">
            Score <strong>{result.score.toLocaleString("en-US")}</strong>, time{" "}
            <strong>{clock(result.elapsedMs)}</strong>
          </p>
        </div>
        {hero && <img src={hero} alt="" className="bob hidden max-h-40 sm:block" />}
      </div>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" className="button" autoFocus onClick={onNext}>
          Continue
        </button>
        <button type="button" className="button button-plain" onClick={onReplay}>
          Replay chapter
        </button>
      </div>
    </Card>
  );
}

interface DownCardProps {
  fromCheckpoint: boolean;
  heroName?: string;
  onRetry: () => void;
}

export function DownCard({ fromCheckpoint, heroName, onRetry }: DownCardProps) {
  return (
    <Card title="Out of hearts">
      <p>
        {fromCheckpoint
          ? `${heroName ?? "Your hero"} goes back to the last flag, with full hearts.`
          : `${heroName ?? "Your hero"} goes back to the start of the chapter, with full hearts.`}
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-6">
        <button type="button" className="button" autoFocus onClick={onRetry}>
          Try again
        </button>
        <Link href="/" className="link">
          Leave the game
        </Link>
      </div>
    </Card>
  );
}

interface EndingCardProps {
  session: GameSession;
  score: number;
  progress: Progress;
  scene?: string;
  heroes: (string | null)[];
  onReplay: () => void;
}

export function EndingCard({ session, score, progress, scene, heroes, onReplay }: EndingCardProps) {
  return (
    <Card title="The end" scene={scene}>
      <p>
        <YourWords text={session.story?.epilogue ?? "You did it."} entries={session.entries} />
      </p>
      <div className="mt-5 flex items-end gap-6">
        <p className="flex-1">
          Final score <strong className="font-pixel text-2xl">{score.toLocaleString("en-US")}</strong>
          <span className="mt-2 flex flex-wrap flex-col gap-1">
            {progress.stars.map((stars, i) => (
              <span key={i} className="flex items-center gap-2 whitespace-nowrap">
                Chapter {i + 1} <Stars count={stars} size="size-6" />
              </span>
            ))}
          </span>
        </p>
        {heroes.map((src, i) => src && <img key={i} src={src} alt="" className="bob max-h-28" />)}
      </div>
      <div className="mt-7 flex flex-wrap gap-3">
        <Link href="/create" className="button">
          Make another game
        </Link>
        <button type="button" className="button button-plain" onClick={onReplay}>
          Play again
        </button>
        <Link href="/" className="button button-plain">
          Back to the shelf
        </Link>
      </div>
    </Card>
  );
}
