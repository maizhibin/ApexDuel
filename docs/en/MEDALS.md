**English** · [简体中文](../MEDALS.md) · [Back to Apex Duel](../../README.md)

# Time Trial medals

Choose **Time Trial** on the grid and open **Personal best** to see the Gold, Silver and Bronze targets. Once you have a personal best, the button shows your time. During a lap, the timing panel at the top left shows the next target. Aim for Bronze on your first run. After Gold, race your own ghost.

![Silver on a first lap at Skywing Speedway, 3.933 seconds short of Gold](trial-medals.webp)

The results screen awards a medal for the lap you just finished. **Personal best** uses your personal best, so a slower lap never costs you a medal. Both screens compare times to the displayed millisecond. Matching the target counts. A clean lap earns a separate mark. Older records can earn medals even if they have no ghost data. The game calculates medals from existing records and keeps the same record categories and save format.

## How targets are set

Each car runs every circuit in both directions in clear weather, rain, snow and showers. A single Pro AI driver starts from rest under Time Trial rules with factory tuning, automatic tire selection and the default assists. Time Trial on the Hangzhou West Lake Loop always removes street traffic and keeps the racing line on the right half of the road. The script uses the game's physics and timing logic to simulate each run step by step and checks that every lap is clean. The 13 circuits and 17 cars yield 1,768 reference times.

| Medal | Percentage of reference time | Pace |
| --- | ---: | --- |
| Gold | 112% | Close to Normal AI pace, with room for small mistakes |
| Silver | 130% | A little faster than a typical Easy AI driver |
| Bronze | 160% | Time to learn the braking points and racing line |

A further 624 laps tested the M4, Formula car and Orion at Normal and Easy difficulty across every route and weather setting. Normal AI times ranged from 107.4% to 112.2% of the matching Pro time, with a median of 108.8%. Easy AI times ranged from 126.1% to 139.9%, with a median of 131.5%. These runs helped set the difficulty. They give no measure of how often human players win each medal.

The script rounds each reference time to the nearest millisecond. The game multiplies that value by the medal percentage and rounds the result to the nearest millisecond again. The targets stay the same when you change the speed limit, tires, assists, transmission or time of day. Improving your personal best also leaves the targets unchanged.

## Check and regenerate the reference times

The static table in `src/game/trial-references.ts` follows circuit order, with the forward route first and reverse second. Each row contains times in milliseconds in the car and weather order listed at the top of the file. The web and offline editions both look up the times directly, so your device never needs to run the reference simulations.

After changing the physics, cars, weather, routes or AI, run the command with `--check` first. If the differences look right, run it again without that flag, review the table changes and run the tests.

```sh
node --experimental-strip-types scripts/trial-references.mjs --check
node --experimental-strip-types scripts/trial-references.mjs
node --experimental-strip-types --test tests/medals.test.ts tests/trial.test.ts
```
