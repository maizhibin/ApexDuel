**English** · [简体中文](../SPOTTER.md) · [Back to Apex Duel](../../README.md)

# Blind spot alerts

During a race, watch the edges of your view. An arrow points toward the side with traffic. In split-screen mode, each driver gets a separate set of alerts.

| Signal | What it means | What to do |
| --- | --- | --- |
| A single yellow arrow, slightly lower on the screen | A car is closing from behind on that side | Check the mirror and leave room for a pass. |
| Two red arrows | A car is alongside or about to draw very close to your side | Hold your line and wait before moving across. |

![A yellow arrow appears in P1's view as P2 approaches](spotter-approach.webp)

![Two cars running side by side, with the alerts clear of the touch paddles and cockpit instruments](spotter-split.webp)

Tap the question mark to open **How to play** and switch **Blind Spot Alerts** on or off. You can also change this while paused. Both drivers share this setting. It starts on and works independently of the racing line. Your browser remembers the setting locally when storage is available.

Alerts cover nearby competitors. City routes also warn you about traffic alongside and just behind you, including on side streets. If several cars are on the same side, you see the most urgent alert. The arrows disappear when the cars clear one another and leave the blind spot. Look at the road for cars directly ahead and use the mirror for cars directly behind. Alerts stay hidden in Time Trial, on the grid, during the countdown, while paused, in replays and after you finish.

## Test coverage

Run `node --experimental-strip-types --test tests/spotter.test.ts` to check car dimensions, relative speed, corner direction, lap boundaries, multiple rivals and race state filtering. Run `pnpm test:browser tests/spotter.spec.ts` to check split-screen and touch layouts, visibility during pauses and replays, and whether the switch setting survives a reload.
