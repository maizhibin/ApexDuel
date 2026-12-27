[English](en/BEISHAN-ART.md) · **简体中文** · [西湖环线](HANGZHOU-DATA.md)

# 北山街临湖段

这是最初 560 米样段的制作记录。下方截图保留了当时的外观，现行版本见[环湖街景图册](WEST-LAKE-ART.md)。

![北山街起步段跟车视角](beishan.jpg)

在[杭州单人巡游](https://maizhibin.github.io/ApexDuel/?lang=zh-CN#city/hangzhou)中选择开始。正向开，博物馆在左，荷塘在右，驶过葛岭路口后可以看见红砖拱廊。反向行驶时湖在左边。黄昏能看到日光从树冠间透进来，雨天能从路面看到车灯和沿街立面的倒影。

## 取景范围和建模依据

样段从环线计时线前 240 米延伸到线后 320 米。沿用[环线数据](HANGZHOU-DATA.md)、车道和社会车流。西湖博览会工业馆的五段式立面参考[杭州文保资料](https://wbdl.hzwbzx.cn/house?id=67)，色彩参考[杭州网的现场报道](https://ori.hangzhou.com.cn/ornews/content/2021-02/09/content_7909636.htm)。临街红砖建筑参考[抱青别墅影像](https://pic.hangzhou.com.cn/hzyx/content/content_8771936_0.html)和[建筑细节介绍](https://hznews.hangzhou.com.cn/chengshi/content/2024-08/10/content_8771933_0.htm)。行道树参考[北山街林荫道](https://m.thepaper.cn/newsDetail_forward_24210003)。

沿用地图中的建筑轮廓，门窗、层高、树位和岸边小品按游戏视角估算。远山按本地高程网格生成两层轮廓，湖面复用这些轮廓模拟反射。这里没有逐栋实测或使用街景照片铺满背景。

## 美术素材

六张原创纹理由内置 image_gen 生成，用 cwebp 编码为本地 WebP，枝叶和荷花保留透明通道。游戏内实时绘制树干、分叉、临湖设施及建筑，按比赛光照计算阴影。上图是实际游戏画面。素材仅在进入杭州时加载，单文件版随 HTML 内嵌。

| 文件 | 像素 | 用途 |
| --- | --- | --- |
| [canopy.webp](../src/art/beishan/canopy.webp) | 944 × 944 | 悬铃木主枝和树冠 |
| [spray.webp](../src/art/beishan/spray.webp) | 640 × 640 | 外缘细枝与叶丛 |
| [materials.webp](../src/art/beishan/materials.webp) | 1254 × 1254 | 沥青、树皮、砖、岸石 |
| [estate.webp](../src/art/beishan/estate.webp) | 1024 × 1024 | 窗框、拱窗、瓦片、绿篱 |
| [lotus.webp](../src/art/beishan/lotus.webp) | 718 × 359 | 荷叶与花 |
| [willow.webp](../src/art/beishan/willow.webp) | 924 × 462 | 垂柳枝条 |

<a id="prompts"></a>

## 生成提示词 · Generation prompts

<details>
<summary>canopy.webp</summary>

```text
Use case: photorealistic environment texture for a driving simulation. Create a single outstanding professional botanical cutout photograph, square image on genuinely TRANSPARENT background, for a dense canopy of a mature London plane tree, Platanus × acerifolia, on Beishan Street in Hangzhou, China, early summer. The entire subject is ONE large broad branching crown section of the tree about 6 metres across, a stout irregular pale gray-taupe forked woody branch entering from the very bottom center and fanning outward into many secondary darker meandering twigs, all supporting a lush uneven canopy of thousands of naturally clustered SMALL, real palmate five-lobed sycamore leaves. The camera looks slightly up into the foliage, high-resolution leaf silhouettes at the perimeter, sun shines through the upper leaves, rich variation from dark shaded jade green pockets through moss and sap green to translucent yellow-green tips with small sun highlights. Shadows between leaf masses, natural density and randomly dispersed see-through sky gaps within and between the clusters, roughly 20% void, visible twigs in these gaps. Matte natural colors. Extremely detailed DSLR nature photograph with maximum depth of field, no blur. Broad, layered and irregular asymmetric silhouette filling 97% of canvas, all leaves entirely within the image. The visible short stem ends exactly at the bottom center. Only the isolated bough and foliage on real alpha with see-through holes. No whole tree, no ground or sky, no detached leaves, no roots, no landscape, no outline or white fringe, no frame, no lettering, no illustration, no concept art.
```

</details>

<details>
<summary>spray.webp</summary>

```text
Use case: photorealistic tree branch cutout PNG for a game. Square, genuine transparent background between every leaf. One delicate skeletal LONDON PLANE branch with loose, sparse and beautifully translucent foliage, photographed at a slightly upward angle in the early summer sunshine. A very slender dark gnarled woody twig enters the image from the middle of the LEFT edge and extends gently diagonally up then out to the RIGHT splitting into a spreading asymmetrical fan of many crooked thinner twigs from which clusters of real five-pointed sycamore leaves hang down. Natural slightly drooping long tips. There are roughly 120 to 180 distinct green leaves, many separated from the next by visible gaps. Highly airy, loosely branching, a lacy canopy edge with 60 percent empty transparent negative space within its outline. The leaves are small (individual leaves about 4 percent of picture width), realistically varied in angle and size, intricate jagged edges and vein texture, with multiple hues from deep forest shadows to translucent warm sour apple green sunlit leaves; glints of afternoon sunshine on a few tips. Crisply in focus throughout like a high quality telephoto 100mm botanical photograph. The silhouette goes near but never crosses the top, bottom and right canvas boundaries. No background of any kind, no tree trunks or whole trees, no dense solid masses of leaves, flowers or ground, no sun flare, no sky or white fringe. No graphic or text.
```

</details>

<details>
<summary>materials.webp</summary>

```text
Use case: game surface materials, photographic texture maps. Asset type: a perfectly SQUARE 2 by 2 texture atlas, exactly FOUR entirely independent square photographic flat surfaces. Orthographic seamless texture scans, fills the frame exactly edge-to-edge. Each of the four tiles occupies exactly a quarter of the canvas, meeting cleanly at mid-height and mid-width WITHOUT any gaps, borders, margin, labels, frame, lettering or divided lines. Every quadrant must be a close, detailed, natural RAW photographic texture of ONE material, evenly lit with soft indirect daylight and no glare or gradient shading, zero object shadows or perspective. Each tile is repeatable in its own right and taken perpendicular to the surface.
Top LEFT: medium-dark neutral charcoal gray fine asphalt on a well maintained but used city road in eastern China, viewed directly from above, roughly 3.5 x 3.5 metres. Very fine grains of granite aggregate in gray binder, subtle natural worn patches, delicate little pits, realistic nonuniform mottled wear. No leaves, no cracks, no lines.
Top RIGHT: aged London plane tree trunk bark, about 1.7m x 1.7m, attractive flaking camouflage pattern of interlocking pale warm ivory, sage, olive grey, stone and taupe patches, hints of vertical fissures, even neutral light.
Bottom LEFT: historical red-brick wall of a luxury 1920s hotel in Hangzhou, neatly laid staggered rows of aged rusty terracotta and burnt red bricks with gray recessed fine mortar, 13-16 bricks across, subtle patina, unpainted.
Bottom RIGHT: garden boundary wall of a traditional Chinese estate, horizontal courses of uneven rectangular gray stone blocks, charcoal and warm textured granite ashlars of different sizes joined by light weathered mortar, about 8 blocks across, very slight discoloration. No foliage.
Absolutely flat scans for texture mapping, tack sharp microdetail, no effects, no text.
```

</details>

<details>
<summary>estate.webp</summary>

```text
A SQUARE 2x2 material atlas for a driving game. Four separate professional orthographic architectural texture photographs of historic 1920s Hangzhou villa facades, split precisely at the horizontal and vertical midpoints, exactly four equal squares, edge to edge, NO gutters, labels, text, frame or margins. Each square is flat front-facing, optically rectified with perfectly parallel vertical and horizontal lines, even natural diffuse daylight. No ground, roof edge, scenery, people, lettering, street lamps, cables or plants in front.
TOP LEFT QUARTER: Close photograph of a single very tall double casement dark stained timber window with a transom, divided into a grid of small panes, real dark glass showing dappled muted green reflections of summer sycamore trees and warm ivory gauze curtains inside, slender pale painted sill and aged warm pale ivory plaster around it, soft realistic ambient occlusion. Centered window takes 64% of tile width, 82% of height.
TOP RIGHT QUARTER: A different single centered tall window with rounded arch top, very dark green paneled shutters open out to left and right, weathered brick-red masonry wall, cream limestone arch surround, white wooden grid sash window, mature green trees subtly reflected in dark glass. No signage.
BOTTOM LEFT QUARTER: Traditional dark grey overlapping cylindrical Chinese ceramic roof tiles seen from directly above, around 15 vertical rows across the square, blue-black and charcoal grey ceramic with slight moss, tightly packed repeatable, no ridges or edges.
BOTTOM RIGHT QUARTER: Entirely filled with a mass of dense dark green to medium green tiny glossy real ivy leaves, a close-up of the surface of a natural garden hedge in midsummer, detailed pockets of cool shadows and dappled light, repeatable, no ground or visible edges.
The four panels meet exactly at center with not even a pixel of white border. Natural photographic lighting, subtle patina, extremely crisp detail, restrained authentic colors, no game graphics.
```

</details>

<details>
<summary>lotus.webp</summary>

```text
A high resolution botanical cutout, WIDE landscape format on fully transparent alpha. A dense, low and irregular cluster of lotus plants at the edge of a lake in Hangzhou in early July. Side view from about 3 meters above the water looking slightly down, a natural 4m wide grouping comprising about 45 real, overlapping, broad, nearly circular lotus leaves of various heights and angles. Flat green lotus lily pads at the bottom. A few taller veined leaves rise high and curl over on slender stems. Two small, exquisite pale pink lotus blossoms and three tapering unopened buds on fine stems emerge at irregular intervals above the foliage. Delicate low morning sunlight, olive jade green to silver green leaves, deep shaded cool pockets, luminous veins and magenta-tipped petals, small specular glints. A pristine DSLR photograph, sharp details, natural colors for a digital botanical resource. The whole clump must be in view and not cropped; the leaves and the cut off stalks at the invisible waterline completely fill the width from left to right, the bottom is irregularly horizontal. Transparent space between stems, around the whole cluster and below the pads. Only the plants with truly empty background. NO water, reflection, no vase, sky, surface, soil, stones, people, weeds, flowers other than lotus, outlines, logos, text, paintings, border or diagrams.
```

</details>

<details>
<summary>willow.webp</summary>

```text
Use case: photorealistic vegetation cutout for an architectural visualization of West Lake, Hangzhou. Wide 2:1 transparent PNG. One single continuous ragged-edged group of branches from a real Chinese weeping willow tree Salix babylonica, about six meters across, observed from the side. A broad knobbly dark charcoal forked branch emerges from centre left, bends upwards into the top third then fans into a graceful long wide canopy of cascading willow leaves, with beautifully fine fluttering vertical tendrils hanging down from the upper branches. Branch tips end at different heights. Plenty of light and transparent gaps among pendulous airy strands. Dark shadowy moss-green patches toward centre and luminous yellow-green tips and fronds lit by late afternoon sunshine. Very fine detailed texture, uneven silhouette. Photorealistic sharp high resolution botanical photograph, organic irregular shape, unposed. Isolate ONLY the large willow bough on a fully transparent alpha channel, empty alpha between twigs, entirely visible fronds with breathing room. NO trunk below the canopy, ground, root, sky, water, reflection, landscape, people or text; no giant leaves vines or flowers. No rectangular edges or frame.
```

</details>
