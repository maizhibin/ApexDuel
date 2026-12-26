**English** · [简体中文](../AI.md) · [Back to Apex Duel](../../README.md)

# How the AI races and how to test overtaking

## How drivers choose a line

- AI drivers control only the steering and pedals. They use the same tire, steering, braking, collision, slope and slipstream physics as human drivers. Falling behind gives them no extra power, grip or help with track position.
- The three difficulty levels change reaction time at the start, throttle use, cornering speed and braking margins. Drivers at the same level also have distinct styles. In identical cars, AI 1 aims for the highest cruising speed. AI 2 and AI 4 take fewer risks, AI 3 tends to brake late, and AI 5 uses more of the track width. Restart with the same grid to reproduce the same mix of styles.
- In the dry, drivers use the game's racing line even if you hide it on screen. They leave more room at the apex and curbs in rain or snow, based on the grip their tires can deliver. As the track dries after a shower, they gradually close that gap. Drivers estimate a speed limit about every 4 m around the lap and work backward from upcoming corners to find braking points. The calculation accounts for gradients and the grip left for braking while steering.
- When there is room, drivers tuck in behind the car ahead to catch its slipstream on corner exits and straights. They drop back before braking zones. Relative speed, car dimensions and sideways movement help them predict the space on each side. Once committed to a pass, they stay on that side until the rear of the car clears the other driver. While the cars overlap, leaving room takes priority. The calculation uses their physical gap on the circuit, including across the start/finish line and when lapping slower cars.
- Drivers slow down before going around a stopped car in a corner. If a much slower car suddenly appears close ahead, they brake hard and ease off as they turn. Tire grip and steering response still limit what they can do. A short gap, a rival squeezing them or a completely blocked track can still cause contact.

## Reproduce the tests

Run these commands from the repository root with a supported version of Node.js.

```sh
node --experimental-strip-types --test tests/ai-racecraft.test.ts
APEX_AI_REPORT=1 node --experimental-strip-types --test --test-name-pattern='AI simulation report' tests/ai-racecraft.test.ts
```

The first command tests side-by-side passes, gaps across the lap boundary, stopped cars in corners, emergency maneuvers in snow, changing weather and differences between drivers. It also checks that AI inputs stay the same whether a distant human driver is several hundred meters ahead or behind.

The second command runs just the fixed chase and full-lap simulations. The results below come from a version with 11 circuits and 17 cars. For the baseline, the only change was to use `src/game/ai.ts` from commit `2caf441`.

| Measurement | Baseline | Updated AI |
| --- | ---: | ---: |
| Successful passes on a straight | 98 / 384 | 306 / 384 |
| Chases with an impact or a wheel on the curb | 0 | 0 |
| AI finishers across 88 one-lap races | 396 / 396 | 396 / 396 |
| Car-to-car contact events | 309 | 0 |
| Races in which a stationary player was pushed off the grid spot | 2 | 0 |
| Total time AI cars spent with wheels on grass (s) | 585.52 | 0.00 |
| Mean of each race's average AI finish time (s) | 145.28 | 146.01 |

The chases start on straights at Monza and the Nürburgring Nordschleife. The two AI cars start at 54 and 55.5 m/s, separated by 12, 18 or 26 m. The following car must get more than 6 m ahead and hold that lead for 0.7 s before the straight ends. The tests cover Normal and Pro difficulty, four weather settings, four driving styles for the lead car, and GT and Formula grids. When the cars are closely matched, the straight can be too short to finish the pass.

The one-lap tests combine every circuit and four weather settings with two grids. The Solo grid has a Mustang and five AI rivals. The Split Screen grid has an M4, a Formula car and four AI rivals. Difficulty and direction rotate, and the player cars receive no inputs. The test detects contact from the collision system's position corrections for pairs of cars. Repeated contact between the same pair within 0.4 s counts as one event. Time on grass accumulates per car, frame by frame. You can also run these tests on versions with fewer circuits. The race count changes with the number of circuits.

To rerun the baseline, use a checkout whose local Git history includes `2caf441`. These commands copy the current circuits, cars and test file to a temporary directory and replace only the AI implementation there.

```sh
sample=$(mktemp -d)
mkdir -p "$sample/src" "$sample/tests"
cp package.json "$sample/"
cp -R src/game "$sample/src/"
cp tests/ai-racecraft.test.ts "$sample/tests/"
git show 2caf441:src/game/ai.ts > "$sample/src/game/ai.ts"
APEX_AI_REPORT=1 node --experimental-strip-types --test --test-name-pattern='AI simulation report' "$sample/tests/ai-racecraft.test.ts"
```

These samples cover common situations. They leave some combinations of cars, setups and player inputs untested. Rendering frame rate falls outside the scope of these simulations.
