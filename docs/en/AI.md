**English** · [简体中文](../AI.md) · [Back to Apex Duel](../../README.md)

# Racing the AI

[Try three laps at Yunfeng International](https://maizhibin.github.io/ApexDuel/?lang=en#race/1/%E4%BA%91%E5%B3%B0%E5%9B%BD%E9%99%85%E8%B5%9B%E9%81%93/forward/clear/day/solo/3/3/adaptive). Select **Apply**, then choose your car. Start with three rivals for a mix of driving styles, or pick five to practice racing in traffic. With four rivals in Split Screen, both players get an aggressive opponent and a more cautious one.

![All four AI levels in Race setup](adaptive-ai.jpg)

## Pick a level

Open **Race setup**, choose the number of AI cars and the level, then select **Confirm**. New saves start on Adaptive. Existing saves keep their selection. In Split Screen, add AI cars first. Time Trial and Free Drive have no AI competitors.

| Level | What to expect |
| --- | --- |
| Easy | Practice the track against slower starters who brake early. |
| Normal | Work on passing a consistent field and compare repeated runs. |
| Adaptive | Each opponent adjusts to the pace you sustain over several clean sections. |
| Pro | Take on the fastest fixed level. Expect later braking and faster cornering on closed circuits. Drivers leave more grip in reserve on rain and snow and use a conservative plan on the streets of Hangzhou. |

## How Adaptive works

- Each race starts fresh. The game times the first 132 m in 22 m sections, then uses 44 m sections. Rivals compare their performance to their assigned player over the same stretch of the same lap. In Split Screen each column follows a different player.
- Each rival accounts for its own current pace when comparing times. The median of the last three ratios limits the effect of a single slow corner. Stops, reversing, spins, substantial impacts, excursions off the road and skipped sections interrupt sampling.
- The pace factor changes by at most five percentage points per second, up to that driver's Pro plan. Drivers can lift on a straight and still brake for bends, traffic and hazards. When either car in a pairing reaches the last 160 m, the rival commits to its current pace factor. Actual speed still depends on the road, weather and traffic.
- Race position and the live gap play no part in setting the pace. A mistake can cost you time and a good drive can put you clear of the field. Rivals still check physical distances to draft, pass and avoid collisions.

## Cars and overtaking

Drivers share the player's steering, tires, braking, drafting and collision physics. The game never changes a car's power, grip or position to close a gap. If you raise your car's speed limit above stock, Pro and Adaptive rivals in your column can enter with the same upgrade. Lowering your own limit leaves rivals at their factory settings.

When racing a single GT rival on Adaptive or Pro, the game looks up [factory reference laps](MEDALS.md) for the route, direction and weather. It selects another GT as close as possible to a target 1% quicker than your stock car. The target applies only to car selection. Larger grids keep their usual mix of cars in each class.

Drivers vary their starts, lines, braking points and overtaking decisions. Each estimates corner speeds about every 4 m, then works backward to find a braking point using gradient, banking, tire grip and the braking force left while turning. Hiding the racing line affects only the display.

On straights, drivers use the slipstream before looking for room to pass. When a car stops at an angle, drivers allow for how far its nose and tail extend across the road. In tight corners on the Nordschleife they slow down earlier and check for barriers and gravel before using a shoulder. During sudden evasive maneuvers they account for weight distribution and the direction of the bend as they unwind the steering. A car sliding onto the verge lifts off the throttle. A blocked lane, large closing speed or sudden cut-in can still cause contact.

## Reproduce the measurements

```sh
node --experimental-strip-types --test tests/ai-pace.test.ts tests/ai-racecraft.test.ts
APEX_PACE_REPORT=1 node --experimental-strip-types --test --test-name-pattern='pace comparison' tests/ai-pace.test.ts
APEX_AI_REPORT=1 node --experimental-strip-types --test --test-name-pattern='AI simulation report' tests/ai-racecraft.test.ts
APEX_AI_REPORT=1 node --experimental-strip-types --test tests/ai-obstacles.test.ts
pnpm test:field --quick
```

The second command puts four repeatable driving policies in the P1 slot against three opponents. It covers 13 forward layouts, four weather presets and two opponent levels for 416 one-lap races. Grand Prix tracks use Formula cars. The other tracks use an M4 for P1. After P1 passes 50 m, the test checks the timing tower every half second for any rival less than 1.5 seconds away. Each percentage averages the share of close samples across 52 races, weighting each race equally.

| Scripted P1 | Close racing on Normal | Close racing on Adaptive | P1 wins on Adaptive |
| --- | ---: | ---: | ---: |
| Easy | 1.7% | 92.0% | 20 / 52 |
| Normal | 90.1% | 98.3% | 25 / 52 |
| Original Pro benchmark | 57.7% | 95.8% | 35 / 52 |
| Updated Pro | 48.5% | 96.0% | 37 / 52 |

For an isolated flying lap on stock settings, Pro improved from 50.22 to 47.44 seconds in an M4 at dry Yunfeng, from 107.94 to 103.59 seconds in a Formula car at dry Silverstone and from 464.75 to 452.58 seconds in an M4 on the wet Nordschleife. [Time Trial medals](MEDALS.md) still use the original benchmark.

The third command runs 384 chases on straights at Monza and the Nordschleife. In 301 attempts the trailing car gained a lead of more than 6 m and held it for 0.7 seconds before the end of the straight. In 104 additional one-lap races at fixed levels, all 468 rivals finished with players parked on the grid. The test recorded 31 contacts, including street traffic in Hangzhou. Repeated contact between the same two cars within 0.4 seconds counts once.

The fourth command tests the first bend of each original circuit in both directions. One M4 stops at the entry, midpoint or exit. Another approaches from 120 m behind at about 112 km/h. Across three weather presets, five lateral positions and ten parking angles, all 6,300 passes cleared the stopped car without touching the grass.

The same command rotates all 17 models through both roles and adds passing showers. With the stopped car angled 30° or 50° in either direction at the center of the road, all 11,424 passes cleared it without contact.

The last command checks 832 three-lap races with [full grids in both directions](CIRCUITS.md). With the players parked again, 3,744 rivals completed 11,232 laps. These simulations compare repeatable inputs. They cannot predict human win rates or how a race will feel.
