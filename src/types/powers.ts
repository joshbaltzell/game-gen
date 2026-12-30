/**
 * Every superpower the engine can play.
 *
 * The story model picks one per chapter and dresses it up with the player's words, so
 * "Mega Sneeze" and "Rocket Boots" can both be `hover`. The rules here never change.
 */
export type PowerUse =
  /** One press starts it. */
  | "press"
  /** Works for as long as the button is held. */
  | "hold"
  /** Always on. */
  | "always";

interface PowerInfo {
  use: PowerUse;
  /** For the story model: what it does, so it can match the player's words. */
  does: string;
  /** For the player: how to use it. `{key}` becomes the button's name. */
  how: string;
  /** Used when a game doesn't name its powers. */
  name: string;
  look: string;
  /** Wait after it ends, in milliseconds. */
  rest: number;
  /** How long it lasts. For held powers, how long a full charge lasts. */
  lasts: number;
}

export const POWERS = {
  // ─── Getting around ───
  dash: { use: "press", does: "a burst of speed that passes through enemies", how: "{key} to dash, even in the air", name: "Zip Dash", look: "a streak of blue lightning", rest: 450, lasts: 200 },
  roll: { use: "press", does: "curl into a fast rolling ball that flattens enemies", how: "{key} to roll through enemies", name: "Barrel Roll", look: "a spinning spiky ball", rest: 700, lasts: 1400 },
  slide: { use: "press", does: "slide low along the ground, or dive-kick from the air", how: "{key} to slide, or to dive in the air", name: "Butter Slide", look: "a melting pat of butter", rest: 350, lasts: 430 },
  hover: { use: "hold", does: "blast upward like a jetpack, burp or sneeze until it runs out", how: "Hold {key} to fly until it runs out", name: "Rocket Burp", look: "a green puff of rocket exhaust", rest: 0, lasts: 1300 },
  glide: { use: "always", does: "float down gently on wings or a cape", how: "Hold jump to float down", name: "Glide Cape", look: "a small magic cape", rest: 0, lasts: 0 },
  air_hop: { use: "always", does: "flap or hop several more times in the air", how: "Press jump up to four times in the air", name: "Flutter Feet", look: "a pair of tiny winged shoes", rest: 0, lasts: 0 },
  super_jump: { use: "hold", does: "crouch to charge, then spring enormously high", how: "Hold {key} on the ground, then let go to leap", name: "Spring Knees", look: "a big coiled spring", rest: 200, lasts: 650 },
  grapple: { use: "press", does: "fling a rope, tongue or noodle and get yanked to a high spot", how: "{key} to swing up to blocks, ledges and enemies", name: "Noodle Hook", look: "a coiled rope with a hook", rest: 350, lasts: 700 },
  blink: { use: "press", does: "vanish and reappear a little way ahead", how: "{key} to teleport forward", name: "Hiccup Hop", look: "a purple puff of sparkles", rest: 600, lasts: 0 },
  gravity_flip: { use: "press", does: "fall upward and run upside down in the sky", how: "{key} to run on the sky, and again to drop", name: "Upside Downer", look: "a glowing arrow bent upside down", rest: 900, lasts: 4500 },
  bubble: { use: "press", does: "float around inside a bubble that takes one hit", how: "{key} to float, jump to rise, {key} to pop", name: "Gum Bubble", look: "a shiny pink bubble", rest: 1500, lasts: 4000 },
  cloud_step: { use: "press", does: "make a platform out of nothing to stand on", how: "{key} in the air to make a step under your feet", name: "Pillow Step", look: "a fluffy wide pillow", rest: 300, lasts: 2200 },

  // ─── Fighting ───
  ground_pound: { use: "press", does: "slam down with a belly flop that shakes the ground", how: "{key} to slam the ground", name: "Belly Flop", look: "a heavy iron weight", rest: 300, lasts: 1400 },
  shield: { use: "press", does: "raise a shield that bounces attacks back", how: "{key} to block and bounce back shots", name: "Pot Lid", look: "a round shiny shield", rest: 2600, lasts: 2600 },
  orbit: { use: "always", does: "helpers circle the hero and bonk whatever comes close", how: "Your helpers circle you and grow back", name: "Meatball Moons", look: "a small smiling moon", rest: 0, lasts: 0 },
  whirlwind: { use: "press", does: "spin into a tornado that sucks enemies in", how: "{key} to spin up a storm", name: "Dizzy Twister", look: "a little gray tornado", rest: 1300, lasts: 950 },
  freeze: { use: "press", does: "freeze or glue nearby enemies so they can be stood on", how: "{key} to freeze enemies, then jump on them", name: "Brain Freeze", look: "a big blue snowflake", rest: 1800, lasts: 5000 },
  bomb: { use: "press", does: "drop something that explodes and blasts the hero upward", how: "{key} to drop it, then ride the blast up", name: "Popcorn Bomb", look: "a round bomb with a lit fuse", rest: 500, lasts: 850 },
  beam: { use: "press", does: "fire a huge laser, song or stink ray", how: "{key} to fire a giant ray", name: "Loud Song", look: "a glowing musical note", rest: 1500, lasts: 700 },
  fetch: { use: "press", does: "send the sidekick to attack enemies and bring back coins", how: "{key} to send your sidekick", name: "Fetch!", look: "a golden dog whistle", rest: 1100, lasts: 2600 },
  inhale: { use: "hold", does: "suck enemies into the hero's mouth and spit them out", how: "Hold {key} to swallow, press again to spit", name: "Big Gulp", look: "a swirl of wind", rest: 250, lasts: 1600 },

  // ─── Just strange ───
  mount: { use: "press", does: "the sidekick grows huge and the hero rides it", how: "{key} to ride your sidekick", name: "Giddy Up", look: "a tiny leather saddle", rest: 4000, lasts: 6500 },
  magnet: { use: "always", does: "coins fly to the hero, and every tenth lets off a blast", how: "Coins fly to you. Every tenth lets off a blast", name: "Sticky Fingers", look: "a red horseshoe magnet", rest: 0, lasts: 0 },
  tiny: { use: "press", does: "shrink so small that enemies don't notice", how: "{key} to shrink or grow. Enemies ignore you when tiny", name: "Shrinky Dink", look: "a tiny mushroom", rest: 250, lasts: 0 },
  ghost: { use: "press", does: "turn see-through and pass through enemies, blocks and spikes", how: "{key} to pass through anything", name: "Spooky Sheet", look: "a small white bedsheet ghost", rest: 2600, lasts: 2400 },
  time_stop: { use: "press", does: "stop time for everyone but the hero", how: "{key} to stop time", name: "Pause Button", look: "a golden pocket watch", rest: 4500, lasts: 3000 },
  snack_curse: { use: "press", does: "turn enemies into food to eat", how: "{key} to turn enemies into snacks", name: "Snackify", look: "a glowing donut", rest: 2000, lasts: 0 },
  swap: { use: "press", does: "trade places with an enemy, leaving it dizzy", how: "{key} to trade places with an enemy", name: "Switcheroo", look: "two curved arrows chasing each other", rest: 1500, lasts: 0 },
  decoy: { use: "press", does: "leave a fake hero that enemies chase until it pops", how: "{key} to leave a fake you that explodes", name: "Cardboard Me", look: "a cardboard cutout with a smiley face", rest: 3000, lasts: 3200 },
  rewind: { use: "press", does: "undo the last three seconds, which can also undo a fall", how: "{key} to jump back 3 seconds. Falls undo themselves", name: "Do-Over", look: "a rewinding cassette tape", rest: 4000, lasts: 0 },
} as const satisfies Record<string, PowerInfo>;

