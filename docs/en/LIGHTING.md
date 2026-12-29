**English** · [简体中文](../LIGHTING.md) · [Back to Apex Duel](../../README.md)

# Time of day, headlights and track lighting

Select a circuit and open **Race setup**. Choose day, dusk or night under **Time**, then select clear weather, rain, snow or showers. The time of day stays fixed throughout the race. To see sunset reflected in standing water, choose dusk and showers. The rain stops about 42 seconds after the start, and the reflections linger as the track dries.

![Cars and trackside scenery reflected in the wet road at dusk after a shower](../dusk.webp)

## Try the Nordschleife

[Dusk chase](https://maizhibin.github.io/ApexDuel/?lang=en#race/1/%E7%BA%BD%E5%8D%9A%E6%A0%BC%E6%9E%97%E5%8C%97%E7%8E%AF/forward/clear/dusk/solo/1/3/adaptive) · [Daylight through the trees](https://maizhibin.github.io/ApexDuel/?lang=en#race/1/%E7%BA%BD%E5%8D%9A%E6%A0%BC%E6%9E%97%E5%8C%97%E7%8E%AF/forward/clear/day/solo/1/3/adaptive) · [Night rain](https://maizhibin.github.io/ApexDuel/?lang=en#race/1/%E7%BA%BD%E5%8D%9A%E6%A0%BC%E6%9E%97%E5%8C%97%E7%8E%AF/forward/rain/night/solo/1/3/adaptive) · [Split screen](https://maizhibin.github.io/ApexDuel/?lang=en#race/1/%E7%BA%BD%E5%8D%9A%E6%A0%BC%E6%9E%97%E5%8C%97%E7%8E%AF/forward/clear/dusk/duel/1/2/adaptive)

Start at T13 and watch the sunset move across the rear wing and wheel arches around Hatzenbach. As you enter the trees, shadows cross the body, cockpit and road together. The rear lamps stay bright. In split screen, each driver sees the light at their own position, even when the cars are kilometers apart.

![Low sunlight on the side glass and rear fender at Hatzenbach](../ring-dusk.webp)

From chase view, tap the camera button twice or press C twice for P1 or M twice for P2. In windshield view, watch the sky and trees sweep across the hood around 6.5 km into the lap. On a rainy night, close the gap to see the glow from the car ahead.

![The tree canopy and sky reflected on the hood in windshield view](../ring-hood.webp)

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
- At the Nordschleife each driver has a local shadow map for trees, barriers and terrain that updates after about 24 m of travel. Paint and glass blend two adjacent environment samples. On desktop the samples are about 16 m apart and the shadow map is at most 2048 × 2048. Touch devices use about 24 m spacing, a 1024 × 1024 cap, simpler light shafts and no lens bloom.
- The distant ridges use the circuit's existing terrain data from about 480 m to 2.4 km away with an estimated 16 m tree canopy. Nearby reflections approximate parallax. Neighboring cars' lamps contribute separately. Other venues can opt in via [localLighting](../../src/render/daylight.ts) after checking terrain coverage and material assignments.
- On other circuits, trees and fixed scenery share a static shadow map up to 1536 × 1024 pixels. The renderer redraws it as needed when the circuit or main light direction changes, or when the graphics context is restored. Both split-screen views share the map. West Lake has an additional near-field pass. Cars also have moving close-range shadows and contact shading beneath the tires.
- On every circuit the base reflections sample the sky and buildings around the grid. During showers, major changes in cloud cover refresh that sample. Wet-road reflections follow the slope beneath each driver's car and render at up to 725 × 410 pixels per view. The renderer skips them on dry roads. On sharply changing gradients, each reflection approximates the surface with a local plane.
- The sky and trees use [textures bundled with the game](ART.md), including in the single-file offline edition.

![Split-screen at dusk with a cockpit view on the left and chase view on the right](dusk-duel.webp)

The game renderer captured these images at fixed vehicle positions and weather settings with the HUD hidden.

## Verification

Run `node --experimental-strip-types --test tests/conditions.test.ts tests/lighting.test.ts tests/track-light.test.ts` to check automatic lights across times of day, grip, environment reflection updates and shadow coverage. Run `pnpm test:browser tests/lighting.spec.ts` to check rendered color changes in both split-screen views, independent headlights and switching circuits after a graphics context restart.
