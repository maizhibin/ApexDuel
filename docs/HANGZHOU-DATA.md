[English](en/HANGZHOU-DATA.md) · **简体中文**

# 杭州西湖环线的数据与取舍

从北山街临湖路段出发，顺时针绕湖一圈，起步时湖在右侧。游戏主线长 **12.192 km**。道路取自杭州的真实路网，赛道宽度、转弯半径和桥坡做了游戏化调整。反向模式沿同一条线倒序行驶。路线不用于现实导航，实际通行须以现场标志和[杭州景区交通管理措施](https://zfgb.hangzhou.gov.cn/upload/default/bigfile/2025/06/13/20250613_8d7a231d3e1ada34009dcffa25d04373.pdf#page=3)为准。

| 正向里程（km） | 路段 | 英文名 |
| --- | --- | --- |
| 0–1.326 | 北山街 | Beishan Street |
| 1.326–1.646 | 环城西路 | Huancheng West Road |
| 1.646–2.151 | 庆春路 | Qingchun Road |
| 2.151–3.017 | 延安路 | Yan'an Road |
| 3.017–3.143 | 解放路 | Jiefang Road |
| 3.143–7.271 | 南山路 | Nanshan Road |
| 7.271–10.625 | 杨公堤及北端连接线 | Yanggong Causeway and north connector |
| 10.625–12.192 | 北山街 | Beishan Street |

## 道路几何

- [转换脚本](../scripts/hangzhou.py)中的 `ROUTE` 列出按行驶顺序相接的 40 条 OpenStreetMap 道路对象，共 302 条相邻节点连线。正向按所选车行道的图上方向串联。杨公堤北端走[右转连接线](https://www.openstreetmap.org/way/1458187379)。主线绕开苏堤、白堤和湖滨步行街。
- 西湖、道路、支路和地标共用 WGS84 经纬度。起点约为东经 120.140743°、北纬 30.2593332°。经纬度按当地比例换算为东、北方向的米数，再旋转至发车方向朝世界坐标 −Z、右侧为 +X。反向时 X、Z 同时取负，正向里程按负里程对圈长取模。[坐标与路段查询](../src/game/hangzhou.ts)提供双向换算。
- 地图折线长约 **12,297.3 m**。在起点附近拉直车道，简化节点并平顺衔接交叉口，保留 140 个控制点。最小设计圆弧半径 44.5 m。沿成形道路每隔约 1 m 采样，游戏圈长 **12,191.586 m**。
- 沿游戏中心线每 0.5 m 测到原始折线的最短距离，中位数为 **0.17 m**，第 95 百分位为 **2.45 m**，最大值为 **11.15 m**。若也从原图折线反查游戏中心线，双向离散豪斯多夫距离为 **16.83 m**。这些数字只衡量转换对地图折线的影响，无法反映原图相对地面的定位误差。

## 水岸、地标与桥

[西湖多边形关系 2308774](https://www.openstreetmap.org/relation/2308774)提供主体岸线和岛屿，另合并周围水域。简化后保留 20 个水面多边形和 47 个内环。桥下水道在原图中有些未连通，场景补画了短水道。23 处具名地标采用地图点位、建筑或区域的几何中心，或沿线中点，供场景定位。

[《2023 年杨公堤道路提升工程》](https://zjjcmspublic.oss-cn-hangzhou-zwynet-d01-a.internet.cloud.zj.gov.cn/jcms_files/jcms1/web3174/site/attach/-1/2307180935133992946.pdf#page=5)的说明及[第 13–18 页平面图](https://zjjcmspublic.oss-cn-hangzhou-zwynet-d01-a.internet.cloud.zj.gov.cn/jcms_files/jcms1/web3174/site/attach/-1/2307180935133992946.pdf#page=13)用于核对六桥顺序和大致桩号。浚源、隐秀、卧龙三桥采用 OSM 标记桥段的中点。其余桥位按工程图桩号沿杨公堤原始折线估算，再投影到游戏道路。桥坡从岸路基准高度平顺抬升，最高处高出路面 1.8–2.7 m。桥拱高度为游戏设定。

| 正向里程（m） | 桥名 | 相对高度（m） |
| ---: | --- | ---: |
| 7,396 | 浚源桥 | 1.8 |
| 8,046 | 景行桥 | 2.4 |
| 9,384 | 隐秀桥 | 2.0 |
| 9,563 | 卧龙桥 | 2.7 |
| 10,124 | 流金桥 | 2.3 |
| 10,439 | 环璧桥 | 1.8 |

## 沿街场景与背景地势

主线数据还标出了 34 个路口的 41 条具名岔路方向。[街区提取脚本](../scripts/extract-city.py)从原始省级文件选取主线周围相连的支路，并处理建筑轮廓和公交站。当前生成 **404 条支路折线段、2,278 个建筑轮廓、41 处公交站点**。支路中心线合计约 59,655 m，其中包含分段和双向分幅，不能按新增道路净里程计算。游戏按道路类型设置宽度。建筑优先读取图上高度或楼层，缺失时按用途、轮廓大小和街区推测。部分地标周围会隐藏普通建筑。

远景取自 [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) 的 [Skadi 高程瓦片](https://github.com/tilezen/joerd/blob/master/docs/formats.md)。保留每隔 2 角秒的样本，减去 26 m 以压低树冠和低矮建筑的影响，屏蔽部分市区屋顶，并在道路附近逐渐削平。采样只用于背景起伏。赛道路面和桥梁没有使用这些数值作为实测高程。

## 车流与道路通行

原地图共用的节点在弯道平滑后重新连接，包括北山街接环城西路、庆春路接延安路的路口。自由巡游按相连路面的实际形状计算能开到哪里，支路止于游玩范围边缘。模拟中没有套用现实的单行限制或分时通行政策。

轿车、出租车、SUV 和公交车在主路上双向行驶，自由巡游额外开放六组街区车流。九处路口采用错开相位的 36 秒压缩灯控周期。前车排队或红灯时，普通车辆会减速停车。环湖竞速保持绿灯，计时赛关闭社会车流。游玩过程无需请求实时路况、在线地图或设备定位。

[实景照片](ART.md#西湖实景摄影)取自西湖，车内看到的是游戏渲染的三维场景。树木、店招、建筑外立面和街道设施为模拟布置。查看[环湖街景图册](WEST-LAKE-ART.md)了解主要建筑、沿途树种和实景参考。

## 来源与许可

- 地理数据 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)。原始摘录及以 OSM 为基础的道路、水域、地标、建筑和公交站衍生数据依照 [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/)（ODbL 1.0）提供。原始浙江文件来自 [OpenStreetMap France](https://download.openstreetmap.fr/extracts/asia/china/)，数据时间为 2026-12-25 00:45:51 UTC。
- 地形数据另见 [Mapzen / Terrain Tiles 来源与署名](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)。SRTM 由 NASA、NGA 采集，USGS 分发。SRTM data courtesy of the U.S. Geological Survey.
- 仓库包含[压缩的 OSM 选段](../scripts/hangzhou-osm.json.gz)、[生成的环线数据](../src/game/hangzhou-data.ts)和[生成的街区及地形数据](../src/game/city-data.ts)。游玩时无需联网查询地图。

## 复现和校验

在仓库根目录使用 Python 3.11、uv 和 Node.js。只校验环线时无需下载整省地图。去掉第一条命令的 `--check` 可从仓库摘录重新生成环线数据。

```sh
uv run --python 3.11 scripts/hangzhou.py --check
node --experimental-strip-types --test tests/hangzhou.test.ts
```

若要从上游输入文件重新提取，请核对下表的 SHA-256。浙江下载链接滚动更新，之后下载的同名文件可能已不同。原始省级 PBF 和高程瓦片未随仓库分发。

| 输入文件 | SHA-256 |
| --- | --- |
| [`zhejiang.osm.pbf`](https://download.openstreetmap.fr/extracts/asia/china/zhejiang-latest.osm.pbf) | `67aca1485f9b849e96f8ebd5b86a8d260ff9c21b5e2631b0b20de091860bbd28` |
| [`N30E120.hgt.gz`](https://s3.amazonaws.com/elevation-tiles-prod/skadi/N30/N30E120.hgt.gz) | `039632d32f2365ca52edae7fac45381e087ce2cd5383a5f4dac8af189aca76d6` |

```sh
uv run --python 3.11 scripts/hangzhou.py --extract zhejiang.osm.pbf --check
uv run --python 3.11 scripts/extract-city.py zhejiang.osm.pbf N30E120.hgt.gz
```

第一条命令将原始提取结果与仓库摘录、生成数据比对，去掉 `--check` 会重建两者。第二条命令重建街区与地势。使用其他日期的地图时，应先核对道路编号、方向、接点、岸线与数据许可，再更新脚本和校验值。

## 地标实景参考与建模取舍

地标、堤道和桥位沿用上文的 OpenStreetMap 坐标。[西湖地标模块](../src/render/west-lake-landmarks.ts) 另列出了手工选取的桥头、亭榭和三潭石塔坐标。它们不随数据脚本自动更新。模型由程序生成，参考资料中的照片只用于核对外观。

| 景物 | 实景依据 | 游戏中的处理 |
| --- | --- | --- |
| 雷峰塔与保俶塔 | [杭州市英文网的雷峰塔实景](https://www.ehangzhou.gov.cn/2023-02/15/c_283567.htm)、[雷峰塔建筑轮廓与高度](https://www.openstreetmap.org/way/229726934)、[杭州政协网《宝石流霞映碧湖》](https://www.hzzx.gov.cn/hzzx/content/2010-10/26/content_5138064.htm) | 雷峰塔约 71.7 米，五层八角，带回廊和金色塔刹。保俶塔约 45 米，七层八面，砖身逐层收分。山顶近景、树冠和夜间灯带按驾驶视角重建。 |
| 断桥与西泠桥 | [杭州市档案馆《建筑》](https://www.hzarchives.org.cn/info/6791)、[人民周刊网《杭州的桥之西泠桥》](https://www.peopleweekly.cn/html/2024/rmrm_0827/222478.html) | 两桥的单孔净跨分别取 6.1 米和 7.4 米。地图中的跨水路段包括两端引道。西泠桥降低拱高，桥面与可驾驶的孤山路齐平。 |
| 集贤亭、长桥与湖面 | [杭州网的集贤亭复建报道](https://hznews.hangzhou.com.cn/chengshi/content/2013-03/09/content_4639109.htm)、[杭州政协网《夕影亭焕新归来》](https://www.hzzx.gov.cn/cshz/content/2025-05/07/content_8989039.htm)、[生态中国网《杭州西湖》](https://eco.gov.cn/news_info/40315.html) | 用六柱水亭、八角重檐亭和曲折的双投桥区分两处湖岸。白堤、苏堤的桃柳按段布置。三潭石塔按地图定位，手划船和荷花按水域范围点缀。 |
| 岳王庙与净慈寺 | 杭州政协网关于[岳王庙](https://www.hzzx.gov.cn/cshz/content/2023-01/18/content_8451455.htm)、[净慈寺遗址](https://www.hzzx.gov.cn/cshz/content/2021-12/26/content_8129418_2.htm)和[南屏晚钟](https://www.hzzx.gov.cn/cshz/content/2017-01/05/content_6436827.htm)的介绍 | 重点表现山门、主殿、钟楼和悬钟。院落、门前广场和景区入口经过简化，匾额由游戏绘制。 |

每处建筑和每段堤岸单独裁剪。远处的塔保留轮廓，省略栏杆、窗棂等小构件。[地标测试](../tests/west-lake-landmarks.test.ts) 核对正反向位置、塔高、道路净空和水面物件。
