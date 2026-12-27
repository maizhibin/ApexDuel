**English** · [简体中文](../CIRCUITS.md) · [Back to Apex Duel](../../README.md)

# Circuits and driving directions

Apex Duel has seven original circuits, four Formula 1 Grand Prix layouts, the Nürburgring Nordschleife and the West Lake street loop. Drive each of the 13 circuits forward or in reverse for 26 routes in all. The game measures lap length along the centerline on a flat map. Your line, speed and the weather all affect your lap time.

## Original circuits

Start at **Skywing Speedway** to practice launches and passing. Once you know when to brake, try linking the corners at **Yunfeng International** and **Silver Fir Circuit**. The four routes below are also available under **Race setup → Originals**, including in the offline edition.

![Cargo ships and cranes at Star Harbor, a rock arch across the track at Red Rock Canyon, and the cable-stayed bridge and sailboats at Mirror Lake](original-circuits.webp)

| Circuit | Lap length | Forward | Reverse |
| --- | ---: | --- | --- |
| Star Harbor | 4.470 km | The main straight runs for about 1.18 km across the start/finish line. Draft along the docks, then move left to brake for the right-hander at the end. Leave room to straighten the car between the right-angle turns in the inner harbor. | The first left comes up sooner. Tackle the changes of direction downtown, then pass the lighthouse onto the coastal straight. |
| Red Rock Canyon | 3.310 km | Turn left after the rock arch. Two hairpins follow in opposite directions, each with a radius of about 45 m. Take a little speed off into the first so you can change direction quickly. | Pass beneath the wind turbines first. The hairpins come in the final section. Line up with the rock arch on exit and sprint to the finish. |
| Mirror Lake | 3.918 km | The climb begins just past the lakeside cable-stayed bridge. The high point is 64 m above the start. A long descent follows the ridge bends. Watch for the racing line turning red earlier on the way down. | Climb past the cabins first. The summit bends swap their entry and exit points. Descend to the lake and use the bridge towers to spot the return to the main straight. |
| [Aurora Bay](AURORA.md) | 4.390 km | Follow the north shore around the sea ice and climb to a ridge 78 m high. A tight right awaits at the foot of the long descent. Look for the aurora on clear nights. | Pass the lighthouse and fishing village on your right, then turn sharply left. Climb through the bends and descend from the summit to the north shore. |

The game includes the [control points and elevation profiles for the original routes](../../src/game/original-routes.ts). It draws the harbor cranes, cargo ships, canyon wind turbines, mountain cabins and bridge towers procedurally. The water and turbine blades move with the race clock.

## Real-world circuits

