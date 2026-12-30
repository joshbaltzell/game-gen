import type Phaser from "phaser";

/** Short-lived visual effects. Everything here removes itself. */
export class Effects {
  private readonly font: string;
  private readonly calm: boolean;

  constructor(private readonly scene: Phaser.Scene) {
    const style = getComputedStyle(document.documentElement);
    this.font = style.getPropertyValue("--font-pixel").trim() || "monospace";
    this.calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  burst(x: number, y: number, colors: number[], count = 10, speed = 170): void {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.6;
      const distance = speed * (0.35 + Math.random() * 0.65);
      const bit = this.scene.add
        .image(x, y, "pixel")
        .setTint(colors[i % colors.length])
        .setScale(1.4 + Math.random() * 1.6)
        .setDepth(30);
      this.scene.tweens.add({
        targets: bit,
        x: x + Math.cos(angle) * distance * 0.5,
        y: y + Math.sin(angle) * distance * 0.5 + 24,
        scale: 0,
        duration: 320 + Math.random() * 240,
        ease: "Quad.easeOut",
        onComplete: () => bit.destroy(),
      });
    }
  }

  dust(x: number, feetY: number, count = 4): void {
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const puff = this.scene.add
        .image(x + side * 8, feetY - 3, "pixel")
        .setTint(0xffffff)
        .setAlpha(0.65)
        .setScale(2 + Math.random() * 1.5)
        .setDepth(9);
      this.scene.tweens.add({
        targets: puff,
        x: puff.x + side * (14 + Math.random() * 20),
        y: puff.y - 6 - Math.random() * 10,
        alpha: 0,
        duration: 260 + Math.random() * 140,
        onComplete: () => puff.destroy(),
      });
    }
  }

  popup(x: number, y: number, text: string, color = "#ffffff"): void {
    const label = this.scene.add
      .text(x, y, text, { fontFamily: this.font, fontSize: "24px", color, stroke: "#231a3d", strokeThickness: 6 })
      .setOrigin(0.5, 1)
      .setResolution(2)
      .setDepth(40);
    this.scene.tweens.add({
      targets: label,
      y: y - 42,
      alpha: { from: 1, to: 0, delay: 340 },
      duration: 760,
      ease: "Quad.easeOut",
      onComplete: () => label.destroy(),
    });
  }

  shake(strength: number, ms = 160): void {
    if (!this.calm) this.scene.cameras.main.shake(ms, strength);
  }

  /** Stops the world for a moment so a hit feels heavy. */
  freeze(ms: number): void {
    const world = this.scene.physics.world;
    if (this.calm || world.isPaused) return;
    world.pause();
    this.scene.time.delayedCall(ms, () => world.resume());
  }
}
