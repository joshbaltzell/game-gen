import { notFound } from "next/navigation";
import { FEELS } from "@/types/feel";
import { POWER_IDS } from "@/types/powers";
import { DevGame } from "./DevGame";

/**
 * Drops straight into a level, for testing. Not available in production.
 *
 *   /dev                              stand-in art, chapter 1
 *   /dev?sample=space                 a sample game's art
 *   /dev?sample=jungle&chapter=3&at=boss   just before the chapter 3 boss
 *   /dev?power=mount&feel=speedy      one superpower and feel
 *   /dev?all=1                        every superpower. [ and ] switch between them
 */
export default async function DevPage({ searchParams }: PageProps<"/dev">) {
  if (process.env.NODE_ENV === "production") notFound();
  const { sample, chapter, at, power, feel, all } = await searchParams;
  return (
    <DevGame
      sample={typeof sample === "string" ? sample : null}
      chapter={Math.min(3, Math.max(1, Number(chapter) || 1)) - 1}
      atBoss={at === "boss"}
      power={POWER_IDS.find((id) => id === power)}
      feel={FEELS.find((id) => id === feel)}
      all={all === "1"}
    />
  );
}