| Circuit | In-game lap | Forward lap guide | Layout and distance references |
| --- | ---: | --- | --- |
| 🇮🇹 Monza | 5.793 km | Go right then left at the end of the main straight. Take both Lesmo right-handers, accelerate out of Ascari and follow the widening arc through Parabolica. | [FIA Italian Grand Prix map](https://www.fia.com/system/files/decision-document/2025_italian_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exit_map_quarantine_zone_and_red_zones.pdf#page=2) · [Monza corner guide](https://www.monzanet.it/tracciato-pista-monza/) |
| 🇬🇧 Silverstone | 5.891 km | Start with Abbey and Farm, then tighten your line at The Loop. After Copse, link Maggotts, Becketts and Chapel before heading down the Hangar Straight to Stowe. | [FIA British Grand Prix map](https://www.fia.com/system/files/decision-document/2025_british_grand_prix_-_event_notes_-_circuit_map_v2.pdf#page=2) · [Silverstone corner map](https://www.silverstone.co.uk/sites/default/files/pdf/British%20GT%202025%20Map.pdf#page=1) |
| 🇨🇳 Shanghai International | 5.451 km | The opening right tightens from Turn 1, then the track opens out to the left through Turns 3 and 4. Change direction through Turns 7 and 8. Turn 13 leads onto the back straight. Prepare early for the Turn 14 hairpin. | [FIA Chinese Grand Prix map](https://www.fia.com/system/files/decision-document/2026_chinese_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_battery_containment_area_and_red_zone.pdf#page=2) · [Formula 1 circuit guide](https://www.formula1.com/en/racing/2025/china/circuit) |
| 🇦🇹 Red Bull Ring | 4.326 km | Turn right off the start, take the gentle kink at Turn 2 and brake hard for the right at Turn 3. Link the left-handers in the middle sector, then negotiate Rindt and the final right back onto the main straight. | [FIA Austrian Grand Prix map](https://www.fia.com/system/files/decision-document/2025_spielberg_event_-_circuit_map_-_spielberg_2025_0.pdf#page=2) · [Red Bull Ring length and corner names](https://www.redbullring.com/en/events-tickets/formula-1/formula-1-circuit/) |
| 🇩🇪 Nürburgring Nordschleife | 20.832 km | Leave T13 for the Hatzenbach bends and Flugplatz. Cross the dip at Fuchsröhre and head downhill toward Breidscheid. Climb through the Karussell, then use the long Döttinger Höhe straight to reach the final section. | [Official Nürburgring timing rules](https://www.nuerburgring.de/info/nuerburgring/records?locale=en) · [Nordschleife sections and kilometer markers](https://www.doc-scholl.de/fileadmin/website/Strecken%C3%BCbersicht/Streckenplaene/Streckenskizze_NBR.pdf) · [Section-by-section driving guide](https://www.nordschleife-erfahren.de/streckenuebersicht/streckenverlauf/) |

## City series · Hangzhou

**West Lake, 12.192 km.** Follow Beishan Street, Huancheng West Road, Qingchun Road, Yan’an Road, Jiefang Road, Nanshan Road and Yanggong Causeway. Race on this loop or take a turn onto the surrounding streets in Free drive. [Street, shoreline and terrain data](HANGZHOU-DATA.md) give the positions, licenses and differences from the real streets.

## The Nordschleife and reverse races

The full 20.832 km Nordschleife lap starts and finishes at T13 and stays clear of the Grand Prix circuit to the south. [Part 5 of the Nürburgring's official history](https://nuerburgring.de/news/roadto100-teil-5-nordschleife-sektion-1-nordkehre-hatzenbach-hocheichen?locale=de) informed the elevation profile. The game scales down the elevation changes. Breidscheid sits 153 m below T13, and the route climbs back about 145 m by Hohe Acht. The grid is level, and the steepest grade is about 8.2%.

Reverse races are a game mode. The start/finish line stays in place, and you drive the same layout in the opposite direction. Left turns become right turns, climbs become descents, and the game recalculates corner cues, braking distance boards and AI plans. At the same speed and grip, the dynamic racing line calls for earlier braking downhill and slightly later braking uphill.

## How the game models a circuit

The five real-world layouts were built by hand from published maps, using the starting direction, sequence of major corners and their relative positions. The [Grand Prix control points](../../src/game/grand-prix.ts) and [Nordschleife control points](../../src/game/nordschleife.ts) define the intersections of adjacent straights and the radius of each turn. The [circuit generator](../../src/game/circuit.ts) joins the straights with tangent arcs and scales the layout uniformly to match the published lap length. The map, track surface, physics, racing line and AI all use the same sampled points. The game runs without loading official circuit maps or third-party game models.

The main racing surface has a constant width. Side streets in Hangzhou vary by road class. The game omits banking and separate pit lanes. The Nordschleife, Mirror Lake, Aurora Bay and the six bridges on Yanggong Causeway have elevation changes. The other circuits are flat. To make the routes easier to drive with a keyboard or touchscreen, some tight corners have wider radii and compound turns use several arcs. Segment lengths, braking points and lap times apply only in Apex Duel.

## Scenery and landmarks

The game uses original, stylized models. Landmark sizes and positions are adjusted so you can recognize each venue from the driver's view. Visual references include the [grandstand tower at Monza](https://www.monzanet.it/media/2023/03/Monza-Hospitality.pdf#page=9), [Silverstone's Wing building](https://populous.com/showcases/silverstone-circuit), [the oval bridge over the track at Shanghai](https://tilke.de/wp-content/uploads/2025/05/2025-Tilke-Portfolio-Architecture-LQ-1.pdf#page=32) and [the steel bull and arch at Spielberg](https://www.redbullring.com/en/history/).

Sections of metal guardrail line the Nordschleife. Grassy banks, forests and trackside buildings share [one terrain mesh](../../src/game/terrain.ts). The game loads nearby sections of track and terrain around each player, including parallel stretches of road.

## Verification

`pnpm test` checks lap lengths, both directions, gradients, starting straights, terrain clearance, spacing between nonadjacent sections and how the racing line works with vehicle physics. It also runs mixed car classes through lapping scenarios in showers.

Both field tests below leave the player cars stationary on the grid to check that AI drivers can get around them and complete every lap.

| Command | Grid and weather | Race coverage |
| --- | --- | --- |
| `pnpm test:field --quick` | Solo uses a Mustang with 5 AI rivals. Split Screen uses an M4 and a Formula car with 4 AI rivals. Both run in clear weather, rain, snow and showers. | 26 routes × 3 difficulty levels × 4 weather settings × 2 grids, for 624 races of 3 laps each. |
| `pnpm test:field clear` | Solo tests each car with 1, 3 or 5 AI rivals. Split Screen tests every pair of cars with 2 or 4 AI rivals. Replace `clear` with `rain`, `snow` or `showers` to test another weather setting. | All routes and all three difficulty levels, with both 3-lap and 5-lap races. For N cars in the garage, each weather setting runs 156 × (3N + 2N²) races. |
