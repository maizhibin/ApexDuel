**English** · [简体中文](../AURORA.md) · [Back to Apex Duel](../../README.md)

# Aurora Bay

Open **Race setup → Originals** and select **Aurora Bay** at the bottom. For a first lap, try a clear night in windshield view. As you pass the start lights, look for the lighthouse on the shore and the aurora above it. You can also see the curtains of light from the cockpit. To learn the braking points, try daylight with automatic tire selection and the racing line on.

![Six in-game views of Aurora Bay showing a lighthouse at night, the daytime braking zone, the fishing village in reverse, a coastal bend at dusk, the summit at night and the coast in falling snow](../aurora-fjord.webp)

These images combine captures from the game's WebGL renderer. The car was placed at specific distances around the lap with the HUD hidden. The game draws the aurora, sea ice and lighthouses in real time.

## A lap of the island

This fictional closed circuit runs for **4.390 km**. Its highest point is **78 m** above the start line on the west coast. Both directions use the same start line. The summit, fishing village and lighthouses make useful landmarks either way.

| Distance, forward layout | Driving notes |
| --- | --- |
| 0–0.55 km | The long straight runs through the fishing village. The climb starts just past the lighthouse. As you near the ridge, look ahead for the braking boards before the right-hander. |
| 0.55–1.73 km | Descend along the north shore with sea ice on your left, then climb inland. Through the linked bends, leave room to set up for the next turn. |
| 1.73–2.93 km | A brief dip leads into another climb, peaking at a gradient of about 9.3%. The east coast lighthouse stands near the high point. Beyond the crest, a shallow saddle leads into the second hairpin section. |
| 2.93–4.39 km | The long descent reaches about 9.5% at its steepest. Settle the car on exit and slow down early for the tight right at the bay. Pass the last lighthouse and rejoin the start straight. |

In reverse, the fishing village appears on your right near the start, with the southern lighthouse ahead. The last tight right becomes a left, and the long descent becomes a sustained climb. AI braking distances, the racing line and the map follow the selected direction.

## Weather and visibility

- On clear nights, the nearer curtains glow green and the more distant layers shade into blue and violet. They move slowly with race time and dim under rain or snow clouds. Daylight reveals the layers in the ice and the contours of the mountains. The lighthouse beams start sweeping at dusk.
- Blue-white and warm light strips mark the barriers on both sides. The green, yellow and red arrows on the road still mean accelerate, lift and brake. You can turn the racing line off independently.
- Ice and snow cover the shoreline. Grip on the track follows the weather you select. Try **Racing Slicks** in clear weather and **Snow Tires** in snow. With **Reduce Motion** enabled on your device, the aurora, ripples and lighthouse beams stay still.
- Aurora Bay is available in solo races against AI, split-screen duels and time trials. The existing cup schedule is unchanged. The web and offline versions include the same layout and scenery, with no extra texture downloads.

## Implementation and checks

[Control points and elevation data](../../src/game/original-routes.ts) define the climbs and descents by distance along the circuit. The [coastal terrain](../../src/game/terrain.ts) drops below sea level beyond the barriers. The [scene renderer](../../src/render/fjord.ts) batches icebergs, sea ice, cedars and light strips by area. Two intersecting planes with [procedural textures](../../src/render/fjord-textures.ts) form each cedar. Lighthouse beams use transparent geometry so objects in front can block the light.

The [aurora shader](../../src/render/aurora.ts) samples a noise texture while drawing the sky. The game generates the texture on the first visit to Aurora Bay. Both views share the texture and clock, avoiding an extra full-screen pass.

- `node --experimental-strip-types --test tests/aurora.test.ts tests/circuits.test.ts tests/cup.test.ts` checks clearance in both directions, lighthouse placement, coastal elevations, gradients, driving and cup compatibility.
- Run `pnpm build`, then `pnpm exec playwright test tests/aurora.spec.ts`. The browser test compares rendered night skies, checks that the aurora disappears when switching back to another track, and verifies that a reverse time trial restores its settings and starts correctly.
