# GameGenerator

Fill in a Mad Libs page, and get a platform game made from your words: a three-chapter story, a cast of
characters, painted scenery, and three levels that each end in a boss. The AI also designs how your words play:
how the weapon behaves, which superpowers the
hero gets, how the hero and camera move, the song, what fills the pits, and what the signposts say.

## Run it

You need Node.js 20.9 or later.

```bash
npm install
cp .env.example .env.local   # then add your OpenAI API key
npm run dev
```

Open http://localhost:3000. The sample games on the home page play without an API key. Making a new game
needs one, takes about 35 seconds, and costs about $0.023.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Move | Arrow keys, or A and D | Left and right buttons |
| Jump | Space | Arrow button |
| Boost from your sidekick | Space again in the air | Arrow button again |
| Use your weapon | F or G | Star button |
| Use your superpower | E, R, K or Shift | Lightning button |
| Pause | Esc or P | Pause button |

Gamepads work too.

## Power-ups

Bump the gold blocks from below.

| Item | Effect |
| --- | --- |
| Snack | Makes the hero big. The next hit costs your size, not a heart, and big heroes break bricks |
| Superpower | Switches to the next of the game's three superpowers |
| Weapon | Switches to the next weapon style |
| Star | A few seconds of safety, found out in the level |

## Superpowers, feels and songs

- **Superpowers.** The engine has 30, listed in `src/types/powers.ts` and built in `src/game/powers`. The AI picks three
  that suit the player's words, then names them and draws them. The rules never change, so they can be tested. Each level has
  three crystals that open when a power is used beside them. They are a bonus, and no level needs a power to finish.
- **Feels.** Six sets of movement and camera settings, in `src/game/physics.ts`: classic, speedy, precise, floaty, grand,
  and heavy.
- **Songs.** The AI writes two short tunes, four chords, and a style. `src/game/music` arranges them differently for
  each chapter and boss, and plays them on synth instruments in the browser.

## How a game gets made

1. **Words.** The form checks for blocked words, then the server runs OpenAI moderation, which is free.
2. **Story and design.** One text request returns the title, chapters, bosses, and ending. It also picks each word's
   effect on play from fixed menus in `src/types/design.ts`, so the engine can support every answer.
   It writes a description of the hero, bosses, and places for the artist. The server offers each game a random short
   list of songs, weather, and outfit colors, because the model otherwise picks the same favorites every time.
3. **Art.** Three image requests run at the same time: 24 hero poses, 24 characters and items, and three stacked
   backdrops. The browser cuts them up in `src/lib/art`.
4. **Levels.** Hand-made chunks are joined using a seed from the player's words, so a game always replays the same.
5. **Saving.** Finished games are stored in the browser with IndexedDB. Replaying one costs nothing.

If a sheet fails, the player can redo only that sheet, or play with stand-in art.

## Where things are

| Path | What it does |
| --- | --- |
| `src/app` | Pages and API routes |
| `src/components` | Interface, including everything drawn over the game |
| `src/data` | Themes, blocked words, and sample games |
| `src/game` | The Phaser engine: levels, characters, physics, sound |
| `src/lib/server` | Models, prompts, moderation, and spending limits |

Phaser draws the world, and React draws all the text. They talk only through `src/game/EventBus.ts`.

## Checks

```bash
npm test            # levels can be finished, art is cut correctly, limits work
npm run typecheck
npm run lint
npm run build
```

In development, `/dev` drops straight into a level: `/dev?sample=waffle&chapter=3&at=boss`.
To try every superpower, open `/dev?all=1` and press `[` and `]` to switch. Add `&feel=speedy` to change the feel.

## Before putting it online

Set `BEHIND_PROXY=true` if your host adds each visitor's address, as Vercel does. Without it, all visitors share one
hourly limit.

Spending limits are counted in memory. They reset when the server restarts, and each server instance counts
separately. On serverless hosting, move them to shared storage first, and set a budget limit in your OpenAI account.
