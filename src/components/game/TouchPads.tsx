"use client";

import { useEffect, useState, type PointerEvent, type ReactNode } from "react";
import { releaseTouchInput, setTouchInput, touchInput, type TouchButton } from "@/game/systems/touchInput";

const ICONS: Record<TouchButton, ReactNode> = {
  left: <path d="M15 3 5 12l10 9z" />,
  right: <path d="m9 3 10 9-10 9z" />,
  jump: <path d="M12 3 2 15h6v6h8v-6h6z" />,
  power: <path d="M13 1 4 14h6l-2 9 10-13h-6l3-9z" />,
  fire: <path d="m12 1 3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z" />,
};
const NAMES: Record<TouchButton, string> = { left: "Left", right: "Right", jump: "Jump", fire: "Use weapon", power: "Use superpower" };

/** On-screen buttons. Hidden by CSS unless the device's main input is touch. */
export function TouchPads({ active }: { active: boolean }) {
  const [down, setDown] = useState<Partial<Record<TouchButton, boolean>>>({});

  useEffect(() => {
    if (!active) releaseTouchInput();
    return releaseTouchInput;
  }, [active]);

  const set = (button: TouchButton, pressed: boolean) => {
    setTouchInput(button, pressed);
    setDown((d) => ({ ...d, [button]: pressed }));
  };

  /** Lets a thumb slide between left and right without lifting. */
  const steer = (event: PointerEvent) => {
    if (event.type === "pointermove" && !touchInput.left && !touchInput.right) return;
    const box = event.currentTarget.getBoundingClientRect();
    const isLeft = event.clientX < box.left + box.width / 2;
    set("left", isLeft);
    set("right", !isLeft);
  };
  const stopSteering = () => {
    set("left", false);
    set("right", false);
  };

  const face = (button: TouchButton, extra = "") => (
    <span className={`pad ${extra}`} data-down={Boolean(down[button])}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {ICONS[button]}
      </svg>
      <span className="sr-only">{NAMES[button]}</span>
    </span>
  );
  const press = (button: TouchButton, extra = "") => (
    <span
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        set(button, true);
      }}
      onPointerUp={() => set(button, false)}
      onPointerCancel={() => set(button, false)}
      className="pointer-events-auto touch-none"
    >
      {face(button, extra)}
    </span>
  );

  return (
    <div className="pads" onContextMenu={(e) => e.preventDefault()}>
      <div
        className="pointer-events-auto flex touch-none gap-2"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          steer(e);
        }}
        onPointerMove={steer}
        onPointerUp={stopSteering}
        onPointerCancel={stopSteering}
      >
        {face("left")}
        {face("right")}
      </div>
      <div className="flex items-end gap-2">
        {/* Stacked, so all five buttons fit across a small phone. */}
        <div className="flex flex-col gap-2">
          {press("power")}
          {press("fire")}
        </div>
        {press("jump", "pad-jump")}
      </div>
    </div>
  );
}
