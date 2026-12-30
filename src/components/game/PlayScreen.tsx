"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { EventBus, type HudState } from "@/game/EventBus";
import { readProgress, recordChapter, type Progress } from "@/lib/progress";
import type { GameSession, LevelResult, LevelStart, ResumePoint } from "@/game/session";
import { powersFor } from "@/game/powers/gamePowers";
import type { WeaponType } from "@/types/game";
import { powerHelp, type GamePower } from "@/types/powers";
import { Hud } from "./Hud";
import { Card, ChapterCard, ClearCard, DownCard, EndingCard } from "./StoryCards";
import { TouchPads } from "./TouchPads";

const PhaserGame = dynamic(() => import("./PhaserGame"), { ssr: false });

type Screen =
  | { name: "loading" }
  | { name: "chapter"; chapter: number; score: number; weapon: WeaponType | null }
  | { name: "playing"; chapter: number }
  | { name: "clear"; result: LevelResult }
  | { name: "down"; chapter: number; resume: ResumePoint }
  | { name: "ending"; score: number };

/** The first hit always gets the first line, however little health the boss has. */
const quipIndex = (hp: number, maxHp: number, lines: number) =>
  Math.floor(((maxHp - hp - 1) / Math.max(1, maxHp - 1)) * lines);

interface PlayScreenProps {
  session: GameSession;
  gameId: string;
  /** Skips the story and starts here. Used by the developer page. */
  startAt?: LevelStart;
}

