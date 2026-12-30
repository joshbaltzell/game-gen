"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useState, type FormEvent } from "react";
import { Cartridge } from "@/components/Cartridge";
import { checkBlockedWords } from "@/data/blockedWords";
import { getThemeById, themes } from "@/data/themes";
import { useDraft } from "@/stores/gameStore";
import type { Theme, ThemeBlank } from "@/types/madlibs";

type Words = Record<string, string>;

function pick(blank: ThemeBlank, not?: string): string {
  const options = (blank.suggestions ?? [blank.placeholder]).filter((s) => s !== not);
  return options[Math.floor(Math.random() * options.length)] ?? blank.placeholder;
}

const fillAll = (theme: Theme, before: Words = {}): Words =>
  Object.fromEntries(theme.blanks.map((b) => [b.id, pick(b, before[b.id])]));

export default function CreatePage() {
  const router = useRouter();
  const draft = useDraft();
  const [theme, setTheme] = useState<Theme | null>(null);
  const [words, setWords] = useState<Words>({});
  const [bad, setBad] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  // Coming back from the making page puts the same words in the form.
  useEffect(() => {
    const { themeId, entries, returning, flaggedFields } = useDraft.getState();
    const saved = themeId ? getThemeById(themeId) : undefined;
    if (!saved || !returning) return;
    // Read after the first render, because the server can't see the saved words.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTheme(saved);
    setWords(entries);
    if (flaggedFields.length === 0) return;
    setBad(Object.fromEntries(flaggedFields.map((id) => [id, "Try another word"])));
    setProblem("Some of those words aren't allowed. Swap the marked ones and try again.");
  }, []);

  const choose = (next: Theme | null) => {
    setTheme(next);
    setWords(next ? fillAll(next) : {});
    setBad({});
    setProblem(null);
    window.scrollTo(0, 0);
  };

  const change = (id: string, value: string) => {
    setWords((w) => ({ ...w, [id]: value }));
    setBad((b) => Object.fromEntries(Object.entries(b).filter(([key]) => key !== id)));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!theme || checking) return;
    const issues: Record<string, string> = {};
    for (const blank of theme.blanks) {
      const value = words[blank.id]?.trim();
      if (!value) issues[blank.id] = "Fill this in";
      else if (checkBlockedWords(value).blocked) issues[blank.id] = "Try another word";
    }
    setBad(issues);
    const first = Object.keys(issues)[0];
    if (first) {
      setProblem("Fix the marked words, then try again.");
      document.getElementById(first)?.focus();
      return;
    }

    setChecking(true);
    setProblem(null);
    try {
      const response = await fetch("/api/moderate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ themeId: theme.id, entries: words }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      if (result.flaggedFields.length > 0) {
        setBad(Object.fromEntries(result.flaggedFields.map((id: string) => [id, "Try another word"])));
        setProblem("Some of those words aren't allowed. Swap the marked ones and try again.");
        setChecking(false);
        return;
      }
      draft.submit(theme.id, words);
      router.push("/make");
    } catch (error) {
      setProblem((error instanceof Error && error.message) || "Couldn't check your words. Try again.");
      setChecking(false);
    }
  };

  if (!theme) {
    return (
      <main className="mx-auto min-h-dvh max-w-6xl px-6 py-10 sm:py-14">
        <Link href="/" className="link">
          Back to the shelf
        </Link>
        <h1 className="mt-6 text-[clamp(2rem,5vw,3.4rem)]">Pick a world</h1>
        <ul className="mt-8 grid grid-cols-2 gap-x-5 gap-y-8 lg:grid-cols-4">
          {themes.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => choose(t)}
                className="block w-full text-left transition-transform duration-150 hover:-translate-y-2"
              >
                <Cartridge themeId={t.id} title={t.name} />
              </button>
            </li>
          ))}
        </ul>
      </main>
    );
  }

  const byId = new Map(theme.blanks.map((b) => [b.id, b]));
  return (
    <main className="on-dark min-h-dvh px-4 py-8 text-white sm:px-6 sm:py-12" style={{ background: theme.color }}>
      <div className="mx-auto grid max-w-6xl items-start gap-10 lg:grid-cols-[1fr_19rem]">
        <form onSubmit={submit} noValidate>
          <button type="button" className="link" onClick={() => choose(null)}>
            Pick a different world
          </button>
          <h1 className="mt-5 text-[clamp(1.8rem,4.4vw,3rem)]">Fill in the blanks</h1>
          <p className="mt-3 max-w-[36rem]">
            Keep these words or type your own. Silly is good: whatever you write is what turns up in the game.
          </p>

          <div className="mt-6 rounded-lg bg-paper px-5 py-7 text-[clamp(1.1rem,2.2vw,1.4rem)] leading-[2.1] text-ink sm:px-9 sm:py-9">
            {theme.page.split(/\{(\w+)\}/).map((part, i) => {
              const blank = i % 2 === 1 ? byId.get(part) : undefined;
              if (!blank) return <Fragment key={i}>{part}</Fragment>;
              return (
                <span key={i} className={`blank ${bad[blank.id] ? "blank-bad" : ""}`}>
                  <input
                    id={blank.id}
                    value={words[blank.id] ?? ""}
                    onChange={(e) => change(blank.id, e.target.value)}
                    maxLength={blank.maxLength}
                    size={Math.max(5, (words[blank.id] ?? "").length)}
                    autoComplete="off"
                    spellCheck={false}
                    aria-invalid={Boolean(bad[blank.id])}
                    aria-describedby={`${blank.id}-label`}
                    aria-label={blank.label}
                  />
                  <span id={`${blank.id}-label`} className="blank-label">
                    {bad[blank.id] ?? blank.label}
                  </span>
                </span>
              );
            })}
          </div>

          {problem && (
            <p role="alert" className="mt-5 rounded-lg bg-paper px-4 py-3 font-bold text-tomato">
              {problem}
            </p>
          )}
          <div className="mt-7 flex flex-wrap items-center gap-4">
            <button type="submit" className="button bg-sun text-ink" disabled={checking}>
              {checking ? "Checking your words" : "Make this game"}
            </button>
            <button type="button" className="button button-plain" onClick={() => setWords(fillAll(theme, words))}>
              Shuffle the words
            </button>
          </div>
        </form>

        <div className="hidden pt-14 lg:sticky lg:top-6 lg:block" aria-hidden="true">
          <Cartridge themeId={theme.id} title={`${words.heroName || "Hero"} vs ${words.villainName || "Villain"}`} />
        </div>
      </div>
    </main>
  );
}
