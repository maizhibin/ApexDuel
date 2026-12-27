**English** · [简体中文](../HANGZHOU-DATA.md)

# Hangzhou West Lake Loop data and design choices

The **12.192 km** lap starts on Beishan Street and runs clockwise with the lake on your right. It follows Hangzhou’s street network, with adjustments to road widths, corner radii and bridge profiles for racing. Reverse mode follows the same centerline in the opposite direction. For travel in Hangzhou, follow posted signs and [local traffic rules](https://zfgb.hangzhou.gov.cn/upload/default/bigfile/2025/06/13/20250613_8d7a231d3e1ada34009dcffa25d04373.pdf#page=3). The course is unsuitable for navigation.

| Forward distance (km) | Local name | Street |
| --- | --- | --- |
| 0–1.326 | 北山街 | Beishan Street |
| 1.326–1.646 | 环城西路 | Huancheng West Road |
| 1.646–2.151 | 庆春路 | Qingchun Road |
| 2.151–3.017 | 延安路 | Yan'an Road |
| 3.017–3.143 | 解放路 | Jiefang Road |
| 3.143–7.271 | 南山路 | Nanshan Road |
| 7.271–10.625 | 杨公堤及北端连接线 | Yanggong Causeway and north connector |
| 10.625–12.192 | 北山街 | Beishan Street |

## Road geometry

- `ROUTE` in the [conversion script](../../scripts/hangzhou.py) lists 40 connected OpenStreetMap ways in driving order. The forward lap follows their mapped direction over 302 segments between adjacent nodes. It takes the [right turn at the north end of Yanggong Causeway](https://www.openstreetmap.org/way/1458187379) and avoids Su Causeway, Bai Causeway and the Hubin pedestrian street.
- Roads, water and landmarks share WGS84 coordinates. The start is at approximately 120.140743° E, 30.2593332° N. The script converts longitude and latitude to local east and north distances in meters. It then rotates the scene so the grid faces −Z with +X on the driver's right. Reverse mode negates both X and Z and wraps the negative lap distance modulo the lap length. The [coordinate and street lookup functions](../../src/game/hangzhou.ts) handle both directions.
- The source polyline measures **12,297.3 m**. Straightening the grid, simplifying the line and rounding intersections leaves 140 control points. The tightest design radius is 44.5 m. The game samples the resulting **12,191.586 m** course about once per meter.
- Sampling the course every half meter and measuring the shortest distance to the source polyline gives a median of **0.17 m**, a 95th percentile of **2.45 m** and a maximum of **11.15 m**. Including the reverse comparison from the map to the course gives a discrete Hausdorff distance of **16.83 m**. These figures measure how much the conversion changes the line. They cannot establish how closely the source map matches a ground survey.

## Shoreline, landmarks and bridges

[West Lake relation 2308774](https://www.openstreetmap.org/relation/2308774) supplies the main shoreline and islands. After merging nearby waters and simplifying the boundaries, 20 water polygons with 47 interior rings remain. Short channels connect gaps in the mapped water beneath bridges. The scene locates 23 named landmarks using mapped points, building or area centroids, or midpoints along paths.

The [2023 Yanggong Causeway road improvement plans](https://zjjcmspublic.oss-cn-hangzhou-zwynet-d01-a.internet.cloud.zj.gov.cn/jcms_files/jcms1/web3174/site/attach/-1/2307180935133992946.pdf#page=5) and [drawings on pages 13–18](https://zjjcmspublic.oss-cn-hangzhou-zwynet-d01-a.internet.cloud.zj.gov.cn/jcms_files/jcms1/web3174/site/attach/-1/2307180935133992946.pdf#page=13) establish the order and approximate spacing of the six bridges. Junyuan, Yinxiu and Wolong use the midpoints of bridge segments in OSM. The script estimates the other three positions by measuring the distances shown on the plans along the original causeway polyline. It projects each position onto the game course. The approaches rise smoothly to crests 1.8–2.7 m above the road on the banks. The heights are design choices for the game.

| Forward distance (m) | Bridge | Rise (m) |
| ---: | --- | ---: |
| 7,396 | Junyuan 浚源桥 | 1.8 |
| 8,046 | Jingxing 景行桥 | 2.4 |
| 9,384 | Yinxiu 隐秀桥 | 2.0 |
| 9,563 | Wolong 卧龙桥 | 2.7 |
| 10,124 | Liujin 流金桥 | 2.3 |
| 10,439 | Huanbi 环璧桥 | 1.8 |

## Streetscape and background terrain

The main loop data locates 41 named side street approaches at 34 junctions. A separate [city extraction script](../../scripts/extract-city.py) selects connected side streets, building footprints and bus stops from the provincial map. It produces **404 street polylines, 2,278 building footprints and 41 bus stops**. Their combined centerline length of about 59,655 m counts individual street segments and separate carriageways, so it overstates the extra road mileage. The game assigns widths by road type. Buildings use mapped heights or floor counts where available. Otherwise the script estimates them from building use, footprint size and district. The renderer omits some buildings close to landmarks.

The distant hills come from a [Skadi elevation tile](https://github.com/tilezen/joerd/blob/master/docs/formats.md) distributed through [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/). The script samples at two arcseconds, subtracts 26 m to reduce the influence of trees and low buildings, masks some urban rooftops and fades the terrain to road level near streets. These samples shape the background only. They provide no surveyed elevations for the road or bridge decks.

## Traffic and street access

The game reconnects the shared OpenStreetMap nodes at rounded corners, including Beishan Street at Huancheng West Road and Qingchun Road at Yan’an Road. Free drive uses the combined footprint of the road surfaces. Streets end at the edge of the playable area. One-way restrictions and real access hours do not apply in the simulation.

Private cars, taxis, SUVs and buses follow both directions of the main road. Free drive adds traffic on six neighborhood circuits. Nine intersections have a shortened 36-second signal cycle with different offsets. Civilian vehicles slow down for queues and red lights. Lake races keep signals green. Time trials have no civilian traffic. No traffic service, map tile server or location permission is needed during play.

[The photo gallery](ART.md#west-lake-photography) contains real photographs of the lake. The view from the car is a 3D reconstruction. Tree placement, storefronts, facades and roadway furniture are illustrative. See the [scenery guide](WEST-LAKE-ART.md) for buildings, tree species and location references.

## Sources and licensing

- Geographic data [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The extract and OSM-derived databases of streets, water, landmarks, buildings and bus stops are available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/) (ODbL 1.0). [OpenStreetMap France](https://download.openstreetmap.fr/extracts/asia/china/) provided the Zhejiang extract dated 2026-12-25 00:45:51 UTC.
- See [Mapzen / Terrain Tiles attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) for elevation sources. NASA and NGA collected SRTM data. SRTM data courtesy of the U.S. Geological Survey.
- The repository includes the [compressed OSM subset](../../scripts/hangzhou-osm.json.gz), [generated course data](../../src/game/hangzhou-data.ts) and [generated city and terrain data](../../src/game/city-data.ts). Gameplay requires no online map requests.

## Reproducing and checking the data

Run the following commands from the repository root with Python 3.11, uv and Node.js. The included subset is enough to check the course. Omit `--check` from the first command to regenerate the course data from that subset.

```sh
uv run --python 3.11 scripts/hangzhou.py --check
node --experimental-strip-types --test tests/hangzhou.test.ts
```

To extract all data again, verify the input files against these SHA-256 hashes. The Zhejiang URL points to a rolling extract, so a later download may contain different data. The repository does not include the provincial PBF or the original elevation tile.

| Input file | SHA-256 |
| --- | --- |
| [`zhejiang.osm.pbf`](https://download.openstreetmap.fr/extracts/asia/china/zhejiang-latest.osm.pbf) | `67aca1485f9b849e96f8ebd5b86a8d260ff9c21b5e2631b0b20de091860bbd28` |
| [`N30E120.hgt.gz`](https://s3.amazonaws.com/elevation-tiles-prod/skadi/N30/N30E120.hgt.gz) | `039632d32f2365ca52edae7fac45381e087ce2cd5383a5f4dac8af189aca76d6` |

```sh
uv run --python 3.11 scripts/hangzhou.py --extract zhejiang.osm.pbf --check
uv run --python 3.11 scripts/extract-city.py zhejiang.osm.pbf N30E120.hgt.gz
```

The first command compares a fresh extraction with the included subset and generated course data. Omit `--check` to rebuild both files. The second command regenerates the surrounding streets, buildings, bus stops and terrain. Before switching to another map snapshot, review the way IDs, directions, connections, shoreline and licenses, then update the scripts and checksums.

## Landmark references and modeling choices

Landmarks, causeways and bridges use the OpenStreetMap coordinates described above. The [West Lake landmark module](../../src/render/west-lake-landmarks.ts) also includes manually selected coordinates for bridge approaches, pavilions and the three stone pagodas. The extraction scripts leave these points unchanged. The game generates its own geometry. Photographs served as visual references only.

| Landmark | Reference | In the game |
| --- | --- | --- |
| Leifeng and Baochu pagodas | [Hangzhou’s photograph of Leifeng Pagoda](https://www.ehangzhou.gov.cn/2023-02/15/c_283567.htm), [its mapped footprint and height](https://www.openstreetmap.org/way/229726934) and [Hangzhou CPPCC’s account of Baoshi Hill](https://www.hzzx.gov.cn/hzzx/content/2010-10/26/content_5138064.htm) | Leifeng rises about 71.7 m, with five octagonal galleries and a golden finial. Baochu stands about 45 m tall, with seven tapering tiers of octagonal brickwork. The hilltops, tree canopies and night lighting are designed for the view from the road. |
| Broken Bridge and Xiling Bridge | [Hangzhou Municipal Archives](https://www.hzarchives.org.cn/info/6791) and [People Weekly on Xiling Bridge](https://www.peopleweekly.cn/html/2024/rmrm_0827/222478.html) | The single arches span 6.1 m and 7.4 m respectively. The mapped crossings include the approaches on both banks. A shallower arch keeps Xiling Bridge flush with the drivable surface of Gushan Road. |
| Jixian Pavilion, Long Bridge and the lake | [Hangzhou.com on the reconstruction of Jixian Pavilion](https://hznews.hangzhou.com.cn/chengshi/content/2013-03/09/content_4639109.htm), [Hangzhou CPPCC on Xiying Pavilion](https://www.hzzx.gov.cn/cshz/content/2025-05/07/content_8989039.htm) and [Eco China on West Lake](https://eco.gov.cn/news_info/40315.html) | Look for six columns at Jixian Pavilion and a double roof on the octagonal Xiying Pavilion beside winding Shuangtou Bridge. Peaches and willows line the Bai and Su causeways. The three stone pagodas follow mapped locations. Skiffs and lotus patches occupy selected areas of open water. |
| Yue Fei and Jingci temples | Hangzhou CPPCC on [Yue Fei Temple](https://www.hzzx.gov.cn/cshz/content/2023-01/18/content_8451455.htm), [the Jingci Temple site](https://www.hzzx.gov.cn/cshz/content/2021-12/26/content_8129418_2.htm) and [the Evening Bell at Nanping Hill](https://www.hzzx.gov.cn/cshz/content/2017-01/05/content_6436827.htm) | The models focus on the gates, main halls, bell tower and suspended bell. Courtyards, forecourts and park entrances use simplified layouts. The game draws its own signboards. |

Each building and section of causeway can be culled separately. Distant pagodas retain their silhouettes while dropping small details such as balusters and window bars. The [landmark tests](../../tests/west-lake-landmarks.test.ts) check positions in both directions, tower heights, road clearance and the placement of objects on water.
