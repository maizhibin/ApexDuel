[English](en/ART.md) · **简体中文** · [返回项目首页](../README.zh-CN.md)

# 游戏美术素材

赛车、车身涂装、场地、护栏、看台、维修楼、龙门架和摩天轮在 Three.js 中建模。路面、标牌、轮胎和车影由本地画布绘制。

车漆、玻璃和金属会反射赛道环境，车库使用单独的条形灯光环境。轮拱、底沿和尾翼下方的遮蔽随车模生成，车身和驾驶舱的方向光阴影随行驶方向变化。

驾驶舱的方向盘、手套、仪表、挡风玻璃、立柱和防滚架是独立的近景几何体。前方视野由赛车上的驾驶位相机提供。每辆使用车内视角的赛车还有一台朝后的相机，后视镜从同一场比赛的三维场景取景，最高每秒更新 30 次。每块屏幕分别控制自己的相机和仪表。

[座舱配置](../src/render/cockpit-layout.ts)按车型组合仪表罩、风口、中控、方向盘和仪表布局。造型参考了 [BMW M4 GT3 座舱照片](https://www.press.bmwgroup.com/global/photo/detail/P90424789/Maisach-GER-2nd-June-2021-BMW-M4-GT3-photoshoot-livery-BMW-M-Motorsport-design-presentation-launch)和[法拉利 296 GT3 车型资料](https://www.ferrari.com/en-EN/competizioni-gt/296-gt3)等厂商公开材料。零件和屏幕均在游戏内绘制，尺寸、开关位置和仪表样式按驾驶视野估算。

方程式和 Orion P1 的仪表跟随方向盘转动，其余车型的仪表固定在转向柱上方。车速、挡位、转速、踏板和换挡提示取自当前玩家的模拟数据。M4、296 和 GT-R 的副屏还显示轮胎、灯光、驾驶辅助状态和前后制动盘的相对热量。其余开关和拉柄为造型细节。

![左屏 BMW M4 采用独立换挡灯，车速为 83 km/h。右屏 Huracán 采用六边形仪表，车速为 90 km/h。](cockpit-models.webp)

远景、树木图集和西湖环线贴图使用内置 image_gen 生成，转换为 WebP 后放在项目内。游戏运行时不调用生成服务。

选赛道和选车页使用的场景插画、车辆缩略图及生成提示见[选赛道与选车美术](SELECTION-ART.md)。

## 高山全景

文件为 [public/art/summits.webp](../public/art/summits.webp)，尺寸为 2172 × 724。生成提示原文如下。

```text
Use case: stylized-concept
Asset type: distant sky panorama texture for a high-end real-time 3D racing game.
Create one very wide continuous panoramic summer landscape, 3:1 aspect ratio, 3840 by 1280 pixels if possible. A pure distant view across hazy blue alpine peaks on a dazzlingly bright clear summer day, seen from a low position in a spacious mountain valley. The upper 65 percent of the image is an expansive luminous clear graduated rich azure sky. Scattered billowing white sunlit cumulus cloud formations, some fine wispy high clouds with beautifully detailed golden white highlights. Preserve large areas of pure blue in the middle. The bottom third is a detailed sweeping range of distant layered mountains, like the Japanese alps. The most striking summit, a rocky majestic pyramid just off center, has a few little lingering streaks of snow, flanked by green pine-clad rolling foothills in atmospheric blue haze and sunlight. The summit does not exceed halfway up. Lush verdant forested slopes low along the very bottom edge; the base of hills falls beyond the bottom frame. Bright midday sunlight from high on the left, no visible sun. Cinematic, immersive, AAA motorsports game environment art with near-photographic textures and a slightly idealized, clean, vibrant, summery candy-blue and white palette. Smooth natural color, amazing clarity, expansive sense of depth. Level horizon. No foreground objects whatsoever, no cars, no road, no water, no buildings, no people, no text, no logos, no frames, no collage, no UI. Edge to edge landscape.
```

## 树木图集

文件为 [public/art/trees.webp](../public/art/trees.webp)，尺寸为 1774 × 887，使用透明背景。生成提示原文如下。

```text
Use case: stylized-concept
Asset type: game texture atlas of exactly four separate isolated realistic trees with genuine transparent background. Wide 2:1 horizontal landscape. Arrange exactly FOUR individual trees in one straight horizontal row, each standing upright centered within one of four equal width vertical columns. Trees must never touch or overlap one another. First a tall dense healthy conical alpine spruce with forest green needles, second a slender slightly crooked pine with tufted layered branches, third a lush rounded deciduous maple with vibrant leafy yellow-green canopy, fourth a columnar lush full green poplar tree. Beautiful realistic detailed natural foliage and branches with dark trunks, midsummer alpine valley, dazzling sunny day, warm sunshine catching the tops and left edges and cool deep green shadows within the canopies. Photographic quality, natural, detailed, crisp tree silhouettes with little openings through the leaves, seen from the side at ground level. Include entire silhouettes from the very tip to the base of their trunks, aligned to one baseline along bottom of the frame. Some clear transparent margin around each including between the four, no ground, no cast shadows, no bases or grass or roots, no sky, no frame, no lines, no text. Genuine transparency.
```

## 西湖实景摄影

城市选项和巡游地图使用以下实景照片，按 [Pexels 许可](https://www.pexels.com/license/)缩放并转换为 WebP。点地图中的照片可放大并查看署名。驾驶时的三维场景详见[杭州地图与地标](HANGZHOU-DATA.md)。

- [西湖与雷峰塔](https://www.pexels.com/photo/view-of-the-west-lake-and-the-leifeng-pagoda-in-hangzhou-china-20700881/) · miyou_ 77 · [WebP](../src/art/west-lake.webp)
- [湖畔街道与秋树](https://www.pexels.com/photo/view-of-autumnal-trees-and-a-crowded-street-near-the-west-lake-in-hangzhou-china-20700876/) · miyou_ 77 · [WebP](../src/art/west-lake-autumn.webp)
- [西湖和群山](https://www.pexels.com/photo/scenic-view-of-hangzhou-s-west-lake-and-mountains-29126482/) · Ninh Tien Dat · [WebP](../src/art/west-lake-pavilion.webp)

## 西湖环线贴图

[环线场景说明](WEST-LAKE-ART.md)列出了实景参考和游戏截图。下列 20 张原图与[原有的 6 张北山街贴图](../src/art/beishan)共用[贴图加载器](../src/render/west-lake-loop.ts)。本轮新增的窗格、店面、植物、博物馆和院校材质附有[生成提示词](en/WEST-LAKE-ART.md#texture-prompts)。

触屏网页只下载[缩小版贴图](../src/art/lake-touch)。修改原图后，安装 `cwebp` 并在仓库根目录运行 `node --experimental-strip-types scripts/lake-mobile.mjs` 即可重新生成。日常构建直接使用仓库内的文件。单文件离线版只嵌入一套原图，触屏设备在本地缩小。

街道和绿化参考还有 Yifan Lai 的[南山路秋景](https://www.pexels.com/photo/autumn-scene-on-nanshan-road-with-traffic-signs-35167345/)、Bruna Santos 的[湖岸步道](https://www.pexels.com/photo/people-strolling-along-west-lake-in-hangzhou-34968204/)和 Klien S 的[湖畔垂柳](https://www.pexels.com/photo/serene-willow-leaves-reflecting-on-hangzhou-water-36325386/)。

| 原图 | 像素 | 用途 |
| --- | --- | --- |
| [ground.webp](../src/art/west-lake/ground.webp) | 1024 × 1024 | 青砖步道与草坪 |
| [asphalt.webp](../src/art/west-lake/asphalt.webp) | 1024 × 1024 | 深灰沥青骨料 |
| [masonry.webp](../src/art/west-lake/masonry.webp) | 1024 × 1024 | 青砖、灰泥、小青瓦、漆板 |
| [shore.webp](../src/art/west-lake/shore.webp) | 1024 × 1024 | 岸边条石、树皮、绿篱与湿苔 |
| [bark.webp](../src/art/west-lake/bark.webp) | 1024 × 1024 | 悬铃木树皮 |
| [causeway.webp](../src/art/west-lake/causeway.webp) | 1024 × 1024 | 碎石、石板、芦苇与落叶 |
| [temple.webp](../src/art/west-lake/temple.webp) | 1024 × 1024 | 朱漆、琉璃瓦、雕花石与铜饰 |
| [facades.webp](../src/art/west-lake/facades.webp) | 1024 × 1024 | 花窗、木门与橱窗 |
| [lily-pads.webp](../src/art/west-lake/lily-pads.webp) | 1024 × 1024 | 成片荷叶 |
| [trees.webp](../src/art/west-lake/trees.webp) | 1280 × 720 | 柳树、香樟、悬铃木与桃树 |
| [weeping-willow.webp](../src/art/west-lake/weeping-willow.webp) | 1024 × 1024 | 垂柳枝叶 |
| [plane-spray.webp](../src/art/west-lake/plane-spray.webp) | 941 × 941 | 分叉处的悬铃木叶簇 |
| [lawn-tuft.webp](../src/art/west-lake/lawn-tuft.webp) | 974 × 452 | 长桥、雷峰和杨公堤近岸草丛 |
| [hills.webp](../src/art/west-lake/hills.webp) | 1280 × 720 | 远山轮廓内的林地纹理 |
| [bays.webp](../src/art/west-lake/bays.webp) | 1254 × 1254 | 沿街窗格 |
| [shopfronts.webp](../src/art/west-lake/shopfronts.webp) | 1254 × 1254 | 街铺室内 |
| [verge.webp](../src/art/west-lake/verge.webp) | 896 × 896 | 矮篱与地被 |
| [expo.webp](../src/art/west-lake/expo.webp) | 1254 × 1254 | 西博会博物馆饰面 |
| [garden.webp](../src/art/west-lake/garden.webp) | 896 × 896 | 庭园植物 |
| [frontage.webp](../src/art/west-lake/frontage.webp) | 1024 × 1024 | 剧院与美院外墙 |
