# Overnight round: models, cost, UI, gameplay

Date: 2026-12-28. Decisions here were made without review, because this round ran overnight.

## Why now

- `gpt-image-1` was shut down on 2026-10-23, so art generation fails today.
- `gpt-4o` shuts down on 2027-01-14, which would break story generation too.
- Source: https://developers.openai.com/api/docs/deprecations

## Goals

1. Working art and story generation on current models.
2. More art per game for much less money.
3. An interface with its own identity instead of a dark template.
4. A fairer, more varied game in which the player's own words show up in play.

Non-goals: accounts, sharing games by link, a level editor, deployment.

## Approach

### 1. Art: two sheets instead of one call per picture

| Option | Calls | Trade-off |
| --- | --- | --- |
| One call per asset (today) | 4 or more | Simple. Cost grows with every sprite, and styles drift apart. |
| **Two sheets (chosen)** | 2 | One style across the cast. Needs a slicer that tolerates sloppy grids. |
| Prebuilt art packs | 0 | Free, but loses the point of the product. |

- **Cast sheet:** hero poses, sidekick, enemies, bosses, and items in one transparent image.
- **World sheet:** three chapter backdrops stacked in one image.
- **Ground tiles:** drawn in code from each theme's palette. Free, and they always tile.
- **Saved games:** finished games are stored in the browser, so replays cost nothing.

### 2. Server

- The server builds every prompt. The browser no longer sends free-text prompts.
- Words are moderated on the server before any paid call.
- Requests are rate limited per address, with a daily cap.

### 3. Interface

The game being made is a **cartridge**. You see it on the home shelf, watch its label fill in
as you type, and see it finished while the art generates. The form is a real Mad Libs page: a
story with blanks in it, not a stack of labelled inputs.

Phaser draws the world. React draws all text: HUD, story, pause, and results.

### 4. Gameplay

- **Fair failure:** hearts, checkpoints, and retrying a chapter. Pits cost a heart, not the run.
- **Your words matter:** the sidekick follows you and powers a double jump, the villain is the
  final boss by name, and your collectible is what you count.
- **Variety:** new enemies, spikes, springs, moving and crumbling platforms, one-way ledges.
- **Repeatable levels:** a seed from the player's words, so a saved game replays the same way.
- **Boss fixes:** hit immunity, a proper arena entrance, health bar only during the fight.

## Testing

- Unit tests: level reachability, sheet slicing, rate limiting, story validation.
- Browser tests: full flow, each boss, falling, checkpoints, retry, pause, touch, small screens.
- A few live generations to compare models on quality and cost.

## Safety

- Work before this round is saved at `refs/backup/pre-overnight`.
- Nothing is committed to a branch or pushed.

## What was built

Everything in the goals above. Differences from the plan, and results:

| Item | Result |
| --- | --- |
| Models | `gpt-6-luna` for stories, `gpt-image-2.5-flare` for art, both set in `src/lib/server/models.ts` |
| Cost per game | About $0.026 at medium art quality, or $0.015 at low, worked out from token counts and list prices |
| Time per game | 23 to 30 seconds |
| Default quality | Medium. Low looked nearly as good in the one game compared |
| Dependencies | Next.js 16.1.6 to 16.5.3 for security fixes. Removed `sharp`, which nothing used |
| Bosses | Health raised to 4, 8, and 12 hits, because a test bot beat the first versions in under 12 seconds |

## Ideas for next time

- Share a game by link. This needs storage on a server.
- Phaser 4 and version 7 of the OpenAI SDK. Both are major upgrades.
- Hills and slopes. All ground is at one height today.
- Shared storage for the spending limits, before any public launch.
