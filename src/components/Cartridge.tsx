import type { CSSProperties, ReactNode } from "react";
import { getThemeById } from "@/data/themes";
import { worldSheetFor } from "@/lib/games";

interface CartridgeProps {
  themeId: string;
  title: string;
  /** Finished label art. Without it, the label shows the theme's scenery. */
  cover?: string | null;
  /** Shows a blank label, for art that hasn't been printed yet. */
  blank?: boolean;
  children?: ReactNode;
}

/** The game, as an object. It's the same thing on the shelf, in the form, and while it's being made. */
export function Cartridge({ themeId, title, cover, blank, children }: CartridgeProps) {
  const color = getThemeById(themeId)?.color ?? "#5a3fc0";
  const art: CSSProperties = cover
    ? { backgroundImage: `url("${cover}")` }
    : { backgroundImage: `url("${worldSheetFor(themeId)}")`, backgroundSize: "100% 300%", backgroundPosition: "top" };
  return (
    <span className="cart" style={{ "--label": color } as CSSProperties}>
      <span className="cart-shell">
        <span className="cart-grip" />
        <span className="cart-label">
          <span className={`cart-art ${blank ? "cart-art-blank" : ""}`} style={blank ? undefined : art} />
          <span className={`cart-title ${title.length > 24 ? "cart-title-long" : ""}`}>{title}</span>
        </span>
        <span className="cart-grip" />
      </span>
      {children}
    </span>
  );
}
