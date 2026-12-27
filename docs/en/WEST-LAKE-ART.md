**English** · [简体中文](../WEST-LAKE-ART.md) · [West Lake data](HANGZHOU-DATA.md)

# West Lake scenery guide

![Plane trees cast shadows across the start of Beishan Street](../westlake-start.webp)

[Start a free drive](https://maizhibin.github.io/ApexDuel/?lang=en#city/hangzhou). Tap the minimap or press **B** to choose one of nine stops. For a close look at the architecture, try **⑦ Expo Museum, ⑧ Qianwang Temple and ⑨ Guo Villa**. The camera turns toward the landmark when you arrive. Accelerate to drive away. For a longer run, head east past the trees at Geling Road and follow the route to the shop windows and sunshades at Longxiangqiao.

## Beishan Street to Nanshan Road

| Beishan Street · West Lake Expo Museum | Nanshan Road · China Academy of Art |
| --- | --- |
| ![Chamfered doorway, tall windows and globe lamps](../westlake-expo.webp) | ![Curved entrance canopy and ivy](../westlake-campus.webp) |

The distances below follow the clockwise lap. They mark approximate viewing positions in the game. The images are in-game captures. The links point to the photographs and maps used to model each site.

| Distance | Look for | References |
| --- | --- | --- |
| 0.03 km | The single-storey exhibition hall, chamfered doorway, bronze frames and globe lamps | [Hangzhou heritage record](https://wbdl.hzwbzx.cn/house?id=67), [entrance details](https://zjnews.zjol.com.cn/zjnews/202403/t20240313_26707978.shtml) |
| 0.24 km | Baoqing Villa’s red brickwork, pale arches and upper balcony rail | [Hangzhou.com photo](https://pic.hangzhou.com.cn/hzyx/content/content_8771936_0.html) |
| 2.39 km | Granite panels, a deep red canopy and red lettering at Shengli Theatre | [Theatre photograph](https://pic.hangzhou.com.cn/hzyx/content/content_8671139_0.html), [footprint](https://www.openstreetmap.org/way/542775239) |
| 2.60 km | Longxiangqiao metro sign, shopfront louvers and plaza planters | [Yan’an Road](https://pic.hangzhou.com.cn/hzyx/content/content_8116145_0.html), [Longxiangqiao](https://hznews.hangzhou.com.cn/chengshi/content/2025-10/04/content_9096464.htm) |
| 4.00 km | The China Academy of Art’s Nanshan campus entrance, curved roof and ivy | [Campus](https://www.caa.edu.cn/xy/lxwm1/nsxq.htm), [architectural photos](https://caaef.caa.edu.cn/info/1017/1123.htm), [site map](https://admission.caa.edu.cn/xsfw/xydt.htm) |
| 4.11 km | Stone archway and screen of trees at Qianwang Temple | [Temple panorama](https://www.vrqjcs.com/p/1f1e1ee1f5c04093), [Nanshan Road](https://ywhz.hangzhou.com.cn/czjq/content/content_6220201.htm) |

![Front bumper view by Longxiangqiao](../westlake-street.webp)

## Back to Beishan Street via Yanggong Causeway

| Nanshan Road · Leifeng Pagoda | Yanggong Causeway · Guo Villa |
| --- | --- |
| ![The pagoda rises above the entrance and the treetops](../westlake-leifeng.webp) | ![Guo Villa gate, white walls and tiled roof](../westlake-guo.webp) |

| Distance | Look for | References |
| --- | --- | --- |
| 6.19 km | The golden gate below Leifeng Pagoda. Use stop ④ further east to see the whole tower | [Entrance photo](https://vakantio.de/en/blog/xiefuzi-reise-blog/leifeng-pagode) |
| 9.60 km | Guo Villa’s stepped courtyard walls, gate and covered galleries by the water | [Hangzhou heritage record](https://wbdl.hzwbzx.cn/house?id=82) |
| 10.92 km | The double eaves, vermilion columns, steps and wooden latticework of Yue Fei Temple | [Gate photo](https://www.laimi.com/en-US/tour/P9m0504ny/) |
| 11.88 km | The Xinxin Hotel’s lakeside gallery, pale walls and repeated window openings | [Historic buildings on Beishan Road](https://wbdl.hzwbzx.cn/house?id=97) |

![Stone railings and the lake on both sides of a bridge on Yanggong Causeway](../westlake-causeway.webp)

## Accuracy and mobile rendering

- Roads, shorelines and building footprints come from [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The hills use elevation data. Selected landmarks have individual models built from photographic references. Scale, setbacks and details hidden from view are estimates. Ordinary shopfronts, windows, distant buildings and vegetation reuse geometry and textures. There is no building-by-building survey or live inventory of shops.
- Plane trees and weeping willows have solid trunks, branching limbs and clusters of leaves. The street tree layout avoids water, bus stops and junctions. The renderer updates nearby trees in batches within a radius of 147 m on touch devices and 225 m on desktop. Split screen shares the tree geometry and follows each car with a separate shadow area.
- The web version requests one set of 26 West Lake textures. These WebP files alone weigh about 2.19 MB on touch devices and 6.09 MB on desktop. Touch devices use fewer small branches and smaller local shadow maps. The offline HTML embeds only the originals and scales them locally. The renderer prepares the shaders for scenic stops on first entry. Startup time varies by device.
- [Texture inventory and workflow](ART.md#west-lake-loop-textures) · [Data and reproducibility](HANGZHOU-DATA.md) · [Original 560 m section](BEISHAN-ART.md)

## Texture prompts

These six sheets use the following original prompts. The game adds the lettering on the museum, theatre and campus signs at runtime.

<details>
<summary>Show the original English prompts</summary>

### [Window bays](../../src/art/west-lake/bays.webp)

```text
Game art resource. A perfectly SQUARE texture atlas with 2 x 2 equally sized square tiles. Fill every last pixel. Divide the canvas once horizontally and once vertically exactly at the halfway mark. No margin, gutter, frame or labels. Four independent photographic architectural facade textures from central Hangzhou, China, meticulously rectified as if surveyed by a telephoto lens. Ultra-real urban photography in neutral overcast daylight, level and straight-on, uniform exposure, rich ambient occlusion at recessed reveals, naturally lived-in surfaces and variations in glazing. Each tile is the seamless MIDDLE section of one different street building, composed of exactly THREE horizontal rows of windows representing three upper floors, with FOUR identical-sized window bays per floor. Full windows entirely inside each tile. Align each crop midway through the wall between windows, all four edges continuous for tiling. No roof, ground floor, sky, ground or street. Walls facing straight at the camera, vertical and horizontal lines absolutely straight, no perspective.
TOP LEFT square: Hangzhou early 20th century elegant cream lime stucco villa, pale stone cornice belts and dark walnut French casement windows, aged plaster, upper transoms, shadows under stone sills.
TOP RIGHT square: Hangzhou Nanshan Road red brick apartments with subtle variations in warm brick, grey cement lintels and sills, dark green gridded wood casements with old white curtains, occasional closed curtains, very subtle rain stains.
BOTTOM LEFT square: 1990s downtown central Chinese department store upper floors in grey-beige rectangular stone panels with strong horizontal stripes of deep recessed smoked blue-grey commercial ribbon windows, aluminium mullions, horizontal spandrels, subtle interior blinds.
BOTTOM RIGHT square: contemporary mid-rise Hangzhou office blue-grey glass curtain wall with thin dark steel mullions, dark horizontal slab bands between floors, softly reflected urban buildings and a very few scattered closed blinds.
None of the tiles have any signage, lettering, plants, obstacles, trees, shadows of trees, awnings, light poles, doors, people, balconies or watermarks. No borders. No 3D render. This must look like actual camera photographs.
```

### [Shopfronts](../../src/art/west-lake/shopfronts.webp)

```text
An orthorectified, SQUARE atlas of four independent real shopfront photographs, arranged as FOUR wide horizontal strips stacked one on top of the next. Each 4:1 strip occupies exactly a quarter of the height, and the full width, edge-to-edge. Seamless meeting at 25%, 50%, 75% height with NO borders. This texture is for the ground floors of buildings in Hangzhou's West Lake district. Candid extremely sharp neutral natural architectural photography, accurate materials, realistic gentle reflections of leafy street trees on window glass, rich ambient occlusion, diffuse filtered summer daylight. Each strip shows ONLY one wide street-level storefront, about 10 metres wide, from the stone threshold to the top window frame under the lintel, shot perfectly head-on from across the road, an elevation with parallel lines, sharp and level on all sides. No sky, no upper floors, no pavement, no street, absolutely no signs, lettering, printed words, graffiti, people or vehicles. No floor above or below. All doors and windows are unblocked and have depth. Include a door in each strip with a recessed entrance.
Strip 1 from top: Refined Jiangnan tea house, dark reddish wood Chinese lattice sliding doors alternating with clear windows. Antique furniture, wood shelves with pottery barely visible inside in dim warm light.
Strip 2: An upscale modern Hangzhou bookshop, cool charcoal mullions and glass, elegant interior with shelves full of books and a few warm pendant lights.
Strip 3: Charming cafe, European style oak framed glass windows and doors, glimpse of chairs inside and small plants in planters, dark green frames. Warm pendant lighting.
Strip 4 bottom: Modern city-centre grey chrome and glass department store frontage, polished stone columns, double glass doors, tall shop display windows with upscale handbags and spotlights.
Everything empty of text. Doors always seen entire from top to bottom. Each row independent. No frames separating them, just as meticulously composed as a professional photogrammetry asset sheet.
```

### [Verges](../../src/art/west-lake/verge.webp)

```text
Use case: photorealistic vegetation texture cutout atlas for a 3D driving game, no background at all, true alpha transparency around plants. Exactly square image with two independent horizontal rows of realistic shrubs seen from the SIDE at eye level, parallel to the ground, botanical catalog telephoto photography, natural fine detail and authentic color variation, soft ambient daylight shining from above.
Top half only: one continuous natural wide loosely clipped hedge about four meters wide by 1.45 meters high composed of low irregular joined mounds of mature glossy Chinese small-leaved boxwood, olive shadowed deep greens with dozens of bright lime green new tips and individual sunlit leaves poking from the top edge. Slightly billowy outline. Foliage all the way to the base, very dark underneath. Countless tiny leaves of uneven size, sharp.
Bottom half only: long thin strip, a natural garden border planted densely with clusters of dark green dwarf mondo grass, sedges, a few ferns and many thin arching long pointed shiny green leaves and scattered little stalks in a few sizes. No trunks, no flowers.
Composition: two horizontal strips one above another, the top edge of each row is irregular and feathered, bottom edges almost level and parallel. Each strip nearly spans all the way from left to right, separation and clear space visible between rows at the midpoint of the canvas. Isolate plants completely on genuine transparent empty background even in the small gaps between leaves. No ground, no soil, no roots, no sky, absolutely no shadows outside plants, no decorations, no borders or labels. No white fringe. A photo, never an illustration.
```

### [Expo Museum details](../../src/art/west-lake/expo.webp)

```text
Generate a perfectly square orthographic texture atlas of four edge-to-edge square tiles in a precise two by two grid. Each square an independent architectural material photo for a 3D reconstruction of the historic Beishan Street, Hangzhou, China, a 1929 Chinese Art Deco exhibition building and a 1910s brick villa. No border, no margins, no lettering, no split lines or swatches. Each is photographed absolutely frontally parallel to the wall, diffused soft daylight and finely detailed patina, physically based colour, high quality close-up architectural photography with subtle occlusion in recesses.
Top left quadrant: edge-to-edge close-up of plain aged soft warm buff light apricot sand textured stucco, fine grain with chalky old rose tonal variations, tiny pits and very light vertical ageing. Consistent brightness, seamless plaster material.
Top right quadrant: a very dark antique BRONZE grand double door, cinematic and tactile weathered bronze. Closed left panel in brownish-black with low-relief Chinese 1920s geometric line ornament, right half open into a very dark exhibition hall, a hint of warm glow from deep inside. Top third of tile is a transom with foliated wrought-iron grille, elaborate tight black scrollwork in front of dark smoked glass. The rectangular door with grille fills this entire tile exactly without any wall, outer framing, placards or ground.
Bottom left quadrant: three equally spaced slender tall black steel lattice windows with pale stone reveals and grilles on the same apricot plaster facade as above. Each tall window occupies about 19% of tile width and 84% of height. Dark muted brown interiors, slight reflection of tree leaves in the glass, shot head on, no awnings.
Bottom right quadrant: flat repeating matte brickwork from a 1910s Chinese villa in Hangzhou. Rustic worn courses of thin hand-fired brick with precision light gray mortar, three courses subtle faded dusty terracotta red bricks alternating with two courses of charcoal blue-grey Shanghai brick. About ten bricks across. Evenly lit.
Tile centres exactly at 25% and 75% across and down. No extra panels. No weather outside, no trees obstructing the surfaces, no shadows of cast objects, no text or logos, no street elements.
```

### [Garden foliage](../../src/art/west-lake/garden.webp)

```text
Create one SQUARE alpha transparency cutout atlas for realistic naturalistic 3D scenery in Hangzhou, China, with two horizontal bands of vegetation. The camera is a telephoto lens at eye level, outdoors, natural dappled afternoon daylight. Every single leaf should look like a photograph. High spatial frequency, subtle muted blue green shadow, sunlit olive-green highlights on leaves, fine branching and small real botanical imperfections.

Upper two thirds of the canvas: TWO distinct, complete trees, side by side, with space in between them. On the LEFT a mature arching and graceful Chinese black pine, sculpted windswept irregular horizontal layered flattened boughs of dense dark green needles, twisted forked grey-brown bark trunk, quite asymmetrical, broad, with beautiful negative spaces between the boughs. On the RIGHT a lush mature Chinese camphor tree with silvery patches of bark, leaning, low forking with many crooked branches and an asymmetrical broad irregular canopy of many thousands of tiny glossy leaves in overlapping clusters, with gaps throughout the canopy, sumptuously natural. Both tree trunks end on the same invisible baseline around two thirds of the way down the image, isolated with ample padding and transparent background visible on all sides. Keep the entire trees in frame.
Bottom quarter of canvas: ONE long low separate horizontal isolated group of untrimmed bushes. Dense bank of slender evergreen bamboo along the back, mixed lush mounds of rhododendrons scattered here and there with pale tiny flowers, ferns, a few small Japanese maples, tapered clumps of ornamental reed grass in front, deep woodland shade at the bottom. A rich, irregular layered natural hedge from West Lake public gardens. Use the full width. Leave a transparent gap between this strip and the two trees above.
Use true transparency wherever sky or background would show through, including gaps in foliage and branches. No ground, no grass floor or cast shadows, no scenery behind, no labels or decoration. Only the plants on alpha.
```

### [Theatre and campus facades](../../src/art/west-lake/frontage.webp)

```text
Game art resource. Square photorealistic architectural texture atlas in exactly 2 by 2 square quadrants, equal size, no gaps, margins or borders in-between. Fill every pixel right to all the edges. All surfaces are photographed straight on with perfect orthographic alignment and parallel verticals. Physically realistic PBR diffuse photography of materials on a lightly overcast day in Hangzhou, China. No obvious sunlight or shadows. No labels, typography, text, people, floor, sky, pavement, columns or branding anywhere.
TOP LEFT quarter: a cream light gray limestone clad building WALL only, gently mottled granite, exactly 4 courses by 3 bricks of large aligned rectangular panels, light vertical streaks and realistic soft weathering along dusty horizontal and vertical hairline joints. Tight grid thin gray seams. Straight even aligned rows, not staggered.
TOP RIGHT quarter: a matte mid-gray brick wall covered by a dense vertical carpet of tiny bright and deep-green climbing ivy leaves, realistic rich microdetail and clumps of five lobed Boston ivy, irregular patches of slightly exposed narrow gray brick. Fill the whole tile with climbing green foliage including at the edges. Parallel to wall, not looking up.
BOTTOM LEFT quarter: entry doors of an older but renovated urban theatre lobby seen at eye level. Two symmetrical tall dark brown and black metal framed double glass doors across, 4 door leaves total, dark brass long twin pull handles, clerestory windows, moody warm dim lights reflected in dark glazing. Reflections of green trees from street and hint of a red carpet through glass. No curtains, signs, letters, posters or people. Doors extend down to the bottom edge, no floor texture.
BOTTOM RIGHT quarter: a single bay of an art college architecture building with dark gray steel framed studio windows, narrow dark mullions with several smaller tilt-open ventilation panes across the top, subtle reflections of green leafy trees on warm smoky dark graphite glass. Softly visible drawing studio inside, top half roller shades slightly unevenly drawn in a few panes. One storey and one divided bay. No balcony, masonry surround or ground visible. Full bleed to edges and repeatable sideways. Keep all four quarters independent with the transition precisely at 50 percent.
```

</details>
