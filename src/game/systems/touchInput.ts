/** On-screen buttons write here, and `Controls` reads it. Kept free of Phaser so React can import it. */
export const touchInput = { left: false, right: false, jump: false, fire: false, power: false };

export type TouchButton = keyof typeof touchInput;

export function setTouchInput(button: TouchButton, pressed: boolean): void {
  touchInput[button] = pressed;
}

export function releaseTouchInput(): void {
  touchInput.left = touchInput.right = touchInput.jump = touchInput.fire = touchInput.power = false;
}
