#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["osmium==4.4.0", "shapely==2.1.2"]
# ///
"""Street-level West Lake scenery. See docs/HANGZHOU-DATA.md for data rights."""

import argparse
import base64
import gzip
import json
import re
from struct import unpack_from
from hashlib import sha256
from pathlib import Path

import osmium as osm
from shapely import LineString, Point, Polygon, STRtree, get_parts, union_all

from hangzhou import (
    HERE,
    ROUTE,
    ROUTE_WAYS,
    SNAPSHOT,
    PBF_HASH,
    arc_path,
    emit,
    project,
    radius_controls,
)

OUTPUT = HERE.parent / "src/game/city-data.ts"
# These are half-widths for play, not measured widths or traffic regulations.
WIDTH = {
    "primary": 6.6,
    "secondary": 5.6,
    "tertiary": 4.6,
    "unclassified": 3.5,
    "residential": 3.3,
    "living_street": 2.8,
    "primary_link": 3.6,
    "secondary_link": 3.5,
    "tertiary_link": 3.4,
}
LATIN = {
    "环城西路": "Huancheng West Rd",
    "龙井支路": "Longjing Branch Rd",
    "竹竿巷": "Zhugan Ln",
    "建德路": "Jiande Rd",
    "孝女路": "Xiaonü Rd",
    "仁谐路": "Renxie Rd",
    "保俶塔前山路": "Baochuta Qianshan Rd",
    "南山路": "Nanshan Rd",
    "法相巷": "Faxiang Ln",
    "嘉禾里": "Jiaheli",
    "都锦生路": "Dujinsheng Rd",
    "清波桥河下": "Qingboqiao Hexia",
    "蔡官巷": "Caiguan Ln",
    "葛岭路": "Geling Rd",
    "绿杨路": "Lüyang Rd",
    "汪庄幼儿园路": "Wangzhuang Youeryuan Rd",
    "宝石山下一弄": "Baoshishanxia Ln 1",
    "府学巷": "Fuxue Ln",
    "赵公堤路": "Zhaogongdi Rd",
    "宝石一路": "Baoshi 1st Rd",
    "遂安路": "Sui'an Rd",
    "青年路": "Qingnian Rd",
    "阔石板路": "Kuoshiban Rd",
    "石函路": "Shihan Rd",
    "太平里": "Taipingli",
    "昭庆寺里街": "Zhaoqingsili St",
    "横长寿路": "Hengchangshou Rd",
    "紫薇街": "Ziwei St",
    "国货路": "Guohuo Rd",
    "玉皇山路": "Yuhuangshan Rd",
    "红门局": "Hongmenju",
    "浣沙路": "Huansha Rd",
    "栖霞岭路": "Qixialing Rd",
}


def load(pbf):
    if sha256(pbf.read_bytes()).hexdigest() != PBF_HASH:
        raise ValueError("Use the Zhejiang snapshot listed in HANGZHOU-DATA.md")
    roads, buildings, stops = [], [], []

    def inside(p):
        return p.valid() and 120.095 <= p.lon <= 120.19 and 30.205 <= p.lat <= 30.295

    for obj in (
        osm.FileProcessor(str(pbf))
        .with_locations()
        .with_filter(osm.filter.EmptyTagFilter())
    ):
        if (
            obj.is_node()
            and inside(obj.location)
            and obj.tags.get("highway") == "bus_stop"
            and obj.tags.get("name")
        ):
            stops.append([obj.tags["name"], project([obj.lon, obj.lat])])
        if not obj.is_way() or not len(obj.nodes) or not inside(obj.nodes[0].location):
            continue
        if obj.tags.get("highway") in WIDTH and obj.id not in ROUTE_WAYS:
            entries = roads
        elif "building" in obj.tags and len(obj.nodes) >= 4 and obj.is_closed():
            entries = buildings
        else:
            continue
        coords = [project([n.lon, n.lat]) for n in obj.nodes if n.location.valid()]
        if len(coords) >= 2:
            entries.append((obj.id, dict(obj.tags), coords))
    return roads, buildings, stops


