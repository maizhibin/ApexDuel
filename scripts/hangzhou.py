#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["osmium==4.4.0", "shapely==2.1.2"]
# ///
"""Build the offline West Lake geometry from an attributed, pinned OSM subset."""

import argparse
from collections import defaultdict
from hashlib import sha256
from itertools import pairwise
import gzip
import json
import math
from pathlib import Path

import shapely as geo
from shapely import LineString, Point, Polygon
from shapely.ops import substring

HERE = Path(__file__).resolve().parent
SNAPSHOT = HERE / "hangzhou-osm.json.gz"
OUTPUT = HERE.parent / "src/game/hangzhou-data.ts"
PBF_HASH = "67aca1485f9b849e96f8ebd5b86a8d260ff9c21b5e2631b0b20de091860bbd28"

# Clockwise, in OSM way order. 1458187379 is the unsigned secondary_link
# turning east at the north end of Yanggong Causeway.
ROUTE = {
    "北山街": [504565894, 565661262, 29021290, 1363645702],
    "环城西路": [1363645701, 4378422],
    "庆春路": [4318224, 504559378],
    "延安路": [515470739, 1567927975],
    "解放路": [389682324],
    "南山路": [
        548309841,
        1366299799,
        1363867510,
        976816600,
        4324624,
        976816607,
        1363867509,
        24633192,
        1365049194,
        589390768,
        1363790580,
        548309843,
        565661278,
        1366299788,
        1366299787,
        589384551,
    ],
    "杨公堤": [
        833784383,
        833784382,
        975338143,
        4477339,
        1366299797,
        1572178322,
        504564912,
        4477341,
        159190071,
        159190072,
        159190068,
        159190074,
        1458187379,
    ],
}
ROUTE_WAYS = [w for group in ROUTE.values() for w in group]
WATER = [2308774, 2162646, 2162647, 13122932, 13163966, 13190255]
PONDS = [
    62124950,
    161419347,
    161451435,
    161451437,
    161451441,
    161451453,
    206081946,
    206081952,
    583931351,
    675833194,
    675833195,
    676314607,
    676314608,
    706908893,
    866158870,
    975338234,
    975338235,
    975346721,
    975710363,
    975870009,
    979195312,
    979543006,
    979543008,
]
NODES = [
    775020312,
    1256828035,
    1468743758,
    1468743785,
    1468743791,
    1468743794,
    1468743804,
    1881729397,
    4499829091,
    5311554022,
    5312284654,
    9035381270,
    9035381271,
    9035381272,
    4427428615,
]
SITES = [
    229726934,
    399030896,
    676314612,
    435906176,
    445291616,
    975360503,
    28538289,
    28538250,
]
ROAD_TYPES = {
    "primary",
    "secondary",
    "tertiary",
    "primary_link",
    "secondary_link",
    "tertiary_link",
    "residential",
    "unclassified",
}
SOURCE = (
    "© OpenStreetMap contributors | https://www.openstreetmap.org/copyright | ODbL 1.0"
)
ORIGIN = (120.140743, 30.2593332)
SCALE = (96234.43899128775, 110856.8242928937)
HEADING = (0.6947412033844207, 0.7192598002946967)


def project(p):
    e, n = ((v - orig) * m for v, orig, m in zip(p, ORIGIN, SCALE))
    a, b = HEADING
    return e * b - n * a, -e * a - n * b


def emit(data):
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"))


