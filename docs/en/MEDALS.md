**English** · [简体中文](../MEDALS.md) · [Back to Apex Duel](../../README.md)

# Time Trial medals

Choose **Time Trial** on the grid and open **Personal best** to see the three targets. Each lap begins with Gold. Pass its time and the panel switches to Silver, then Bronze. If you miss Bronze, you can keep driving. Crossing the line brings back Gold. Matching the displayed millisecond counts.

![Two laps at Skywing Speedway. Lap two was fastest, but the best second sector came from lap one.](trial-medals.webp)

Timing starts from rest on lap one. Each flying lap begins the instant you cross the line. Pause and choose **End session** to review the fastest completed lap and its medal. Here lap two took 37.473 seconds, 0.031 seconds short of Gold. S1 and S3 came from lap two, S2 from lap one. The sectors keep independent records. Only a complete lap earns a medal. A clean lap earns a separate mark.

Choose **Best lap** to follow the full lap or **Best sectors** to restart the ghost at each timing gate. Completed sectors can set records even if you stop before the end of the lap. Older lap records on the same layout can still supply sector ghosts. The [four revised Grand Prix circuits](GRAND-PRIX.md) use 2026 FIA timing gates and have separate records from the old layouts. A slower attempt never overwrites a faster record. Each trace holds up to about 24 minutes. Sessions have no time or lap limit.

## How targets are set

Each car runs every circuit in both directions in clear weather, rain, snow and showers. A single benchmark driver using the original Pro settings starts from rest under Time Trial rules with factory tuning, automatic tire selection and the default assists. Adaptive and the updated Pro level leave medal times unchanged. Time Trial on the Hangzhou West Lake Loop always removes street traffic and keeps the racing line on the right half of the road. The script uses the game's physics and timing logic to simulate each run step by step and checks that every lap is clean. The 13 circuits and 17 cars yield 1,768 reference times.

| Medal | Percentage of reference time | Pace |
| --- | ---: | --- |
| Gold | 112% | Close to Normal AI pace, with room for small mistakes |
| Silver | 130% | A little faster than a typical Easy AI driver |
| Bronze | 160% | Time to learn the braking points and racing line |

A further 624 laps tested the M4, Formula car and Orion at Normal and Easy difficulty across every route and weather setting. Normal AI times ranged from 106.7% to 112.2% of the matching benchmark time, with a median of 108.6%. Easy AI times ranged from 124.4% to 139.9%, with a median of 130.9%. These runs helped set the difficulty. They give no measure of how often human players win each medal.

The script rounds each reference time to the nearest millisecond. The game multiplies that value by the medal percentage and rounds the result to the nearest millisecond again. The targets stay the same when you change the speed limit, tires, assists, transmission or time of day. Improving your personal best also leaves the targets unchanged.

## Check and regenerate the reference times

The static table in `src/game/trial-references.ts` follows circuit order, with the forward route first and reverse second. Each row contains times in milliseconds in the car and weather order listed at the top of the file. The web and offline editions both look up the times directly, so your device never needs to run the reference simulations.

After changing the physics, cars, weather, routes or AI, run the command with `--check` first. If the differences look right, run it again without that flag, review the table changes and run the tests.

```sh
node --experimental-strip-types scripts/trial-references.mjs --check
node --experimental-strip-types scripts/trial-references.mjs
node --experimental-strip-types --test tests/medals.test.ts tests/trial.test.ts
```