def streets_in_belt(roads, ring, junctions):
    linked = set()
    belt = ring.buffer(525)
    main = ring.buffer(5.6)
    central = ring.buffer(10.7)
    candidates = []
    for _, t, points in roads:
        if t.get("tunnel") in ("yes", "building_passage") or "隧道" in t.get(
            "name", ""
        ):
            continue
        if any(
            t.get(k) in ("no", "private", "restricted")
            for k in ("access", "motor_vehicle", "motorcar")
        ):
            continue
        width = WIDTH[t["highway"]]
        if t.get("oneway") in ("yes", "1", "-1"):
            width = min(width, 3.5)
        name = (t.get("name:zh") or t.get("name") or "支路").split()[0]
        en = LATIN.get(name) or t.get("name:en", "Side street")
        en = (
            en.replace(" Road", " Rd")
            .replace(" Street", " St")
            .replace(" Avenue", " Ave")
        )
        # Both halves of a divided boulevard are already represented in the ring.
        line = (
            LineString(points)
            .intersection(belt)
            .difference(central if name in ROUTE else main)
        )
        for part in get_parts(line):
            if not isinstance(part, LineString) or part.length < 0.4:
                continue
            path = list(part.simplify(0.45).coords)
            for end in (0, -1):
                p = Point(path[end])
                if name in ROUTE and p.distance(ring) < 11:
                    path[end] = ring.interpolate(ring.project(p)).coords[0]
                elif (
                    path[end] in junctions
                    and path[end] not in linked
                    and p.distance(ring) >= 11
                ):
                    # Rounding a sharp corner moves the playable centreline
                    # away from a shared OSM node. Preserve the source road
                    # and append one apron from that node to the new arc.
                    linked.add(path[end])
                    path.insert(
                        0 if end == 0 else len(path),
                        ring.interpolate(ring.project(p)).coords[0],
                    )
            candidates.append([name, en, width, LineString(path)])
    # Keep only connected streets. Disconnected roads across the lake and
    # arbitrary footpaths are not driveable shortcuts.
    lines = [row[-1] for row in candidates]
    tree = STRtree(lines)
    pending = list(tree.query(ring, predicate="dwithin", distance=7.0))
    keep = set(pending)
    while pending:
        line = lines[pending.pop()]
        for idx in tree.query(line, predicate="dwithin", distance=1.6):
            if idx not in keep:
                keep.add(idx)
                pending.append(idx)
    return [candidates[i] for i in sorted(keep)]


def buildings_in_belt(buildings, ring, streets):
    # Keep physical room for the sidewalks of the widened, smoothed roads.
    street_area = union_all(
        [ring.buffer(11.5)] + [line.buffer(half + 2.35) for _, _, half, line in streets]
    )
    belt = ring.buffer(630)
    for i, t, points in buildings:
        if len(points) < 4 or t.get("building") in (
            "roof",
            "construction",
            "ruins",
            "bridge",
        ):
            continue
        footprint = Polygon(points)
        if not belt.contains(footprint.centroid):
            continue
        geom = footprint.buffer(0).simplify(0.9).difference(street_area)
        for p in get_parts(geom):
            if not isinstance(p, Polygon) or p.area < 58:
                continue
            cx, cz = p.centroid.coords[0]
            east = cx * 0.7192598 - cz * 0.6947412
            # Few buildings have surveyed heights. Vary the inferred floor
            # count by use, footprint and district. Never use random runtime data.
            seed = (i * 16807) % 65521
            town = east > 1400 and -cz * 0.7192598 - cx * 0.6947412 > -2030
            large = (
                t.get("building") in ("commercial", "hotel", "office", "retail")
                or p.area > 1400
            )
            if t.get("building") in ("temple", "house", "pavilion"):
                floors = 1 + seed % 2
            elif town:
                floors = (6 + seed % 14) if large else (2 + seed % 5)
            else:
                floors = (2 + seed % 4) if large else (1 + seed % 3)
            height = floors * 3.3
            for key, factor in (("building:levels", 3.3), ("height", 1)):
                m = re.fullmatch(r"([0-9.]+)\s*m?", t.get(key, ""))
                if m:
                    height = float(m[1]) * factor
            # A lightweight city block, office or lakeside roof.
            kind = 2 if height >= 22 else (1 if town and p.area > 265 else 0)
            yield [
                round(max(3, min(98, height))),
                kind,
                pack(list(p.simplify(1.35).exterior.coords)[:-1]),
            ]