def extract(pbf):
    """Keep only public road, water and POI data. Never carry editor metadata."""
    import osmium as osm

    assert sha256(pbf.read_bytes()).hexdigest() == PBF_HASH, (
        "Expected the documented Zhejiang extract"
    )
    rel = {}
    source = osm.FileProcessor(pbf, osm.osm.RELATION).with_filter(
        osm.filter.IdFilter(WATER)
    )
    for r in source:
        rel[r.id] = [[m.ref, m.role] for m in r.members if m.type == "w"]
    selected = set(ROUTE_WAYS + PONDS + SITES) | {
        w for pairs in rel.values() for w, _ in pairs
    }
    landmarks = {}
    ways = {}
    for o in osm.FileProcessor(pbf, osm.osm.NODE).with_filter(
        osm.filter.IdFilter(NODES)
    ):
        landmarks[o.id] = [o.tags["name"], o.lon, o.lat]
    roads = (
        osm.FileProcessor(pbf)
        .with_locations()
        .with_filter(osm.filter.EntityFilter(osm.osm.WAY))
    )
    for o in roads:
        if not len(o.nodes):
            continue
        if o.id not in selected:
            p = o.nodes[0].location
            if not (p.valid() and 120.095 < p.lon < 120.19 and 30.205 < p.lat < 30.295):
                continue
            if (
                o.tags.get("highway") not in ROAD_TYPES
                or not o.tags.get("name")
                or o.tags.get("tunnel") == "yes"
            ):
                continue
        tags = {
            k: v
            for k, v in o.tags
            if k
            in (
                "name",
                "name:en",
                "highway",
                "oneway",
                "bridge",
                "access",
                "motor_vehicle",
                "motorcar",
            )
        }
        ways[o.id] = [tags, [[n.ref, n.lon, n.lat] for n in o.nodes]]
    assert (
        set(rel) == set(WATER)
        and selected <= ways.keys()
        and set(landmarks) == set(NODES)
    )
    # Connect short ways at junctions to other segments of the same street.
    linked = {n for w in ROUTE_WAYS for n, *_ in ways[w][1]}
    for _ in range(3):
        adjacent = {
            k
            for k, (_, points) in ways.items()
            if k not in selected and any(n in linked for n, *_ in points)
        }
        linked = {n for k in adjacent for n, *_ in ways[k][1] if n not in linked}
        selected.update(adjacent)
    return dict(
        license=SOURCE,
        timestamp=source.header.get("osmosis_replication_timestamp"),
        route=ROUTE_WAYS,
        nodes=landmarks,
        relations=rel,
        ways={w: ways[w] for w in sorted(selected)},
    )


def radius_controls(raw):
    # Bring both approaches to the same tangent for the grid and simplify
    # survey noise before solving for non-overlapping tangent circular arcs.
    path = LineString(raw)
    zero = path.project(Point(0, 0))
    swing = [(0.0, 0.0), (0.0, -102.0)]
    swing.extend(
        p for p in raw if math.hypot(*p) > 120 and path.project(Point(p)) > zero
    )
    swing.extend(
        p for p in raw[:-1] if math.hypot(*p) > 120 and path.project(Point(p)) < zero
    )
    swing.extend([(0.0, 102.0), (0.0, 0.0)])
    p = list(LineString(swing).simplify(0.74, preserve_topology=False).coords)
    p = [(round(x, 2), round(z, 2)) for x, z in p]
    radius = 44.5

    def tan(i):
        if i == 0 or i == len(p) - 1:
            return 0.0
        x, z = p[i]
        dx, dz = x - p[i - 1][0], z - p[i - 1][1]
        ex, ez = p[i + 1][0] - x, p[i + 1][1] - z
        return abs(math.tan(math.atan2(dx * ez - dz * ex, dx * ex + dz * ez) / 2))

    def cost(i):
        if i <= 1 or i >= len(p) - 2:
            return math.inf
        return LineString([p[i - 1], p[i + 1]]).distance(Point(p[i]))

    while True:
        # Remove the least significant vertex on any undersized edge.
        conflicts = {
            j
            for i, (a, b) in enumerate(pairwise(p))
            if math.dist(a, b) < radius * (tan(i) + tan(i + 1)) + 0.1
            for j in (i, i + 1)
        }
        if not conflicts:
            break
        i = min(conflicts, key=lambda j: (cost(j), j))
        assert math.isfinite(cost(i))
        p.pop(i)

    # On broad junctions the race surface includes both directions. Ease a
    # sharp turn's tangent intersection outward so the fillet stays closer
    # to the mapped crossing rather than cutting deep into the inside curb.
    def outgoing(a, b):
        length = math.dist(a, b)
        return (b[0] - a[0]) / length, (b[1] - a[1]) / length

    original = p.copy()
    for i in range(2, len(p) - 2):
        x, z = original[i]
        ax, az = outgoing(original[i - 1], original[i])
        bx, bz = outgoing(original[i], original[i + 1])
        v = math.hypot(ax - bx, az - bz)
        if v < 1.2:
            continue
        shift = min(10, (v - 1.2) * 34)
        for j in range(max(2, i - 6), min(len(p) - 2, i + 7)):
            d = math.dist(original[i], original[j])
            w = shift * max(0, 1 - (d / 155) ** 2) ** 2 / v
            p[j] = (
                round(p[j][0] + w * (ax - bx), 2),
                round(p[j][1] + w * (az - bz), 2),
            )
    out = [(0, 0, 0)]
    for i in range(1, len(p) - 1):
        t = tan(i)
        # Share unused tangent length between adjacent bends. Avoid making
        # a subtle change in heading look like a very short hairpin.
        available = min(
            (math.dist(p[i], p[j]) - 0.06) / (t + tan(j)) for j in (i - 1, i + 1)
        )
        target = max(radius, 2.3 / (math.sqrt(1 + t * t) - 1))
        out.append((*p[i], math.floor(100 * min(available, target)) / 100))
    assert all(r >= radius for _, _, r in out[1:])
    assert out[1][0] == out[-1][0] == 0
    return out


