**English** · [简体中文](../ENGINE.md) · [Back to Apex Duel](../../README.md)

# Engine and track sounds

[Listen to a 36-second stereo sample](../trackside.mp3). The first two clips follow the race simulation and camera changes. The last two use controlled conditions for comparison. The game synthesizes all sounds in real time and never loads this sample during play.

| Start | What to listen for |
| --- | --- |
| 00:00 | A Huracán from the start lights through the first upshifts. The view moves into the cockpit at 8 seconds. |
| 00:10 | A BMW M4 in a pack during showers, switching to the windshield and then the front bumper. |
| 00:18 | Braking, sliding, curbs, gravel, impacts and tires clearing water. |
| 00:26 | Split-screen racing. The AMG on the left and the Huracán on the right accelerate in turn. |

On the grid, tap the car name to [choose a car](VEHICLES.md). Start a race and blip the throttle during the countdown. Accelerate flat out through the first two gears, then lift and brake. Listen for the launch revs, the brief cut in power on each upshift, the exhaust on overrun and the throttle blips on downshifts. The speaker button on the grid or in the pause menu toggles sound.

To compare engines, start with the BMW M4's straight-six and turbo blow-off, then try the uneven exhaust pulses of the Mercedes-AMG GT3's V8. The Huracán's V10 sounds brighter at high revs, while the Formula car shifts up in quicker succession. The game shapes each car's sound from its engine and vehicle parameters.

## Camera views and opponents

Press **C** for P1 or **M** for P2, or tap the camera button, to compare views on the same stretch of track. Hold **Shift** while pressing the key to cycle backwards.

| View | What changes |
| --- | --- |
| Chase | Exhaust, upshifts and lift-off are clearest here. A good view for comparing cars. |
| Cockpit | The enclosed cabin softens wind noise and the high end of the exhaust, bringing out the gearbox whine. |
| Windshield | You still hear the cabin's mechanical sounds, with brighter wind and intake noise from the front. |
| Front bumper | The exhaust recedes behind you. Tire spray and airflow at speed stand out. |

The Formula car has an open cockpit, so you still hear the oncoming air. In split-screen, P1 pans slightly left and P2 slightly right, and each player can choose a different view. In solo races, the pitch, stereo position and volume of nearby rivals change as they approach, draw alongside and move away. In a time trial you hear only your own car.

## Listening for grip

- Light and heavy braking produce different friction sounds. ABS intervention adds a short judder. The more the tires slide sideways, the louder they squeal.
- When the outside wheels touch a red-and-white curb, the rumble pulses faster as speed rises. Run wide beyond the curb and you'll hear gravel hitting the floor. Collisions have a separate body impact sound that follows the force of the hit.
- Standing water can linger after a shower. The sound of tires clearing water fades as the road dries. On snow, rolling noise is rougher and tire squeal is quieter. Wind noise drops in another car's slipstream.

## Implementation and testing

The [sample generator](../../src/game/engine-samples.ts) builds intake and exhaust pulses over the two crankshaft revolutions of a four-stroke cycle. Cylinder count, redline, engine layout and exhaust routing shape the tone. The core sound stays in phase across channels so it survives a phone's mono mix. The [driving feedback mix](../../src/game/sound-mix.ts) reads engine speed, pedals, gear, tire position, lateral slip and water on the road.

The [Web Audio mixer](../../src/game/sound.ts) caches each car's sound on demand and tracks up to two cars at once. Changing views adjusts the mix parameters. Pausing, muting or ending a race fades the sound out before suspending the audio context. The standalone file uses the same synthesizer and needs no audio downloads.

Run `node --experimental-strip-types --test tests/sound.test.ts` to check firing-frequency components across the garage, mono playback, camera views, curbs, braking, residual water and opponent selection.

For listening comparisons, pass an `OfflineAudioContext` to `raceMixer`. Update the same race object frame by frame and call the returned function `mix(race, muted, views, seconds)` in chronological order. Call `startRendering()` at the end to obtain the stereo waveform.