def pack(points):
    return " ".join(str(round(coord * 10)) for p in points for coord in p)


def hills(path, ring, streets):
    # Mapzen/Terrain Tiles Skadi HGT, one arc-second, north first, big endian.
    # Keep every other sample for the far shore. Strip trees and urban heights
    # below the ridgeline and grade away the ground near drivable pavements.
    raw = path.read_bytes()
    if (
        sha256(raw).hexdigest()
        != "039632d32f2365ca52edae7fac45381e087ce2cd5383a5f4dac8af189aca76d6"
    ):
        raise ValueError("Expected the documented N30E120.hgt.gz snapshot")
    dem = gzip.decompress(raw)
    roads = STRtree([ring.simplify(1)] + [road for *_, road in streets])
    for j in range(1030, 736, -2):
        heights = bytearray()
        for i in range(324, 650, 2):
            h = unpack_from(">h", dem, 2 * ((3600 - j) * 3601 + i))[0]
            if i >= 562 and j >= 862:
                h = 0  # Keep urban rooftops out of the terrain surface.
            y = max(0, h - 26)
            if y:
                p = Point(project([120 + i / 3600, 30 + j / 3600]))
                d = roads.query_nearest(p, return_distance=True)[1].min()
                y *= min(1, max(0, (d - 92) / 116))
            heights.append(min(255, round(y)))
        yield base64.b64encode(heights).decode()


def export(pbf, dem):
    ways = json.loads(gzip.decompress(SNAPSHOT.read_bytes()))["ways"]
    raw = [
        project([lon, lat]) for w in ROUTE_WAYS for _, lon, lat in ways[str(w)][1][:-1]
    ]
    ring = arc_path(radius_controls(raw + [raw[0]]))
    roads, buildings, stops = load(pbf)
    streets = streets_in_belt(roads, ring, set(map(tuple, raw)))
    footprints = list(buildings_in_belt(buildings, ring, streets))
    buses = [
        [name, round(x, 1), round(z, 1)]
        for name, (x, z) in stops
        if Point(x, z).distance(ring) < 24
    ]
    print(
        f"{len(streets)} ways, {sum(road.length for *_, road in streets):.0f}m, "
        f"{len(footprints)} footprints, {len(buses)} bus stops"
    )
    with OUTPUT.open("w") as f:
        print(
            "// Generated by scripts/extract-city.py. See docs/HANGZHOU-DATA.md.",
            file=f,
        )
        print(
            "// © OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright",
            file=f,
        )

        def write(name, fields, values):
            print(
                "// biome-ignore format: Compact generated geography in decimetres",
                file=f,
            )
            print(f"export const {name}: [{fields}][] = [", file=f)
            for row in values:
                print(f"  {emit(row)},", file=f)
            print("]", file=f)

        write(
            "sideStreets",
            "string, string, number, string",
            ([name, en, w, pack(road.coords)] for name, en, w, road in streets),
        )
        write("buildingFootprints", "number, number, string", footprints)
        write("busStops", "string, number, number", buses)
        print("// Terrain Tiles / Mapzen / SRTM, see docs/HANGZHOU-DATA.md.", file=f)
        print("export const hillRows = [", file=f)
        for row in hills(dem, ring, streets):
            print(f"  '{row}',", file=f)
        print("]", file=f)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pbf", type=Path)
    parser.add_argument("dem", type=Path)
    options = parser.parse_args()
    export(options.pbf, options.dem)
