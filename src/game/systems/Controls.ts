import Phaser from "phaser";
import { touchInput } from "./touchInput";

const K = Phaser.Input.Keyboard.KeyCodes;
const DEAD_ZONE = 0.35;

/** Combines keyboard, gamepad, and on-screen buttons. Call `update` once per frame. */
export class Controls {
  left = false;
  right = false;
  jump = false;
  fire = false;
  jumpPressed = false;
  firePressed = false;
  power = false;
  powerPressed = false;

  /** What was held last frame, so a press counts once even after `clear`. */
  private jumpHeld = false;
  private fireHeld = false;
  private powerHeld = false;

  private readonly keys: Record<"left" | "right" | "jump" | "fire" | "power", Phaser.Input.Keyboard.Key[]>;

  constructor(scene: Phaser.Scene) {
    const add = (codes: number[]) => codes.map((code) => scene.input.keyboard!.addKey(code, false));
    this.keys = {
      left: add([K.LEFT, K.A]),
      right: add([K.RIGHT, K.D]),
      jump: add([K.SPACE, K.UP, K.W, K.Z]),
      fire: add([K.F, K.G, K.X, K.J]),
      power: add([K.E, K.R, K.SHIFT, K.K]),
    };
  }

  update(): void {
    const pad = navigator.getGamepads?.().find((p) => p?.connected);
    const down = (name: keyof typeof this.keys) => this.keys[name].some((key) => key.isDown);
    const button = (i: number) => pad?.buttons[i]?.pressed ?? false;
    const axis = pad?.axes[0] ?? 0;

    this.left = down("left") || touchInput.left || axis < -DEAD_ZONE || button(14);
    this.right = down("right") || touchInput.right || axis > DEAD_ZONE || button(15);

    const jump = down("jump") || touchInput.jump || button(0);
    const fire = down("fire") || touchInput.fire || button(2);
    const power = down("power") || touchInput.power || button(1) || button(3);
    this.jumpPressed = jump && !this.jumpHeld;
    this.firePressed = fire && !this.fireHeld;
    this.jump = this.jumpHeld = jump;
    this.fire = this.fireHeld = fire;
    this.powerPressed = power && !this.powerHeld;
    this.power = this.powerHeld = power;
  }

  /** Ignores input for this frame, for scripted moments such as boss entrances. */
  clear(): void {
    this.left = this.right = this.jump = this.fire = this.jumpPressed = this.firePressed = false;
    this.power = this.powerPressed = false;
  }
}
