"use client";

import { useState } from "react";
import { SAMPLES } from "@/lib/games";

const article = (word: string) => (/^[aeiou]/i.test(word) ? "an" : "a");

/** The headline is itself a Mad Lib. Pressing a word swaps it for another. */
export function Headline() {
  const [picks, setPicks] = useState([0, 0, 0]);
  const swap = (slot: number) => setPicks(picks.map((p, i) => (i === slot ? (p + 1) % SAMPLES.length : p)));
  const [villain, weapon, sidekick] = (["villainName", "heroWeapon", "sidekick"] as const).map(
    (id, i) => SAMPLES[picks[i]].entries[id],
  );
  const word = (text: string, slot: number) => (
    <button type="button" className="word -rotate-1 bg-paper px-2" onClick={() => swap(slot)} title="Swap this word">
      {text}
    </button>
  );
  return (
    <h1 className="mt-6 max-w-[18ch] text-[clamp(2.2rem,6.6vw,4.6rem)]">
      Stop {word(villain, 0)} with {article(weapon)} {word(weapon, 1)} and {article(sidekick)} {word(sidekick, 2)}
    </h1>
  );
}
