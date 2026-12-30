# Second round: from Mega Man to Super Mario World

## Asked for

- Cheaper, lower-quality art, while keeping the generated backdrops.
- Attack on F or G instead of X.
- AI generation that is more fun and more impressive.
- Levels that feel like Super Mario World, with power-ups and smooth animation.

## Decisions

- **The AI is a game designer, not only an illustrator.** The story model picks a weapon style, level twists, weather,
  pit liquid, names, signs, and boss lines. It chooses from fixed menus, so every answer can be supported and tested.
- **The hero gets their own sheet.** 24 poses, including an eight-frame run. At low quality this third sheet still
  leaves a game cheaper than two medium sheets.
- **Hills are drawn in code and handled outside Arcade Physics**, which only knows about boxes. See `followSlope` in
  `LevelScene.ts`.
- **Older saved games still work.** They have no `hero` sheet, so they're cut with the old layout and reuse their poses.
- **One field per sign and boss line.** In lists of three, the small model filled the last item with field names.

## Ideas for later

- Secret exits and bonus rooms on the world map.
- A sidekick the hero can ride.
- Music in a style chosen by the AI.
- Sharing a finished game by link. Games are only saved in the browser today.
