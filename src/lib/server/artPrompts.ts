import type { Theme } from "@/types/madlibs";
import type { StoryData } from "@/types/story";
import { CAST_COLS, CAST_ROWS } from "@/lib/art/castLayout";

/*
 * What a character looks like comes only from the story and the player's words. Describing the
 * theme here as well dresses every hero in the theme's colors.
 */

const STYLE =
  "16-bit console pixel art with chunky readable pixels, bold dark outlines, a bright limited palette, simple cel shading and friendly cartoon proportions";

function sheetPrompt(theme: Theme, about: string, rows: string[][]): string {
  const grid = rows
    .map((row, r) => row.map((what, c) => `Row ${r + 1}, column ${c + 1}: ${what}.`).join("\n"))
    .join("\n");
  return `A sprite sheet for a ${theme.genre} platform game, in ${STYLE}.

The sheet is an invisible grid of ${CAST_COLS} equal columns and ${CAST_ROWS} equal rows on a fully transparent background, with exactly one drawing centered in each cell. Leave a wide empty gap around every drawing so that none touch or cross into the next cell. Characters are shown full body, from the side, facing right. ${about}

${grid}

Draw only what is listed: no scenery, shadows, dust, motion lines, text or grid lines.`;
}

/** A description without its last full stop, so it can sit inside a sentence. */
const plain = (text: string) => text.trim().replace(/[.\s]+$/, "");

/** The hero's animation frames. Cell order matches HERO_CELLS. */
export function buildHeroPrompt(theme: Theme, story: StoryData, entries: Record<string, string>): string {
  const weapon = entries.heroWeapon;
  const look = plain(story.design?.heroLook ?? "fully dressed in adventure clothes that suit the name");
  return sheetPrompt(
    theme,
    `All 24 drawings are frames of one animation of the same character, with the same face, outfit, colors and size in every frame. The character is ${entries.heroName}, a ${entries.heroAdj} hero with a big head and a small body: ${look}. The ${weapon} appears only in the attack drawings.`,
    [
      [
        "Standing, relaxed",
        "Standing, breathing in, eyes closed in a blink",
        "Run cycle 1: right heel touching down far in front, left leg far behind",
        "Run cycle 2: weight on the bent right leg, body low",
        "Run cycle 3: right leg straight below the body, left knee passing it",
        "Run cycle 4: pushing off the right toe, left knee high, body high",
      ],
      [
        "Run cycle 5: left heel touching down far in front, right leg far behind",
        "Run cycle 6: weight on the bent left leg, body low",
        "Run cycle 7: left leg straight below the body, right knee passing it",
        "Run cycle 8: pushing off the left toe, right knee high, body high",
        "Skidding to a stop, leaning back, heels dug in",
        "Curled into a low crouch, almost a ball, knees to chest",
      ],
      [
        "Jumping upward, one fist raised, legs trailing",
        "Top of a jump, knees tucked",
        "Falling, arms up, legs reaching down",
        "Landing, crouched, arms out for balance",
        `Attack 1: winding up, ${weapon} pulled back`,
        `Attack 2: swinging, ${weapon} straight out in front`,
      ],
      [
        `Attack 3: follow-through, ${weapon} low`,
        `Attacking in mid-air with the ${weapon}`,
        "Knocked back, surprised, off balance",
        "Gliding, arms spread wide, body level",
        "Cheering, both arms up, feet on the ground",
        "Cheering, leaping with joy",
      ],
    ],
  );
}

/** Everyone and everything except the hero. Cell order matches CAST_CELLS. */
export function buildCastPrompt(theme: Theme, story: StoryData, entries: Record<string, string>): string {
  const [one, two, three] = story.chapters;
  const powers = [0, 1, 2].map((i) => plain(story.design?.chapters[i]?.power?.look ?? "a magical glowing orb"));
  return sheetPrompt(
    theme,
    'Drawings marked "same" show the identical character at the same size, with the same colors and outfit. Items and effects are single, simple objects that read clearly when small, without rays or sparkles around them.',
    [
      [
        `SIDEKICK: a small cute ${entries.sidekick}, floating`,
        "same SIDEKICK, cheering",
        `WALKER enemy: ${plain(one.enemyDescription)}. Left foot forward`,
        "same WALKER, feet together, body higher",
        "same WALKER, right foot forward",
        "ITEM: a golden star",
      ],
      [
        `FLYER enemy: ${plain(two.enemyDescription)}. Wings or fins up`,
        "same FLYER, wings or fins level",
        "same FLYER, wings or fins down",
        `HOPPER enemy: ${plain(three.enemyDescription)}. Crouched low`,
        "same HOPPER, stretched tall in mid-leap",
        "ITEM: a red heart",
      ],
      [
        `BOSS ONE: ${plain(one.bossDescription)}. Standing`,
        "same BOSS ONE, head down, charging",
        `BOSS TWO: ${plain(two.bossDescription)}. Hovering`,
        "same BOSS TWO, casting a spell",
        `VILLAIN: ${entries.villainName}, a ${entries.villainAdj} villain: ${plain(three.bossDescription)}. Standing proudly`,
        "same VILLAIN, furious, arms raised",
      ],
      [
        `ITEM: one of the ${entries.collectible}`,
        `ITEM: the ${entries.heroWeapon} by itself`,
        `ITEM: ${story.design?.growName ?? "a magical snack"}, a tasty snack`,
        ...powers.map((look) => `EFFECT: ${look}`),
      ],
    ],
  );
}

/** Three chapter backdrops stacked in one tall image. */
export function buildWorldPrompt(theme: Theme, story: StoryData): string {
  const names = ["Top", "Middle", "Bottom"];
  const scenes = story.chapters.map((c, i) => `${names[i]} band: ${plain(c.levelDescription)}.`).join("\n");

  return `Three separate wide backdrops for a ${theme.genre} platform game, stacked in one tall image as three equal horizontal bands, in 16-bit console pixel art with chunky pixels.

Each band is a complete landscape with its own sky and its own colors, filling the full width edge to edge. The bands meet at hard, straight, horizontal edges with no borders or gaps.

${scenes}

The game is drawn in front of these, so keep them soft and distant: hazy, low contrast, with less detail toward the bottom of each band. Scenery only: no characters, creatures, platforms, strips of ground, text or frames.`;
}