export type PowerId = keyof typeof POWERS;
export const POWER_IDS = Object.keys(POWERS) as PowerId[];
export const powerInfo = (id: PowerId): PowerInfo => POWERS[id];

/** A power as one game presents it. */
export interface GamePower {
  id: PowerId;
  name: string;
  /** What it looks like, for the artist. */
  look: string;
}

/** Shown when a game has no drawing of a power. */
export const POWER_SIGNS: Record<PowerId, string> = {
  dash: "⚡", roll: "🦔", slide: "🧈", hover: "🚀", glide: "🪂", air_hop: "🪽", super_jump: "🦘", grapple: "🪝",
  blink: "✨", gravity_flip: "🙃", bubble: "🫧", cloud_step: "☁️", ground_pound: "🏋️", shield: "🛡️", orbit: "🪐",
  whirlwind: "🌪️", freeze: "❄️", bomb: "💣", beam: "🎵", fetch: "🎾", inhale: "🌬️", mount: "🐎", magnet: "🧲",
  tiny: "🐜", ghost: "👻", time_stop: "⏱️", snack_curse: "🍩", swap: "🔀", decoy: "🪧", rewind: "⏪",
};

/** How to use a power, for someone on a keyboard or a touchscreen. */
export function powerHelp(id: PowerId): string {
  const touch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  const { how } = powerInfo(id);
  const text = how.replaceAll("{key}", touch ? "the lightning button" : "E");
  if (how.startsWith("Hold") || !how.startsWith("{key}")) return text;
  return touch ? text.replace("the lightning", "Tap the lightning") : `Press ${text}`;
}
