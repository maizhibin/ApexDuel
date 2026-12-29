**English** · [简体中文](../NORDSCHLEIFE.md) · [All circuits](CIRCUITS.md)

# Nürburgring Nordschleife

[Try a lap from T13](https://maizhibin.github.io/ApexDuel/?lang=en#race/1/%E7%BA%BD%E5%8D%9A%E6%A0%BC%E6%9E%97%E5%8C%97%E7%8E%AF/forward/clear/day/solo/1/5/normal). The game uses the [full 20.832 km Nordschleife](https://nuerburgring.de/info/nuerburgring/records?locale=en) without the Grand Prix course. Start from rest opposite the middle of the T13 grandstand. Yellow shows the current road and dashed grey the [previous layout](https://github.com/maizhibin/ApexDuel/tree/3a87346). Both lines show height relative to their own start and distance along the lap.

![Full lap elevation range, previously 153 m and now about 293 m](../nordschleife-profile.svg)

[Try a lap at dusk](https://maizhibin.github.io/ApexDuel/?lang=en#race/1/%E7%BA%BD%E5%8D%9A%E6%A0%BC%E6%9E%97%E5%8C%97%E7%8E%AF/forward/clear/dusk/solo/1/3/adaptive). Switch to windshield view as you enter the forest to see shadows and reflections move across the hood. [See in-game lighting examples](LIGHTING.md#try-the-nordschleife).

## What to look for on a lap

Distances below follow the forward lap. Heights refer to the smoothed centerline. Grades describe the slope in the direction of travel. Reverse races use the same road with the corners, gradients, verges and approach cues reversed.

| Distance | Section | What to expect |
| ---: | --- | --- |
| 0.000 km | T13 | The grid climbs at about 4.9%. The high point, around 628 m above sea level, comes just 120 m into the lap. |
| 2.241 km | Flugplatz | The right turn comes into view as you approach the crest. |
| 3.864 km | Aremberg | Gravel on the outside, grass on the inside. Pass under a road bridge on exit. |
| 4.502 km | Fuchsröhre | An 11% descent turns into a compression followed by a climb. |
| 7.436 km | Wehrseifen | The sequence tightens into a left with a local centerline radius of about 20 m. |
| 8.051 km | Breidscheid | Cross the valley floor at roughly 335 m and climb out of town toward Ex-Mühle. |
| 12.051 km | Karussell | Drop onto the banked concrete inside the turn. The asphalt outside is flatter. |
| 12.866 km | Hohe Acht | A 15.5% climb leads to a change in grip near the crest. |
| 14.282 km | Brünnchen | Look for the spectator clearing and an uphill exit. |
| 15.781 km | Pflanzgarten to Stefan-Bellof-S | The tyres unload over the crest as the road drops at about 14.1%. |
| 16.981 km | Kleines Karussell | A second, shorter concrete trough. |
| 18.500 km | Döttinger Höhe | The long straight still rolls. Pass Tiergarten and Hohenrain to reach T13. |

![Entering the valley at Breidscheid on the way to Ex-Mühle](../nordschleife-breidscheid.webp)

Drivers, AI and the racing line share one 3D centerline. Grade affects acceleration and braking. Banking changes the lateral force the tyres need to supply. Crests unload the suspension and dips increase the load. The [vehicle model](../../src/game/road-forces.ts) keeps the tyres in contact and limits the normal load factor to 0.58–1.36. It omits flight, landing impacts and individual slab bumps. Each Karussell uses separate planes for the inside trough and outside pavement. The two tyre contact heights set the tilt of the axle. The dry racing line favors the trough.

![Concrete panels, joints and outer asphalt at the Karussell](../nordschleife-karussell.webp)

## Sources and processing

- **Layout** — [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The [2026-12-27 route extract](../../scripts/nordschleife-osm.json) follows 53 connected ways with 1,067 distinct nodes starting at [T13](https://www.openstreetmap.org/way/41395670). The extract and [derived geographic database](../../src/game/nordschleife-data.ts) are available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
- **Heights and imagery** — © GeoBasis-DE / LVermGeoRP, [dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0), [www.lvermgeo.rlp.de](https://lvermgeo.rlp.de/geodaten-geoshop/open-data) [Daten bearbeitet]. The 2025 [DGM1 terrain](https://geoshop.rlp.de/opendata-dgm1.html) and [DOM1 surface](https://geoshop.rlp.de/opendata-dom1.html) models cover the surrounding area in Rhineland-Palatinate. [DOP20 orthophotos](https://geoshop.rlp.de/opendata-dop20.html) informed guardrail offsets around larger runoffs and landmark placement. Original imagery is neither bundled nor requested at runtime.
- **Coordinates** — ETRS89 / UTM 32N (EPSG:25832), heights in DHHN2016. The game origin is approximately 100 m along the first T13 way. The actual timing line, resurfacing and later construction may differ.
- **Distance and slopes** — Smooth the closed curve to reduce digitizing noise. Interpolate the 1 m terrain grid every 0.5 m across the pavement. At five bridges, join approach heights and grades to avoid following the road underneath. Fit a common horizontal scale (×1.0005111) to the 3D lap distance, preserving the vertical scale. Store periodic cubic B-spline coefficients every 6 m and [evaluate the road](../../src/game/nordschleife.ts) at 1 m intervals. The resulting elevation range is **292.92 m**. Sample spacing describes the calculation. Accuracy depends on the source map, terrain grid and filtering.
- **Width and scenery** — Road width blends between sections with a minimum of 8.5 m for standing starts and overtaking. Selected [guardrails and gravel traps](../../src/game/ring-verges.ts) use approximate offsets from imagery. Other barriers use a common offset. Distant relief comes from a 32 m grid. For each 12 m of road, the 80th percentile of surface height above ground in five bands per side estimates tree cover and clearings. The trees, [solar canopy at T13](https://nuerburgring.de/news/photovoltaik-und-schnelllader-bringen-gruene-energie-an-die-nordschleife?locale=en), bridges, buildings, 35 section signs and road graffiti are stylized. Braking points and lap times apply only in the game.

## Reproduction and checks

The game, build and standalone version use the checked-in data. To verify the terrain with [uv](https://docs.astral.sh/uv/), run the following from the repository root. The first command downloads 44 terrain tiles and 27 surface tiles. Omit `--download` to reuse the cache.

```sh
uv run --script scripts/nordschleife.py /tmp/apex-ring --download --verbose --check
pnpm test
node --experimental-strip-types scripts/trial-references.mjs --check
```

The [converter](../../scripts/nordschleife.py) checks SHA-256 digests for [DGM1](../../scripts/nordschleife-dgm1.sha256) and [DOM1](../../scripts/nordschleife-dom1.sha256). If the state's `current` directory changes, use matching 2025 files. Omitting `--check` rewrites the data. The median horizontal distance from each input node to its nearest one-meter sample is 0.27 m, with a maximum of 0.59 m. This only measures fidelity to the input coordinates.

[Regression tests](../../tests/nordschleife.test.ts) check landmark coordinates, grades, banking, gravel traps and barriers in both directions. Previous Nordschleife times and ghosts stay in their original local records. This layout has separate records. Other circuits keep their existing times.
