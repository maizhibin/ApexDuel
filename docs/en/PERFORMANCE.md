**English** · [简体中文](../PERFORMANCE.md) · [Back to Apex Duel](../../README.md)

# Rendering a six-car field

Chase view draws distant opponents. Cockpit view adds a rear-view mirror. In rain, each split-screen view also needs road reflections. Previously, even a tiny reflection submitted every triangle in the car's spokes, tires and body panels.

## Choosing detail for each view

- Nearby cars, the car the camera follows and garage previews use the original models. For distant bodywork, the renderer selects a smaller triangle index buffer based on projected size. Paint, normals, textures and race numbers stay intact. Each split-screen view tracks its own switching distance to avoid flicker when the gap between cars fluctuates.
- In mirrors and wet-road reflections, the renderer can batch untextured trim and use simpler wheels for rivals more than 8 m away. All four wheels still follow the actual steering angles and the separate front and rear rotation speeds. When a replay follows an AI driver, the selected car becomes the camera's reference.
- Both detail levels warm up before the start. This avoids uploading full models of distant cars on the first switch to cockpit view. Single-car time trials generally skip the second set of geometry. West Lake uses simpler shadow casters on touch devices while retaining the full visible car. GT and prototype cockpit shadows update when the light direction, steering wheel, wiper or layout changes. The Formula car keeps dynamic shadows for its exposed front wheels.

## Comparing builds on the same machine

