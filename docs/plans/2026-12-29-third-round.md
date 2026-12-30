# Third round: games that differ

The problem: every generated game played the same. It had the same tune, the same power-ups, and the same movement.

## Decisions

- **Fixed menus, not generated rules.** The engine supports 30 superpowers, 6 feels, 12 grooves, 10 instruments, and
  8 scales. The AI picks from them, so every possible game can be tested.
- **Crystals, not locked areas.** Each level has three bonus crystals that open when a power is used beside them.
  Secret areas that need one power would have to be built 30 ways.
- **Songs are recipes.** The model writes notes, and the browser plays them. This adds almost nothing to the cost.
- **The story format is flat.** With the design nested one level deeper, the model often forgot the last bracket and
  wrote blanks until it ran out. That failed 6 of 16 test stories. After the change, 20 of 20 worked.

## Ideas for later

- More kinds of boss. Every game still uses the same three fights.
- Goals other than reaching the boss, such as a chase or a rescue.