def arc_path(controls):
    """Use the same tangent-arc construction as circuit.ts for linear referencing."""
    points = [(0.0, 0.0)]
    for i, (x, z, r) in enumerate(controls[1:], 1):

        def tangent(a, b):
            d = math.dist(a, b)
            return (b[0] - a[0]) / d, (b[1] - a[1]) / d

        a, b = tangent(controls[i - 1][:2], (x, z))
        c, d = tangent((x, z), controls[(i + 1) % len(controls)][:2])
        angle = math.atan2(a * d - b * c, a * c + b * d)
        reach = r * abs(math.tan(angle / 2))
        r = math.copysign(r, angle)
        cx, cz = x - a * reach - b * r, z - b * reach + a * r
        count = math.ceil(2 * abs(angle * r))
        for j in range(count + 1):
            t = angle * j / count
            u, v = math.cos(t), math.sin(t)
            points.append((cx + (b * u + a * v) * r, cz + (b * v - a * u) * r))
    return LineString(points + [(0.0, 0.0)])


def water_polygons(data, coords):
    def dissolve(role, relation):
        chains = [
            LineString(coords(w))
            for w, side in data["relations"][str(relation)]
            if side == role
        ]
        pieces = geo.get_parts(geo.line_merge(geo.MultiLineString(chains)))
        assert all(p.is_closed for p in pieces)
        return geo.union_all([geo.make_valid(Polygon(p)) for p in pieces])

    areas = [dissolve("outer", r).difference(dissolve("inner", r)) for r in WATER]
    areas.extend(geo.make_valid(Polygon(coords(w))) for w in PONDS)
    return geo.union_all(areas)


