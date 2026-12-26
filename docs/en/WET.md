**English** · [简体中文](../WET.md) · [Back to Apex Duel](../../README.md)

# Visibility in wet races

Choose rain or showers, then switch to the cockpit or windshield view in a GT car or endurance prototype. Follow a rival closely and try moving off their line. Spray from the rear tires hits the glass when you tuck in behind. Once you pull out of the spray, the next wiper sweep starts to clear the view.

![Wet race with cockpit view on the left and windshield view on the right](wet-duel.webp)

![Spray from the car ahead seen through the Nova P1 windshield on the reverse layout of Mirror Lake at night](wet-night.webp)

The game rendered both images at fixed vehicle positions and weather settings with the HUD hidden.

## During and after a shower

- The wiper starts at the base of the windshield, slows near the end of its travel and sweeps back. The arc it clears stays briefly transparent, with a line of water collecting along the outer edge. Each driver's wiper runs independently.
- At low speeds, large drops slide down the glass. As speed builds, airflow pushes them up and outward. The streaks bend as you turn. Wipers, droplets and spray follow race progress and freeze when you pause.
- Rain stops about 42 seconds into each shower cycle. While water remains on the track, cars ahead still throw up spray. The wiper switches to intermittent operation and then parks. In snow it sweeps more slowly to clear meltwater.
- The Formula car keeps its open view, with spray still visible ahead. Chase and front bumper views retain exterior precipitation effects.
- With **Reduce Motion** enabled on your device, the wiper stays parked, a few static drops remain on the glass and nearby spray is disabled.

## Rendering and verification

`rain-state.ts` calculates wiper and droplet state from race time and distance traveled. `glassDarkness` receives the lighting state for day, dusk or night. Lighting affects only the brightness of the drops and spray. In `wet-glass.ts`, the blade's pivot, angle and length also determine when it last swept each point on the glass. A shader approximates droplet shading and highlights without copying the screen image.

`wet-view.ts` shows the windshield and spray after the rear-view mirror and wet-road reflections have rendered, then hides them before the next split-screen view. Both players share one set of windshield and spray resources. Spray from the rear tires of up to five cars ahead takes one draw call per view. Cockpit view reuses the cabin's glass and wiper. Windshield view draws the glass and wiper separately, once each.

When precipitation is forecast, the game warms up unused wet-weather resources on the grid with a 2 × 2 pixel render. This reduces the pause on the first camera change. Clear weather skips these extra draws. The game generates the spray texture locally, so the single-file edition also works offline.

- `node --experimental-strip-types --test tests/wet-weather.test.ts` checks the sweep path, showers, speed, following across the lap boundary, reduced motion and isolation between views.
- `pnpm test:browser tests/wet-views.spec.ts` samples both rendered views during the start countdown to check how visibility changes as the wipers pass through and leave each driver's line of sight.
