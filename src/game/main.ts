import Phaser from "phaser";
import { EventBus } from "./EventBus";
import { GRAVITY } from "./physics";
import { BackdropScene } from "./scenes/BackdropScene";
import { BootScene } from "./scenes/BootScene";
import { LevelScene } from "./scenes/LevelScene";
import type { AudioManager } from "./systems/AudioManager";
import type { GameSession } from "./session";

declare global {
  interface Window {
    /** The running game, for tests and debugging. Not set in production. */
    __game?: Phaser.Game;
  }
}

export function startGame(parent: HTMLElement, session: GameSession, muted: boolean): Phaser.Game {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    transparent: false,
    backgroundColor: "#231a3d",
    pixelArt: true,
    roundPixels: true,
    scale: { mode: Phaser.Scale.RESIZE, width: "100%", height: "100%" },
    physics: { default: "arcade", arcade: { gravity: { x: 0, y: GRAVITY } } },
    input: { mouse: false, touch: false },
    banner: false,
    callbacks: {
      preBoot: (g) => {
        g.registry.set("session", session);
        g.registry.set("muted", muted);
      },
    },
    scene: [BootScene, BackdropScene, LevelScene],
  });

  const audio = () => game.registry.get("audio") as AudioManager | undefined;
  const stopListening = [
    EventBus.on("start-level", (start) => {
      game.scene.stop("Level");
      game.scene.start("Level", start);
    }),
    EventBus.on("pause", () => {
      if (game.scene.isActive("Level")) game.scene.pause("Level");
      audio()?.setPaused(true);
    }),
    EventBus.on("resume", () => {
      if (game.scene.isPaused("Level")) game.scene.resume("Level");
      audio()?.setPaused(false);
    }),
    EventBus.on("mute", (value) => {
      game.registry.set("muted", value);
      audio()?.setMuted(value);
    }),
  ];
  game.events.once("destroy", () => {
    stopListening.forEach((stop) => stop());
    audio()?.stopAll();
    if (window.__game === game) delete window.__game;
  });
  if (process.env.NODE_ENV !== "production") window.__game = game;
  return game;
}