def convert(data):
    assert data["route"] == ROUTE_WAYS
    landmarks = data["nodes"]
    ways = {int(k): v for k, v in data["ways"].items()}

    def coords(w):
        return [project(p) for _, *p in ways[w][1]]

    raw = []
    for w in ROUTE_WAYS:
        tags, pts = ways[w]
        assert tags["highway"] in ROAD_TYPES and tags.get("oneway") != "-1"
        assert all(
            tags.get(k) not in ("no", "private")
            for k in ["access", "motor_vehicle", "motorcar"]
        )
        if raw:
            assert raw[-1][0] == pts[0][0], w
        raw.extend(pts[1:] if raw else pts)
    assert raw[0][0] == raw[-1][0]
    line = LineString([project(p) for _, *p in raw])
    controls = radius_controls(list(line.coords))
    track = arc_path(controls)
    assert track.is_simple and track.is_ring
    # Compare every half metre against the full-resolution OSM route.
    steps = [i / 2 for i in range(math.ceil(2 * track.length))]
    probes = geo.line_interpolate_point(track, steps)
    errors = sorted(geo.distance(line, probes))
    print(
        f"OSM offset median {errors[len(errors) // 2]:.2f} m, "
        f"P95 {errors[int(0.95 * len(errors))]:.2f} m, max {errors[-1]:.2f} m"
    )
    print(
        f"OSM {line.length:.1f} m, racing surface {track.length:.3f} m, {len(controls)} controls, Hausdorff {geo.hausdorff_distance(line, track, densify=0.1):.2f} m"
    )
    water = water_polygons(data, coords)
    # Centre the three OSM bridge ways directly. Interpolate other bridge
    # positions by station along the unrounded causeway (2023 works plan).
    causeway = line.project(Point(coords(833784383)[0]))
    spans = [
        ("浚源桥", 134, 833784382, 1.8),
        ("景行桥", 780, None, 2.4),
        ("隐秀桥", 2118, 159190071, 2),
        ("卧龙桥", 2300, 159190068, 2.7),
        ("流金桥", 2864, None, 2.3),
        ("环璧桥", 3179, None, 1.8),
    ]
    bridges = []
    for name, station, way, height in spans:
        center = (
            LineString(coords(way)).interpolate(0.5, normalized=True)
            if way
            else line.interpolate(causeway + station)
        )
        s = track.project(center)
        bridges.append([name, round(s, 2), height])
        # Not all water features join under OSM's mapped bridge decks.
        # Short connecting waterways are game scenery, not surveyed banks.
        a, b, p = (
            track.interpolate(s - 1),
            track.interpolate(s + 1),
            track.interpolate(s),
        )
        dx, dz = -(b.y - a.y) / 2, (b.x - a.x) / 2
        end = []
        for sign in [-1, 1]:
            for distance in range(20, 95, 3):
                point = Point(p.x + dx * sign * distance, p.y + dz * sign * distance)
                if point.within(water):
                    break
            end.append(point)
        water = water.union(LineString(end).buffer(8, quad_segs=3))

    def encode(points):
        return " ".join(f"{round(x * 10)} {round(z * 10)}" for x, z in points)

    polygons = []
    for area in sorted(geo.get_parts(water), key=lambda p: -p.area):
        if area.area < 12:
            continue
        poly = area.simplify(1.25, preserve_topology=True)
        rings = [poly.exterior] + [r for r in poly.interiors if Polygon(r).area > 8]
        polygons.append([encode(list(r.coords)[:-1]) for r in rings])

    def restore(stream):
        coords = [int(v) / 10 for v in stream.split()]
        return list(zip(coords[::2], coords[1::2]))

    # Decimetre rounding must not turn a narrow island into an invalid ring.
    result = geo.MultiPolygon(
        [
            Polygon(restore(outer), [restore(h) for h in holes])
            for outer, *holes in polygons
        ]
    )
    assert result.is_valid, geo.is_valid_reason(result)

    # Road branches start at a shared route node. Follow the same named
    # street across way boundaries, clipping the far end after 100 m.
    edges = defaultdict(list)
    for w, (tags, pts) in ways.items():
        if w in ROUTE_WAYS or tags.get("highway") not in ROAD_TYPES:
            continue
        name = tags.get("name", "").split(" ")[0]
        if not name or tags.get("access") == "private":
            continue
        for a, b in pairwise(pts):
            edges[a[0]].append((name, b[0], project(b[1:])))
            edges[b[0]].append((name, a[0], project(a[1:])))
    junctions = []
    for key, *ll in raw[:-1]:
        s = track.project(Point(project(ll)))
        origin = track.interpolate(s)
        front = track.interpolate(s + 1)
        for name, ref, dest in edges[key]:
            branch, seen = [project(ll), dest], {key, ref}
            while LineString(branch).length < 100:
                options = [
                    (r, pt)
                    for label, r, pt in edges[ref]
                    if r not in seen and label == name
                ]
                if not options:
                    break
                ref, dest = max(
                    options, key=lambda item: math.dist(branch[-2], item[1])
                )
                seen.add(ref)
                branch.append(dest)
            road = LineString(branch)
            if road.length < 30:
                continue
            road = substring(road, 0, 100)
            tip = road.interpolate(40)
            if tip.distance(track) < 14:
                continue
            sign = (front.x - origin.x) * (tip.y - origin.y) - (front.y - origin.y) * (
                tip.x - origin.x
            )
            side = 1 if sign > 0 else -1
            if any(
                abs(old - s) < 28 and other == side and street == name
                for old, street, other, _ in junctions
            ):
                continue
            # Use the projected contact point where a race corner is rounded.
            remaining = list(
                substring(road, min(15, road.length / 3), road.length).coords
            )
            points = [(origin.x, origin.y)] + remaining
            junctions.append(
                [
                    round(s, 2),
                    name,
                    side,
                    encode(LineString(points).simplify(0.4).coords),
                ]
            )
    junctions.sort()

    places = [[name, lon, lat] for name, lon, lat in landmarks.values()]
    for w in SITES:
        pts = [(lon, lat) for _, lon, lat in ways[w][1]]
        center = (
            Polygon(pts).centroid
            if pts[0] == pts[-1]
            else LineString(pts).interpolate(0.5, normalized=True)
        )
        places.append([ways[w][0]["name"], round(center.x, 7), round(center.y, 7)])
    roads = []
    for name, ids in ROUTE.items():
        road_start = track.project(Point(coords(ids[0])[0]))
        roads.append(
            [round(road_start, 2), name, ways[ids[0]][0].get("name:en", "Nanshan Road")]
        )
    roads.sort()
    roads.insert(0, [0, *roads[-1][1:]])

    # Only survey subsets and display-ready coordinates ship to the browser.
    rows = [
        "// Generated by scripts/hangzhou.py. See docs/HANGZHOU-DATA.md.",
        "// © OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright",
        f"export const hangzhouLength = {track.length:.3f}",
        "// biome-ignore format: Projection constants in longitude, latitude order",
        f"export const geoFrame = {emit([*ORIGIN, *SCALE, *HEADING])} as const",
    ]

    def series(name, types, values):
        rows.append("// biome-ignore format: Compact generated geometry")
        rows.append(f"export const {name}: {types}[] = [")
        rows.extend("  " + emit(v) + "," for v in values)
        rows.append("]")

    series("streetControls", "[number, number, number]", controls)
    series("roadMarkers", "[number, string, string]", roads)
    series("bridgeMarkers", "[string, number, number]", bridges)
    series("branches", "[number, string, -1 | 1, string]", junctions)
    series("siteMarkers", "[string, number, number]", places)
    series("waterRings", "string[]", polygons)
    return "\n".join(rows) + "\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--extract",
        type=Path,
        help="Recreate the pinned OSM subset from the original PBF",
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="Compare generated geometry with the committed file",
    )
    args = parser.parse_args()
    if args.extract:
        packed = emit(extract(args.extract)).encode()
        if args.check:
            assert packed == gzip.decompress(SNAPSHOT.read_bytes())
        else:
            SNAPSHOT.write_bytes(gzip.compress(packed, mtime=0))
    generated = convert(json.loads(gzip.decompress(SNAPSHOT.read_bytes())))
    if args.check:
        assert OUTPUT.read_text(encoding="utf8") == generated, (
            "Hangzhou geometry changed"
        )
    else:
        OUTPUT.write_text(generated, encoding="utf8")
