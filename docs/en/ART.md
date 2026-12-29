**English** · [简体中文](../ART.md) · [Back to Apex Duel](../../README.md)

# Game art and assets

The cars, liveries, circuits, barriers, grandstands, pit buildings, gantries and Ferris wheel are built in Three.js. The game draws road surfaces, signs, tires and car shadows locally on a canvas.

Paint, glass and metal reflect the track environment. The garage uses a separate environment lit by strip lights. The game generates ambient occlusion around the wheel arches, along the lower body and under the rear wing when it builds each car. Shadows from directional lighting shift across the body and cockpit as the car changes heading.

The steering wheel, gloves, instruments, windshield, pillars and roll cage are separate pieces of foreground geometry. A camera at the driver's seat provides the forward view. Each car in cockpit view also has a rear-facing camera that renders the same 3D race scene for the mirror up to 30 times per second. Each player controls their own cameras and instruments in split-screen mode.

[Per-car layouts](../../src/render/cockpit-layout.ts) combine instrument hoods, vents, switch panels, steering wheels and displays. Visual references include [BMW’s M4 GT3 cockpit photograph](https://www.press.bmwgroup.com/global/photo/detail/P90424789/Maisach-GER-2nd-June-2021-BMW-M4-GT3-photoshoot-livery-BMW-M-Motorsport-design-presentation-launch) and [Ferrari’s 296 GT3 overview](https://www.ferrari.com/en-EN/competizioni-gt/296-gt3). The game builds the parts and screen graphics locally. Dimensions, switch positions and instrument layouts are approximations tuned for visibility.

Formula and Orion P1 carry the display on the wheel. The other cars use a fixed cluster above the steering column. Speed, gear, engine revs, pedal inputs and shift cues come from each driver’s simulation. The M4, 296 and GT-R also show tire selection, lights, driver aids and relative brake heat by axle on a second display. Other switches and pull handles are visual details.

![The BMW M4 on the left has a separate shift light bar and reads 83 km/h. The Huracán on the right has a hexagonal display and reads 90 km/h.](cockpit-models.webp)

The distant panorama, tree atlas and West Lake loop textures were generated with the built-in `image_gen` tool, converted to WebP and bundled with the game. The game makes no calls to the generation service at runtime.

See [Track and car selection art](SELECTION-ART.md) for the menu illustrations, car thumbnails and original prompts.

## Alpine panorama

[public/art/summits.webp](../../public/art/summits.webp) measures 2172 × 724 pixels. The original prompt is reproduced below.

```text
Use case: stylized-concept
Asset type: distant sky panorama texture for a high-end real-time 3D racing game.
Create one very wide continuous panoramic summer landscape, 3:1 aspect ratio, 3840 by 1280 pixels if possible. A pure distant view across hazy blue alpine peaks on a dazzlingly bright clear summer day, seen from a low position in a spacious mountain valley. The upper 65 percent of the image is an expansive luminous clear graduated rich azure sky. Scattered billowing white sunlit cumulus cloud formations, some fine wispy high clouds with beautifully detailed golden white highlights. Preserve large areas of pure blue in the middle. The bottom third is a detailed sweeping range of distant layered mountains, like the Japanese alps. The most striking summit, a rocky majestic pyramid just off center, has a few little lingering streaks of snow, flanked by green pine-clad rolling foothills in atmospheric blue haze and sunlight. The summit does not exceed halfway up. Lush verdant forested slopes low along the very bottom edge; the base of hills falls beyond the bottom frame. Bright midday sunlight from high on the left, no visible sun. Cinematic, immersive, AAA motorsports game environment art with near-photographic textures and a slightly idealized, clean, vibrant, summery candy-blue and white palette. Smooth natural color, amazing clarity, expansive sense of depth. Level horizon. No foreground objects whatsoever, no cars, no road, no water, no buildings, no people, no text, no logos, no frames, no collage, no UI. Edge to edge landscape.
```

## Tree atlas

[public/art/trees.webp](../../public/art/trees.webp) measures 1774 × 887 pixels and has a transparent background. The original prompt is reproduced below.

```text
Use case: stylized-concept
Asset type: game texture atlas of exactly four separate isolated realistic trees with genuine transparent background. Wide 2:1 horizontal landscape. Arrange exactly FOUR individual trees in one straight horizontal row, each standing upright centered within one of four equal width vertical columns. Trees must never touch or overlap one another. First a tall dense healthy conical alpine spruce with forest green needles, second a slender slightly crooked pine with tufted layered branches, third a lush rounded deciduous maple with vibrant leafy yellow-green canopy, fourth a columnar lush full green poplar tree. Beautiful realistic detailed natural foliage and branches with dark trunks, midsummer alpine valley, dazzling sunny day, warm sunshine catching the tops and left edges and cool deep green shadows within the canopies. Photographic quality, natural, detailed, crisp tree silhouettes with little openings through the leaves, seen from the side at ground level. Include entire silhouettes from the very tip to the base of their trunks, aligned to one baseline along bottom of the frame. Some clear transparent margin around each including between the four, no ground, no cast shadows, no bases or grass or roots, no sky, no frame, no lines, no text. Genuine transparency.
```

## West Lake photography

The city picker and the map gallery use the following real photographs under the [Pexels License](https://www.pexels.com/license/). Files are resized and encoded as WebP. Tap a photograph in the gallery to expand it and see its credit. For the rendered street scene, see [Hangzhou data and landmarks](HANGZHOU-DATA.md).

- [West Lake and Leifeng Pagoda](https://www.pexels.com/photo/view-of-the-west-lake-and-the-leifeng-pagoda-in-hangzhou-china-20700881/) · miyou_ 77 · [WebP](../../src/art/west-lake.webp)
- [Autumn trees along a lakeside street](https://www.pexels.com/photo/view-of-autumnal-trees-and-a-crowded-street-near-the-west-lake-in-hangzhou-china-20700876/) · miyou_ 77 · [WebP](../../src/art/west-lake-autumn.webp)
- [West Lake and the surrounding mountains](https://www.pexels.com/photo/scenic-view-of-hangzhou-s-west-lake-and-mountains-29126482/) · Ninh Tien Dat · [WebP](../../src/art/west-lake-pavilion.webp)

## West Lake loop textures

The [scenery guide](WEST-LAKE-ART.md) pairs the modeled streets with location references and in-game views. The twenty original sheets below share the [loader](../../src/render/west-lake-loop.ts) with [six Beishan sheets](../../src/art/beishan). For the generated window, shop, garden, museum and campus sheets, see [texture prompts](WEST-LAKE-ART.md#texture-prompts).

The touch version loads the [smaller variants](../../src/art/lake-touch) in place of the originals. To regenerate them after editing a source, install `cwebp` and run `node --experimental-strip-types scripts/lake-mobile.mjs` from the repository root. The regular build uses the checked-in files. The standalone HTML includes a single set of originals, which it scales locally on touch devices.

Street and planting references include [Nanshan Road by Yifan Lai](https://www.pexels.com/photo/autumn-scene-on-nanshan-road-with-traffic-signs-35167345/), [the lakeside walk by Bruna Santos](https://www.pexels.com/photo/people-strolling-along-west-lake-in-hangzhou-34968204/) and [willows above the water by Klien S](https://www.pexels.com/photo/serene-willow-leaves-reflecting-on-hangzhou-water-36325386/).

| Source | Pixels | Use |
| --- | --- | --- |
| [ground.webp](../../src/art/west-lake/ground.webp) | 1024 × 1024 | Pavers and lawn |
| [asphalt.webp](../../src/art/west-lake/asphalt.webp) | 1024 × 1024 | Dark asphalt aggregate |
| [masonry.webp](../../src/art/west-lake/masonry.webp) | 1024 × 1024 | Brick, plaster, clay tiles and lacquer |
| [shore.webp](../../src/art/west-lake/shore.webp) | 1024 × 1024 | Embankment blocks, bark, hedges and moss |
| [bark.webp](../../src/art/west-lake/bark.webp) | 1024 × 1024 | Plane tree bark |
| [causeway.webp](../../src/art/west-lake/causeway.webp) | 1024 × 1024 | Gravel, deck slabs, reeds and leaf litter |
| [temple.webp](../../src/art/west-lake/temple.webp) | 1024 × 1024 | Vermilion lacquer, glazed tiles, carved stone and brass |
| [facades.webp](../../src/art/west-lake/facades.webp) | 1024 × 1024 | Garden windows, doors and storefronts |
| [lily-pads.webp](../../src/art/west-lake/lily-pads.webp) | 1024 × 1024 | Lotus beds |
| [trees.webp](../../src/art/west-lake/trees.webp) | 1280 × 720 | Willow, camphor, plane and peach |
| [weeping-willow.webp](../../src/art/west-lake/weeping-willow.webp) | 1024 × 1024 | Willow fronds |
| [plane-spray.webp](../../src/art/west-lake/plane-spray.webp) | 941 × 941 | Plane sprays at forks |
| [lawn-tuft.webp](../../src/art/west-lake/lawn-tuft.webp) | 974 × 452 | Tufts along the park paths and banks |
| [hills.webp](../../src/art/west-lake/hills.webp) | 1280 × 720 | Forest texture within the elevation profile |
| [bays.webp](../../src/art/west-lake/bays.webp) | 1254 × 1254 | Window bays |
| [shopfronts.webp](../../src/art/west-lake/shopfronts.webp) | 1254 × 1254 | Shopfronts |
| [verge.webp](../../src/art/west-lake/verge.webp) | 896 × 896 | Verges |
| [expo.webp](../../src/art/west-lake/expo.webp) | 1254 × 1254 | Expo Museum details |
| [garden.webp](../../src/art/west-lake/garden.webp) | 896 × 896 | Garden foliage |
| [frontage.webp](../../src/art/west-lake/frontage.webp) | 1024 × 1024 | Theatre and campus facades |
