[English](en/NORDSCHLEIFE.md) · **简体中文** · [赛道一览](CIRCUITS.md)

# 纽博格林北环

[从 T13 出发跑一圈](https://maizhibin.github.io/ApexDuel/?lang=zh-CN#race/1/%E7%BA%BD%E5%8D%9A%E6%A0%BC%E6%9E%97%E5%8C%97%E7%8E%AF/forward/clear/day/solo/1/5/normal)。这里采用[北环完整圈](https://nuerburgring.de/info/nuerburgring/records?locale=en)，全长 **20.832 km**，不接南侧 GP 赛道。游戏在 T13 看台中部附近静止发车。黄线是当前路面，灰色虚线是[上一版](https://github.com/maizhibin/ApexDuel/tree/3a87346)的路面。两条线均以各自的起点为零，横轴为沿路里程。

![新旧纽北路面高度曲线，完整圈的高差从 153 米变为约 293 米](nordschleife-profile.svg)

[试一圈黄昏的纽北](https://maizhibin.github.io/ApexDuel/?lang=zh-CN#race/1/%E7%BA%BD%E5%8D%9A%E6%A0%BC%E6%9E%97%E5%8C%97%E7%8E%AF/forward/clear/dusk/solo/1/3/adaptive)。在林间切到前车窗视角，可以看到树影和倒影掠过引擎盖。[查看光影实机画面](LIGHTING.md#在纽北试车)。

## 试车时可以留意的路段

下表为游戏正向里程。海拔为平滑后的中心线标高，坡度是行驶方向上的升降比例。反向比赛沿同一条路往回开，弯向、坡向、路肩和进弯提示随之变化。

| 里程 | 路段 | 车上看到和感受到的变化 |
| ---: | --- | --- |
| 0.000 km | T13 | 发车线上坡约 4.9%，出发约 120 m 经过全圈最高点，海拔约 628 m。 |
| 2.241 km | Flugplatz | 向坡顶接近时，前方的右弯逐渐进入视野。 |
| 3.864 km | Aremberg | 右弯外侧是砂石缓冲区，内侧是草地，出弯穿过跨路桥。 |
| 4.502 km | Fuchsröhre | 下坡约 11%，在谷底压缩后很快转为上坡。 |
| 7.436 km | Wehrseifen | 连续弯收紧，左弯中心线局部半径约 20 m。 |
| 8.051 km | Breidscheid | 谷底约 335 m。从镇区经过后爬向 Ex-Mühle。 |
| 12.051 km | Karussell | 沿内圈灰色混凝土板过弯，外圈沥青的横坡更缓。 |
| 12.866 km | Hohe Acht | 上坡约 15.5%，接近山顶时抓地力开始变化。 |
| 14.282 km | Brünnchen | 看台一侧开阔，弯后马上要上坡。 |
| 15.781 km | Pflanzgarten 至 Stefan-Bellof-S | 坡顶后急降约 14.1%，轮胎减载。 |
| 16.981 km | Kleines Karussell | 第二个倾斜混凝土弯，内槽比大回环短。 |
| 18.500 km | Döttinger Höhe | 长直道仍有起伏，随后经过 Tiergarten 和 Hohenrain 回到 T13。 |

![在 Breidscheid 进入谷底，前方通往 Ex-Mühle](nordschleife-breidscheid.webp)

车手、AI 和引导线读取同一条三维中心线。纵坡影响加速和制动，弯道横坡改变轮胎需要提供的侧向力。过坡顶会减载，压缩段会增载。[车辆模型](../src/game/road-forces.ts)保留连续接地，法向载荷系数限制在 0.58–1.36 之间。没有模拟腾空、落地冲击或每块混凝土板的颠簸。大、小回环分别拟合内槽和外侧路面，按两侧轮胎的接地点计算车身倾斜。干地走线会优先进入内槽。

![大回环的混凝土板、接缝和外圈沥青](nordschleife-karussell.webp)

## 数据来源与加工

- **平面线形**　[© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)。[2026-12-27 的路线快照](../scripts/nordschleife-osm.json)由 [T13](https://www.openstreetmap.org/way/41395670) 开始，按连接顺序保留 53 条赛道线段和 1,067 个不重复的节点。快照和[衍生地理数据库](../src/game/nordschleife-data.ts)依据 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供。
- **高程与影像参考**　© GeoBasis-DE / LVermGeoRP, [dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0), [www.lvermgeo.rlp.de](https://lvermgeo.rlp.de/geodaten-geoshop/open-data) [Daten bearbeitet]。使用莱茵兰-普法尔茨州 2025 年的 [DGM1 地面模型](https://geoshop.rlp.de/opendata-dgm1.html)和 [DOM1 地表模型](https://geoshop.rlp.de/opendata-dom1.html)。[DOP20 正射影像](https://geoshop.rlp.de/opendata-dop20.html)用于估算有明显缓冲区的弯道护栏位置和地标布局。游戏不下载或分发原始影像。
- **参考系**　将经纬度转为 ETRS89 / UTM 32N（EPSG:25832），使用 DHHN2016 高程。沿 T13 第一条线段前进约 100 m 设游戏原点。实际计时线、路面改铺和施工后的变化可能与模型有差异。
- **距离与坡度**　对闭合曲线去除小幅描点噪声，沿横断面每 0.5 m 对 1 m 网格插值。五段桥面用两端的道路高度和坡度衔接，避免把桥下道路当成赛道。用三维弧长统一校准平面比例（×1.0005111），保持高度原值。每 6 m 存一组周期三次 B 样条系数，[运行时](../src/game/nordschleife.ts)按 1 m 间隔还原路面。高低点相差 **292.92 m**。0.5 m 和 1 m 是采样间距，精度受原始地图、网格和滤波影响。
- **宽度与场景**　路宽在相邻区段间平滑过渡，为并排发车和超车保留至少 8.5 m。部分[护栏和砂石区](../src/game/ring-verges.ts)按影像手工取点，其余护栏用默认距离。远景地形由 32 m 网格生成，路旁以每 12 m 一段、每侧五个距离带统计地表与地面之差的第 80 百分位，估算树冠高度和空地。树木、[T13 光伏看台](https://nuerburgring.de/news/photovoltaik-und-schnelllader-bringen-gruene-energie-an-die-nordschleife?locale=en)、桥梁、房屋、35 处弯段提示与涂鸦均为游戏模型。制动点与圈速仅适用于游戏。

## 复现与验证

正常运行、构建和离线游玩都使用随项目提供的数据。需要核对地形时，在仓库根目录用 [uv](https://docs.astral.sh/uv/) 运行以下命令。第一次会下载 44 块地面数据和 27 块地表数据，随后可去掉 `--download` 使用缓存。

```sh
uv run --script scripts/nordschleife.py /tmp/apex-ring --download --verbose --check
pnpm test
node --experimental-strip-types scripts/trial-references.mjs --check
```

[转换脚本](../scripts/nordschleife.py)检查 [DGM1](../scripts/nordschleife-dgm1.sha256) 和 [DOM1](../scripts/nordschleife-dom1.sha256) 的 SHA-256。州测绘站的 `current` 若换版，需要相同校验值的 2025 年文件。去掉 `--check` 会重写数据。原始节点到最近一米采样点的平面距离中位数为 0.27 m，最大 0.59 m，仅衡量转换对输入坐标的保留程度。

[回归测试](../tests/nordschleife.test.ts)检查正反向地标坐标、坡度、回环横坡、砂石区和护栏。旧版纽北的计时和影子车仍在本地原记录中，新版使用独立记录。其他赛道沿用原来的记录。
