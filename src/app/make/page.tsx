"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Cartridge } from "@/components/Cartridge";
import { getThemeById } from "@/data/themes";
import { drawCover, sliceCast, sliceHero, sliceWorld, type SpriteImages } from "@/lib/art/sliceSheets";
import { saveGame, type SavedGame } from "@/lib/games";
import { useDraft } from "@/stores/gameStore";
import type { StoryData } from "@/types/story";

type Sheet = "hero" | "cast" | "world";
type Step = "story" | Sheet;
type Status = "waiting" | "working" | "done" | "failed";

const STEPS: { id: Step; doing: string; done: string }[] = [
  { id: "story", doing: "Writing the story and designing the levels", done: "Story written, levels designed" },
  { id: "hero", doing: "Animating your hero", done: "Hero animated" },
  { id: "cast", doing: "Drawing friends and villains", done: "Friends and villains drawn" },
  { id: "world", doing: "Painting three worlds", done: "Worlds painted" },
];
const PARADE = [
  "hero-run-0",
  "sidekick-1",
  "walker-0",
  "flyer-0",
  "hopper-0",
  "boss-charger",
  "boss-orbiter",
  "boss-overlord",
];

class RequestError extends Error {
  constructor(
    message: string,
    readonly flaggedFields: string[] = [],
  ) {
    super(message);
  }
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => {
    throw new RequestError("Couldn't reach the server. Check your connection and try again.");
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new RequestError(result.error ?? "Something went wrong. Try again.", result.flaggedFields);
  return result as T;
}

export default function MakePage() {
  const router = useRouter();
  const draft = useDraft();
  const theme = draft.themeId ? getThemeById(draft.themeId) : undefined;
  const [status, setStatus] = useState<Record<Step, Status>>({
    story: "waiting",
    hero: "waiting",
    cast: "waiting",
    world: "waiting",
  });
  const [errors, setErrors] = useState<Partial<Record<Step, string>>>({});
  const [story, setStory] = useState<StoryData | null>(null);
  const [cover, setCover] = useState<string | null>(null);
  const [parade, setParade] = useState<{ src: string; width: number }[]>([]);
  const [saveProblem, setSaveProblem] = useState(false);
  const [gameId, setGameId] = useState<string | null>(null);

  const started = useRef(false);
  const game = useRef<SavedGame | null>(null);
  const ticket = useRef("");
  const pieces = useRef<{ sprites: SpriteImages | null; backdrop: HTMLCanvasElement | null }>({
    sprites: null,
    backdrop: null,
  });

  const mark = (step: Step, next: Status, error?: string) => {
    setStatus((s) => ({ ...s, [step]: next }));
    setErrors((e) => ({ ...e, [step]: error }));
  };

  /** Saves after each piece, so closing the tab midway doesn't lose what's been paid for. */
  const keep = useCallback(async (changes: Partial<SavedGame>) => {
    if (!game.current) return;
    game.current = { ...game.current, ...changes };
    try {
      await saveGame(game.current);
      setSaveProblem(false);
    } catch {
      setSaveProblem(true);
    }
  }, []);

  const makeSheet = useCallback(
    async (sheet: Sheet) => {
      const current = game.current;
      if (!current) return;
      mark(sheet, "working");
      try {
        const { themeId, entries, story } = current;
        const { image } = await post<{ image: string }>("/api/generate-art", { themeId, entries, story, sheet, ticket: ticket.current });
        if (sheet !== "world") {
          const cut = await (sheet === "hero" ? sliceHero : sliceCast)(image);
          const sprites = { ...pieces.current.sprites, ...cut };
          pieces.current.sprites = sprites;
          setParade(
            PARADE.filter((key) => sprites[key]).map((key) => ({
              src: sprites[key].toDataURL(),
              width: sprites[key].width / 2,
            })),
          );
        } else {
          pieces.current.backdrop = (await sliceWorld(image, story.chapters.length))[0];
        }
        const label = drawCover(pieces.current.sprites, pieces.current.backdrop);
        setCover(label);
        await keep({ [sheet]: image, cover: label });
        mark(sheet, "done");
      } catch (error) {
        mark(sheet, "failed", error instanceof Error ? error.message : undefined);
      }
    },
    [keep],
  );

  const start = useCallback(async () => {
    const { themeId, entries, markStarted, sendBack } = useDraft.getState();
    if (!themeId) return;
    markStarted();
    mark("story", "working");
    try {
      const written = await post<{ story: StoryData; ticket: string }>("/api/generate-story", { themeId, entries });
      const { story } = written;
      ticket.current = written.ticket;
      const id = crypto.randomUUID();
      game.current = { id, createdAt: Date.now(), themeId, entries, story, hero: null, cast: null, world: null, cover: null };
      setStory(story);
      setGameId(id);
      await keep({});
      mark("story", "done");
      await Promise.all([makeSheet("hero"), makeSheet("cast"), makeSheet("world")]);
    } catch (error) {
      if (error instanceof RequestError && error.flaggedFields.length > 0) {
        sendBack(error.flaggedFields);
        router.replace("/create");
        return;
      }
      mark("story", "failed", error instanceof Error ? error.message : undefined);
    }
  }, [keep, makeSheet, router]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const { themeId, shouldStart } = useDraft.getState();
    if (!themeId) router.replace("/create");
    // Making the game is an outside request, and this page exists to run it.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    else if (shouldStart) void start();
  }, [router, start]);