The baseline was the [custom livery build at 07ea8ea](https://github.com/maizhibin/ApexDuel/commit/07ea8ead021d6948c2442f3b1e202ac2463c8425). Tests ran on an Apple M1 Max with macOS 27.3.1 and Chrome 159.0.8154.113 at 1280 × 720 and a device pixel ratio of 1. Run order was old, new, new, old. Each run sampled 96 moving frames per scene. Medians use the combined 192 frames per build. Each cell shows the baseline followed by the new result.

| Scene | Draw calls | Triangles | CPU submission (ms) | Synchronous frame (ms) | Synchronous P90 (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Yunfeng International, six cars, rain, split-screen cockpit | 1,502 → 1,066 | 2,185,560 → 1,116,129 | 7.1 → 5.1 | 13.1 → 9.1 | 16.7 → 13.9 |
| Yunfeng International, six cars, rain, solo cockpit | 835 → 607 | 1,301,368 → 693,571 | 4.2 → 3.2 | 8.6 → 8.1 | 10.8 → 12.6 |
| Yunfeng International, six cars, clear, split-screen cockpit | 918 → 654 | 1,304,770 → 886,763 | 3.9 → 3.6 | 9.0 → 7.2 | 12.8 → 11.9 |
| Nürburgring Nordschleife, six cars, rain, split-screen cockpit | 1,484 → 1,053 | 2,190,576 → 1,126,591 | 8.6 → 6.2 | 15.2 → 12.2 | 19.0 → 17.1 |
| Star Harbor, six cars, rain, split-screen chase | 1,687 → 1,217 | 2,756,910 → 1,608,312 | 7.8 → 5.5 | 13.6 → 9.2 | 17.3 → 14.5 |
| Mirror Lake, six cars, night rain, windshield and front bumper | 1,500 → 1,021 | 2,466,118 → 1,306,354 | 7.2 → 5.3 | 12.1 → 9.0 | 16.6 → 13.4 |
| Yunfeng International, single-car time trial, rain, cockpit | 281 → 281 | 223,204 → 223,148 | 1.5 → 1.4 | 4.2 → 3.9 | 8.9 → 8.8 |

A synchronous read of one pixel after each render captures CPU submission time plus the wait for the GPU. This deliberately synchronized test excludes input, AI, sound and screen compositing. Use the numbers to compare builds in the same environment. They do not predict in-game frame rates or phone performance.

The solo cockpit scene in rain had a higher P90 in this run. Across seven captures at fixed times, full-image SSIM was at least 0.9994. Small differences remained in distant spokes and trim.

A follow-up test of the solo cockpit in rain ran two more 240-frame passes per build in the order new, old, old, new. The baseline P90 values were 10.2 and 10.3 ms. The new build recorded 10.6 and 10.0 ms. The slower frames showed no consistent trend, so the table retains the original variation. Both comparisons showed a drop from 835 to 607 draw calls for this scene.

A separate test disabled idle callbacks and started both players in chase view with four AI cars. Both players switched to cockpit view together after the start. The switch frame created zero graphics buffers in both clear weather and rain. It linked one shader program in clear weather and none in rain. The extra model processing and uploads happen mainly during loading and on the grid.

## Reproducing the benchmark

Use the project's Playwright dependency. Install Chromium or set `PLAYWRIGHT_EXECUTABLE_PATH`. Run these commands from the repository root.

```sh
node scripts/render-benchmark.mjs
FRAMES=240 node scripts/render-benchmark.mjs solo duel
```

By default, the script starts a local Vite development server and shuts it down after the test. Set `BENCH_URL` to an existing development server for this project to compare two branches with the same script. The script fixes car positions, views and frame sequences. Alternate build order between runs and close other graphics-intensive applications.

The first-switch regression test in [expansion.spec.ts](../../tests/expansion.spec.ts) counts graphics buffer and shader program creation with idle callbacks disabled. It covers split-screen in clear weather and a full grid in rain.

## West Lake on touch screens

[West Lake](WEST-LAKE-ART.md) has denser trees and more individually modeled buildings. The renderer computes world transforms for static streets, facades, landmarks and shores at load time. Traffic, signals and pedestrians keep updating. Both players share the tree models and only the nearby instances update. Each driver has a local shadow map that refreshes after 28 m of travel or a change to the sun direction or textures.

On touch screens, West Lake caps the effective pixel ratio at 1.56 and the drawing buffer at about 1.12 million pixels. This test compares the settings each build selects for the same screen. The old buffer was 1688 × 780 and the new buffer is 1316 × 608.

| Baseline → current | Draws per frame | Triangles per frame | Median ms | P95 ms |
| --- | ---: | ---: | ---: | ---: |
| WebKit 27.2 | 291.6 → 293.5 | 350,642 → 281,559 | 3.87 → 3.93 | 5.27 → 5.50 |
| Chrome 159 | 291.7 → 293.5 | 350,643 → 281,561 | 3.97 → 4.00 | 5.36 → 5.34 |

Playwright simulated an 844 × 390 touch viewport at a device scale factor of 3 on an Apple M1 Max. The [original Beishan section](https://github.com/maizhibin/ApexDuel/commit/1e18aa6c5ac4409e4e920525bb737bf789698c2a) is the baseline. Each browser ran the old, new, new and old builds in that order. Each run covered the same 15 scenes along Beishan Street, Yan’an Road, Nanshan Road and Yanggong Causeway, including rain, night, split screen and reverse. With normal traffic, the cars travel 0.6 m per frame. Each scene has 24 warm-up frames and 120 samples. Each frame runs two physics ticks, renders and reads back one pixel synchronously. The table averages the per-scene statistics across both runs of each build. The timing columns average the per-scene medians and 95th percentiles. This excludes initial loading and screen composition. Phone frame rates and thermal behavior require device testing.

Run the [West Lake benchmark](../../scripts/lake-benchmark.mjs) using an installed Playwright WebKit or Chromium browser. Set `WEBKIT_EXECUTABLE_PATH` or `PLAYWRIGHT_EXECUTABLE_PATH` to select an executable. Use `BENCH_URL` to target a different revision's Vite development server. The default starts a temporary server for the current revision.

```sh
node scripts/lake-benchmark.mjs webkit
node scripts/lake-benchmark.mjs chromium
```

[Scene tests](../../tests/lake-scene.test.ts) check texture sizes, tree placement and shadow caching. The [free drive test](../../tests/city.spec.ts) disables idle callbacks and counts new graphics buffers and shader programs on the first change from the cockpit to a scenic stop.
