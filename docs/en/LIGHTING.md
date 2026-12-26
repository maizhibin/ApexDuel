**English** · [简体中文](../LIGHTING.md) · [Back to Apex Duel](../../README.md)

# Time of day, headlights and track lighting

Tap the circuit name on the home screen. Choose day, dusk or night under **Time**, then select clear weather, rain, snow or showers. The time of day stays fixed throughout the race. To see sunset reflected in standing water, choose dusk and showers. The rain stops about 42 seconds after the start, and the reflections linger as the track dries.

![Cars and trackside scenery reflected in the wet road at dusk after a shower](../dusk.webp)

## Using the headlights

Headlights default to automatic under **Tires & Tuning** in the garage. They come on at dusk, at night and in snow. In daylight, rain or deep standing water also triggers them. Each driver can switch their lights on or off independently and return to automatic mode from the pause menu. AI drivers follow the same weather rules.

| Input | Toggle headlights |
| --- | --- |
| Keyboard | H for P1, J for P2 |
| Controller | X on your own controller |
| Touch | Tap the headlight icon. On small screens, use the pause menu. |

Headlights illuminate the road, barriers and precipitation in the beam. Braking casts a red glow beneath the rear of the car even with the headlights off. Time of day affects lighting and visibility only. Weather and vehicle state still determine standing water, tire grip and the racing line.

![The same stretch of road in night rain, with track lights, headlights and red reflections from the rear lamps](../night-rain.webp)

## Rendering

- The sky, paintwork, cockpit and road share a light direction. At dusk the low sun warms the backlit ridges and haze while shadows retain the cooler tones of the sky. Rain and snow obscure the sun and moon and soften shadows.
- Trees and fixed scenery share a static shadow map up to 1536 × 1024 pixels. The renderer redraws it as needed when the circuit or main light direction changes, or when the graphics context is restored. Both split-screen views share the map. Cars also have moving close-range shadows and contact shading beneath the tires.
- Body reflections sample the sky and buildings around the grid. During showers, major changes in cloud cover refresh that sample. Wet-road reflections follow the slope beneath each driver's car and render at up to 725 × 410 pixels per view. The renderer skips them on dry roads. On sharply changing gradients, each reflection approximates the surface with a local plane.
- The sky and trees use [textures bundled with the game](ART.md), including in the single-file offline edition.

![Split-screen at dusk with a cockpit view on the left and chase view on the right](dusk-duel.webp)

The game renderer captured these images at fixed vehicle positions and weather settings with the HUD hidden.

## Verification

Run `node --experimental-strip-types --test tests/conditions.test.ts tests/lighting.test.ts` to check automatic lights across times of day, grip, environment reflection updates and shadow coverage. Run `pnpm test:browser tests/lighting.spec.ts` to check rendered color changes in both split-screen views and independent headlight controls.