  if (!theme) return null;

  const settled = (step: Step) => status[step] === "done" || status[step] === "failed";
  const finished = status.story === "done" && settled("hero") && settled("cast") && settled("world");
  const artFailed = status.hero === "failed" || status.cast === "failed" || status.world === "failed";
  const idle = STEPS.every((s) => status[s.id] === "waiting");

  return (
    <main
      className="on-dark flex min-h-dvh flex-col justify-between overflow-hidden px-6 pt-10 text-white sm:pt-16"
      style={{ background: theme.color }}
    >
      <div className="mx-auto grid w-full max-w-4xl items-center gap-10 sm:grid-cols-[18rem_1fr] sm:gap-16">
        <div className="mx-auto w-52 sm:w-full">
          <Cartridge
            themeId={theme.id}
            title={story?.title ?? `${draft.entries.heroName} vs ${draft.entries.villainName}`}
            cover={cover}
            blank={!cover}
          />
        </div>

        <div>
          <h1 className="text-[clamp(1.7rem,4vw,2.8rem)]" aria-live="polite">
            {finished ? "Your game is ready" : idle ? "Ready when you are" : "Making your game"}
          </h1>
          {!finished && !idle && <p className="mt-3">This usually takes about half a minute.</p>}

          <ul className="mt-6 space-y-3 text-lg">
            {STEPS.map((step) => (
              <li key={step.id} className="flex items-start gap-3">
                <StepMark status={status[step.id]} />
                <span className={status[step.id] === "waiting" ? "opacity-70" : ""}>
                  {status[step.id] === "done" ? step.done : step.doing}
                  {step.id === "story" && story && (
                    <span className="block text-base opacity-85">{story.chapters.map((c) => c.title).join(", ")}</span>
                  )}
                  {status[step.id] === "failed" && (
                    <span className="mt-1 block text-base">
                      {errors[step.id]}{" "}
                      <button
                        type="button"
                        className="link"
                        onClick={() => (step.id === "story" ? start() : makeSheet(step.id as Sheet))}
                      >
                        Try again
                      </button>
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-8 min-h-14">
            {idle && (
              <button type="button" className="button bg-sun text-ink" onClick={start}>
                Make this game
              </button>
            )}
            {finished && saveProblem && (
              <button type="button" className="button bg-sun text-ink" onClick={() => keep({})}>
                Save again
              </button>
            )}
            {finished && !saveProblem && (
              <Link href={`/play?game=${gameId}`} className="button drop-in bg-sun text-ink">
                {artFailed ? "Play with stand-in art" : "Play"}
              </Link>
            )}
            {status.story === "failed" && (
              <Link href="/create" className="link" onClick={() => draft.sendBack()}>
                Change the words
              </Link>
            )}
          </div>
          {saveProblem && (
            <p role="alert" className="mt-4 rounded-lg bg-paper px-4 py-3 text-ink">
              This browser couldn&rsquo;t save the game, so it can&rsquo;t be played yet. Free up some space, then
              save again. Keep this page open, or the game will be lost.
            </p>
          )}
        </div>
      </div>

      <div
        className="mx-auto mt-12 flex h-40 w-full max-w-5xl items-end justify-center gap-5 sm:gap-9"
        aria-hidden="true"
      >
        {parade.map(({ src, width }, i) => (
          <span key={i} className="drop-in" style={{ animationDelay: `${i * 110}ms` }}>
            <img src={src} alt="" width={width} className="bob h-auto" style={{ animationDelay: `${-i * 170}ms` }} />
          </span>
        ))}
      </div>
    </main>
  );
}

function StepMark({ status }: { status: Status }) {
  const look: Record<Status, string> = {
    waiting: "border-2 border-white/60",
    working: "bg-sun bob",
    done: "bg-white",
    failed: "bg-tomato border-2 border-white",
  };
  return (
    <span className={`mt-1 grid size-5 shrink-0 place-items-center rounded-full ${look[status]}`} aria-hidden="true">
      {status === "done" && (
        <svg viewBox="0 0 12 12" className="size-3 fill-none stroke-ink stroke-[2.4]">
          <path d="M2 6.5 5 9l5-6" />
        </svg>
      )}
    </span>
  );
}
