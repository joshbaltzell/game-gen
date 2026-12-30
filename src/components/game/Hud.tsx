import type { HudState } from "@/game/EventBus";
import { powerInfo, POWER_SIGNS } from "@/types/powers";
import type { WeaponType } from "@/types/game";

interface HudProps {
  hud: HudState;
  pictures: { heart: string | null; coin: string | null; weapon: string | null; powers: (string | null)[] };
  coinName?: string;
  weaponName?: string;
  bossName: string;
  /** What the boss is saying, or null when it isn't talking. */
  taunt: string | null;
  notice: string | null;
  /** The signpost the hero is reading. */
  sign: string | null;
  /** What the boss just shouted. */
  quip: string | null;
  onPause: () => void;
}

const WEAPON_STYLE: Record<WeaponType, string> = {
  fireball: "straight shot",
  boomerang: "boomerang",
  wave: "wide swing",
  lob: "high throw",
  bounce: "bouncing shot",
  spread: "triple shot",
};

function Heart({ src, full }: { src: string | null; full: boolean }) {
  const look = `size-8 object-contain ${full ? "" : "opacity-35 brightness-0"}`;
  if (src) return <img src={src} alt="" className={look} />;
  return (
    <svg viewBox="0 0 16 16" className={`${look} fill-tomato stroke-ink`}>
      <path d="M8 14 2 8a3.6 3.6 0 0 1 6-4 3.6 3.6 0 0 1 6 4z" />
    </svg>
  );
}

/** The current superpower. The bar fills as it gets ready, and drains while it runs. */
function PowerMeter({ power, picture }: { power: HudState["power"]; picture: string | null }) {
  const ready = power.level >= 1 || power.active;
  return (
    <div className="flex items-center gap-2">
      <span className={`grid size-9 place-items-center ${ready ? "" : "opacity-50"}`} aria-hidden="true">
        {picture ? <img src={picture} alt="" className="size-9 object-contain" /> : POWER_SIGNS[power.id]}
      </span>
      <div>
        <p className="text-lg leading-tight">
          {power.name}
          {powerInfo(power.id).use !== "always" && <kbd className="key-cap [@media(pointer:coarse)]:hidden">E</kbd>}
        </p>
        {powerInfo(power.id).use !== "always" && (
          <div className="mt-0.5 h-2 w-28 overflow-hidden rounded bg-ink">
            <div className={`h-full ${ready ? "bg-sun" : "bg-white/60"}`} style={{ width: `${power.level * 100}%` }} />
          </div>
        )}
      </div>
    </div>
  );
}

export function Hud({ hud, pictures, coinName, weaponName, bossName, taunt, notice, sign, quip, onPause }: HudProps) {
  return (
    <div className="hud-text pointer-events-none absolute inset-0 p-3 text-xl sm:p-5 sm:text-2xl">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1.5">
          <p className="flex gap-1" role="img" aria-label={`${hud.hearts} of ${hud.maxHearts} hearts`}>
            {Array.from({ length: hud.maxHearts }, (_, i) => (
              <Heart key={i} src={pictures.heart} full={i < hud.hearts} />
            ))}
            {hud.big && <span className="drop-in text-sun">+1</span>}
          </p>
          <p className="flex items-center gap-2">
            {pictures.coin && <img src={pictures.coin} alt="" className="size-7 object-contain" />}
            {hud.coins}/{hud.totalCoins}
            <span className="hidden sm:inline">{coinName}</span>
          </p>
          <PowerMeter power={hud.power} picture={pictures.powers[hud.power.slot] ?? null} />
          <p className="flex items-center gap-1.5 text-lg" role="img" aria-label={`${hud.crystals[0]} of ${hud.crystals[1]} power crystals`}>
            {Array.from({ length: hud.crystals[1] }, (_, i) => (
              <svg key={i} viewBox="0 0 12 16" className={`h-5 stroke-ink ${i < hud.crystals[0] ? "fill-[#8fe3ff]" : "fill-white/25"}`}>
                <path d="M6 1 11 6 6 15 1 6z" />
              </svg>
            ))}
          </p>
        </div>
        <div className="flex items-start gap-4">
          <div className="text-right">
            <p>{hud.score.toLocaleString("en-US")}</p>
            <p className="hidden items-center justify-end gap-2 text-lg sm:flex">
              {pictures.weapon && <img src={pictures.weapon} alt="" className="size-6 object-contain" />}
              {weaponName}: {WEAPON_STYLE[hud.weapon]}
            </p>
          </div>
          <button
            type="button"
            className="pointer-events-auto grid size-11 place-items-center rounded-full bg-ink"
            onClick={(event) => {
              event.currentTarget.blur();
              onPause();
            }}
            aria-label="Pause"
          >
            <svg viewBox="0 0 10 10" className="size-4 fill-white">
              <path d="M1 0h3v10H1zM6 0h3v10H6z" />
            </svg>
          </button>
        </div>
      </div>

      {hud.starSecondsLeft > 0 && (
        <p className="mt-2 text-center text-3xl text-sun">Star power {hud.starSecondsLeft}</p>
      )}
      {notice && <p className="drop-in mt-6 text-center text-3xl text-sun">{notice}</p>}

      {sign && taunt === null && (
        <p className="sign-board drop-in" role="status">
          {sign}
        </p>
      )}

      {taunt !== null && (
        <div className="absolute inset-x-0 top-[22%] text-center">
          <p className="drop-in font-display text-[clamp(2rem,7vw,4.5rem)] leading-tight">{bossName}</p>
          <p className="drop-in mt-2 px-4" style={{ animationDelay: "250ms" }}>
            &ldquo;{taunt}&rdquo;
          </p>
        </div>
      )}

      {hud.boss && taunt === null && (
        <div className="absolute inset-x-0 bottom-3 mx-auto w-[min(30rem,80%)] text-center sm:bottom-5 pointer-coarse:landscape:w-[42%]">
          {quip && <p className="drop-in mb-1 text-sun">&ldquo;{quip}&rdquo;</p>}
          <p>{bossName}</p>
          <div
            className="mt-1 flex h-5 gap-1 rounded bg-ink p-1"
            role="img"
            aria-label={`${bossName}: ${hud.boss.hp} of ${hud.boss.maxHp} health`}
          >
            {Array.from({ length: hud.boss.maxHp }, (_, i) => (
              <span key={i} className={`flex-1 rounded-sm ${i < hud.boss!.hp ? "bg-tomato" : "bg-white/20"}`} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