export function PlayScreen({ session, gameId, startAt }: PlayScreenProps) {
  const [screen, setScreen] = useState<Screen>({ name: "loading" });
  const [hud, setHud] = useState<HudState | null>(null);
  const [bossHealth, setBossHealth] = useState<{ hp: number; maxHp: number } | null>(null);
  const [bossTalking, setBossTalking] = useState(false);
  const [quip, setQuip] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  /** How the current chapter began, so restarting it keeps the points from earlier ones. */
  const [chapterStart, setChapterStart] = useState<LevelStart | null>(null);
  const [muted, setMuted] = useState(readMuted);
  const [progress, setProgress] = useState<Progress>(() => readProgress(gameId));

  const story = session.story;
  const powers = useMemo(() => powersFor(session), [session]);
  const lastChapter = (story?.chapters.length ?? 3) - 1;
  const playing = screen.name === "playing";
  const chapter = screen.name === "playing" ? screen.chapter : 0;

  const pictures = useMemo(() => {
    const url = (key: string) => session.sprites?.[key]?.toDataURL() ?? null;
    return {
      heart: url("heart"),
      coin: url("collectible"),
      weapon: url("weapon-icon"),
      powers: [0, 1, 2].map((i) => url(`power-${i}`)),
      hero: url("hero-idle-0") ?? url("hero-idle"),
      cheer: url("hero-cheer-1") ?? url("hero-jump"),
      sidekick: url("sidekick-1"),
      bosses: ["boss-charger", "boss-orbiter", "boss-overlord"].map(url),
      scenes: session.backdrops?.map((canvas) => canvas.toDataURL("image/webp", 0.8)) ?? [],
    };
  }, [session]);

  const startLevel = useCallback((start: LevelStart) => {
    setBossTalking(false);
    setNotice(null);
    setBossHealth(null);
    setQuip(null);
    setPaused(false);
    setScreen({ name: "playing", chapter: start.chapter });
    if (!start.resume) setChapterStart(start);
    EventBus.emit("start-level", start);
  }, []);

  useEffect(() => {
    const stops = [
      EventBus.on("ready", () => {
        if (startAt) startLevel(startAt);
        else setScreen({ name: "chapter", chapter: 0, score: 0, weapon: null });
      }),
      EventBus.on("hud", setHud),
      EventBus.on("boss-intro", () => {
        setNotice(null);
        setBossTalking(true);
      }),
      EventBus.on("boss-fight", () => setBossTalking(false)),
      EventBus.on("boss-hit", setBossHealth),
      EventBus.on("checkpoint-reached", () => setNotice("Checkpoint")),
      EventBus.on("power-ready", ({ id, name }) => setNotice(`${name}! ${powerHelp(id)}`)),
      EventBus.on("player-down", (resume) =>
        setScreen((s) => (s.name === "playing" ? { name: "down", chapter: s.chapter, resume } : s)),
      ),
      EventBus.on("level-clear", (result) => {
        setProgress(recordChapter(gameId, result.chapter, result.stars, result.score));
        setScreen({ name: "clear", result });
      }),
    ];
    return () => stops.forEach((stop) => stop());
  }, [gameId, startAt, startLevel]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 900 + notice.length * 45);
    return () => clearTimeout(timer);
  }, [notice]);

  // The lines are written for the start, middle, and end of the fight, so each one comes up once, in order.
  const quips = story?.design?.chapters[chapter]?.bossQuips ?? [];
  const nextQuip = bossHealth?.hp ? (quips[quipIndex(bossHealth.hp, bossHealth.maxHp, quips.length)] ?? null) : null;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQuip(nextQuip);
    if (!nextQuip) return;
    const timer = setTimeout(() => setQuip(null), 2400);
    return () => clearTimeout(timer);
  }, [nextQuip]);

  const changePaused = useCallback((next: boolean) => {
    setPaused(next);
    EventBus.emit(next ? "pause" : "resume");
  }, []);

  useEffect(() => {
    if (!playing) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || (event.key !== "Escape" && event.key.toLowerCase() !== "p")) return;
      changePaused(!paused);
    };
    const onHide = () => document.hidden && changePaused(true);
    window.addEventListener("keydown", onKey);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [playing, paused, changePaused]);

  const toggleMuted = () => {
    const next = !muted;
    setMuted(next);
    EventBus.emit("mute", next);
    try {
      localStorage.setItem("muted", String(next));
    } catch {
      // The setting just won't be remembered.
    }
  };

  const startOf = (index: number): LevelStart =>
    chapterStart?.chapter === index ? chapterStart : { chapter: index, score: 0, weapon: null, resume: null };

  return (
    <main className="play on-dark">
      <div className="stage">
        <PhaserGame session={session} muted={muted} />

        {hud && playing && (
          <Hud
            hud={hud}
            pictures={pictures}
            coinName={session.entries.collectible}
            weaponName={session.entries.heroWeapon}
            bossName={story?.chapters[chapter]?.bossName ?? "Boss"}
            taunt={bossTalking ? (story?.chapters[chapter]?.bossTaunt ?? "") : null}
            notice={notice}
            sign={hud.sign === null ? null : (story?.design?.chapters[chapter]?.signs[hud.sign] || "The paint has worn off.")}
            quip={quip}
            onPause={() => changePaused(true)}
          />
        )}

        {screen.name === "loading" && (
          <p className="hud-text absolute inset-0 grid place-items-center text-2xl">Loading the cartridge</p>
        )}
        {screen.name === "chapter" && (
          <ChapterCard
            session={session}
            chapter={screen.chapter}
            scene={pictures.scenes[screen.chapter]}
            scenes={pictures.scenes}
            hero={pictures.hero}
            boss={pictures.bosses[screen.chapter]}
            power={powers[screen.chapter]}
            powerPicture={pictures.powers[screen.chapter]}
            stars={progress.stars}
            onStart={() =>
              startLevel({ chapter: screen.chapter, score: screen.score, weapon: screen.weapon, resume: null })
            }
            onJumpTo={(index) => {
              if (index !== screen.chapter) setScreen({ name: "chapter", chapter: index, score: 0, weapon: null });
            }}
          />
        )}
        {screen.name === "clear" && (
          <ClearCard
            result={screen.result}
            coinName={session.entries.collectible}
            hero={pictures.cheer}
            onReplay={() => startLevel(startOf(screen.result.chapter))}
            onNext={() => {
              const { chapter: done, score, weapon } = screen.result;
              setScreen(
                done >= lastChapter ? { name: "ending", score } : { name: "chapter", chapter: done + 1, score, weapon },
              );
            }}
          />
        )}
        {screen.name === "down" && (
          <DownCard
            fromCheckpoint={screen.resume.checkpoint >= 0}
            heroName={session.entries.heroName}
            onRetry={() =>
              startLevel({ chapter: screen.chapter, score: screen.resume.score, weapon: null, resume: screen.resume })
            }
          />
        )}
        {screen.name === "ending" && (
          <EndingCard
            session={session}
            score={screen.score}
            progress={progress}
            scene={pictures.scenes[0]}
            heroes={[pictures.cheer, pictures.sidekick]}
            onReplay={() => setScreen({ name: "chapter", chapter: 0, score: 0, weapon: null })}
          />
        )}
        {paused && playing && (
          <Card title="Paused">
            <Controls sidekick={session.entries.sidekick} weapon={session.entries.heroWeapon} power={powers[chapter]} />
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" className="button" autoFocus onClick={() => changePaused(false)}>
                Keep playing
              </button>
              <button type="button" className="button button-plain" onClick={toggleMuted}>
                {muted ? "Turn sound on" : "Turn sound off"}
              </button>
              <button type="button" className="button button-plain" onClick={() => startLevel(startOf(chapter))}>
                Restart chapter
              </button>
            </div>
            <Link href="/" className="link mt-6 inline-block">
              Leave the game
            </Link>
          </Card>
        )}
      </div>
      <TouchPads active={playing && !paused} />
    </main>
  );
}

interface ControlsProps {
  sidekick?: string;
  weapon?: string;
  power?: GamePower;
}

export function Controls({ sidekick, weapon, power }: ControlsProps) {
  const rows: [string, string][] = [
    ["Move", "Arrow keys or A and D"],
    ["Jump", "Space"],
    [`Boost from ${sidekick ?? "your sidekick"}`, "Space again in the air"],
    [weapon ?? "Weapon", "F or G"],
    [power?.name ?? "Superpower", "E or Shift"],
  ];
  return (
    <>
      <p className="hidden [@media(pointer:coarse)]:block">
        Tap jump again in the air for a boost from <strong>{sidekick ?? "your sidekick"}</strong>. The lightning button uses your superpower.
      </p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1 [@media(pointer:coarse)]:hidden">
        {rows.map(([what, how]) => (
          <div key={what} className="contents">
            <dt>{what}</dt>
            <dd className="font-bold">{how}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function readMuted(): boolean {
  try {
    return localStorage.getItem("muted") === "true";
  } catch {
    return false;
  }
}
