import { Fragment } from "react";

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Shows story text with the player's own words marked, since spotting them is the fun part. */
export function YourWords({ text, entries }: { text: string; entries: Record<string, string> }) {
  const words = Object.values(entries)
    .filter((w) => w.length > 2)
    .sort((a, b) => b.length - a.length);
  if (words.length === 0) return <>{text}</>;
  // The capture group makes `split` keep the matches, at the odd positions.
  const parts = text.split(new RegExp(`(?<![\\p{L}\\p{N}])(${words.map(escape).join("|")})(?![\\p{L}\\p{N}])`, "giu"));
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <mark key={i} className="word">
            {part}
          </mark>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}
