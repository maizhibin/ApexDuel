#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy==2.4.6", "scipy==1.17.1", "pyproj==3.7.2", "rasterio==1.4.4"]
# ///
"""Bake the 20.832 km Nordschleife and its surrounding relief. No runtime network dependency."""

import argparse
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen

import numpy as np
import pyproj
import rasterio
from scipy import interpolate, ndimage, spatial

HERE = Path(__file__).resolve().parent
OUTPUT = HERE.parent / "src/game/nordschleife-data.ts"
LAP = 20832
STEP = 6
T13 = 100  # metres along the first way, opposite the middle of the T13 stand
BASE = "https://geobasis-rlp.de/data"
# ETRS89 / UTM zone 32N. Row 0 is at the south edge.
WEST, SOUTH = 351000, 5577000
EAST, NORTH = 359000, 5584000
CELL = 32
BANDS = [12, 23, 40, 64, 101, 141]


def relief(cache, download, product="dgm1"):
    data = np.full((NORTH - SOUTH, EAST - WEST), np.nan, np.float32)
    manifest = (HERE / f"nordschleife-{product}.sha256").read_text()
    for line in manifest.splitlines():
        digest, name = line.split()
        x, y = (int(v) for v in name[3:-4].split("_"))
        target = cache / name
        if download and not target.exists():
            cache.mkdir(parents=True, exist_ok=True)
            url = f"{BASE}/{product}/current/tif/{product}_32_{x}_{y}_1_rp_2025.tif"
            with urlopen(url, timeout=240) as response:
                raw = response.read()
            if hashlib.sha256(raw).hexdigest() != digest:
                raise ValueError(f"Tile has changed: {url}")
            target.write_bytes(raw)
        if hashlib.sha256(target.read_bytes()).hexdigest() != digest:
            raise ValueError(f"Unrecognised tile: {target}")
        with rasterio.open(target) as src:
            i, j = x * 1000 - WEST, y * 1000 - SOUTH
            assert src.bounds.left == 1000 * x and src.bounds.bottom == 1000 * y
            assert src.res == (1, 1) and src.shape == (1000, 1000)
            data[j : j + 1000, i : i + 1000] = src.read(1)[::-1]
    return data


def length(points):
    return np.r_[0, np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))]


def smooth(values, sigma):
    return ndimage.gaussian_filter1d(values, sigma, axis=0, mode="wrap")


def route():
    ways = json.loads((HERE / "nordschleife-osm.json").read_text())["ways"]
    for w, nxt in zip(ways, ways[1:] + ways[:1]):
        assert w["nodes"][-1] == nxt["nodes"][0]
    points = np.array([p for w in ways for p in w["nodes"][:-1]]) * 1e-7
    project = pyproj.Transformer.from_crs(4326, 25832, always_xy=True)
    xy = np.column_stack(project.transform(*points.T))
    xy = np.vstack([xy, xy[0]])
    s = length(xy)
    # Long straight sections have very few nodes. Limit the free span of
    # the cubic, especially where the final turn feeds Döttinger Höhe.
    knots = np.concatenate(
        [
            np.linspace(a, b, int(np.ceil((b - a) / 32)), endpoint=False)
            for a, b in zip(s, s[1:])
        ]
        + [[s[-1]]]
    )
    anchors = np.column_stack([np.interp(knots, s, v) for v in xy.T])
    distances = np.linspace(0, s[-1], round(s[-1]), endpoint=False)
    curve = interpolate.CubicSpline(knots, anchors, bc_type="periodic")(distances)
    # Suppress digitising jitter without shrinking hairpins. The two kernel
    # moments cancel for a constant-curvature arc to second order.
    p = smooth(curve, 8)
    p += 0.5 * (p - smooth(p, 8 * np.sqrt(2)))
    delta = np.roll(p, -1, axis=0) - np.roll(p, 1, axis=0)
    tangent = delta / np.linalg.norm(delta, axis=1, keepdims=True)
    right = np.column_stack([tangent[:, 1], -tangent[:, 0]])
    limits = s[np.cumsum([len(w["nodes"]) - 1 for w in ways])]
    # Keep room for the standing two-abreast start and a player's car
    # overtaking a parked pair. Blend width tags across section boundaries.
    widths = np.array([max(8.5, w["width"]) for w in ways])
    half = smooth(widths[np.searchsorted(limits, distances)] * 0.5, 22)
    return p, right, half, xy, limits, ways


def roadbed(data, p, right):
    # Measure the crown and transverse slope across the *pavement*, not
    # between the grass banks. Raster cells are addressed at their centres.
    across = np.arange(-4.0, 4.1, 0.5)
    pos = p[:, None, :] + right[:, None, :] * across[None, :, None]
    x, y = (pos - [WEST + 0.5, SOUTH + 0.5]).transpose(2, 0, 1)
    surface = ndimage.map_coordinates(data, [y, x], order=1).astype(float)
    assert np.all((surface > 300) & (surface < 660)), "Missing pavement elevations"

    # DGM1 is bare earth. At bridges the underpass is present instead of
    # the deck. Join each pair of clean approaches with their own grades.
    for a, b in BRIDGES:
        idx = np.arange(a, b + 1) % len(p)
        before = (surface[idx[0]] - surface[(a - 13) % len(p)]) / 13
        after = (surface[(b + 13) % len(p)] - surface[idx[-1]]) / 13
        join = interpolate.CubicHermiteSpline(
            [a, b], surface[idx[[0, -1]]], [before, after]
        )
        surface[idx] = join(np.arange(a, b + 1))
    h = smooth(surface[:, 7:10].mean(axis=1), 6)
    bank = smooth(surface[:, 1:-1] @ across[1:-1] / (across[1:-1] @ across[1:-1]), 8)
    # The concrete troughs are much steeper than the outside line. Fit a
    # second plane inside the joint instead of tilting the whole carriageway.
    apron = np.zeros_like(h)
    for start, end in [(12048, 12210), (17010, 17088)]:
        weight = np.zeros_like(h)
        weight[start:end] = 1
        weight = smooth(weight, 7)
        outside = smooth((surface[:, 14] - surface[:, 6]) / 4, 7)
        inside = smooth((surface[:, 5] - surface[:, 0]) / 2.5, 7)
        apron += weight * np.maximum(0, inside - outside)
        bank += weight * (outside - bank)
    return h, bank, apron


def terrain(data):
    # Reduce in unrotated map space. Only the distant backdrop beyond the
    # boundary of the Ahrweiler tiles may use the nearest available cell.
    rows, cols = np.array(data.shape) // CELL
    cells = data[: rows * CELL, : cols * CELL].reshape(rows, CELL, cols, CELL)
    count = np.isfinite(cells).sum(axis=(1, 3))
    z = np.nansum(cells, axis=(1, 3), dtype=float) / np.maximum(1, count)
    idx = ndimage.distance_transform_edt(
        count == 0, return_distances=False, return_indices=True
    )
    z = z[tuple(idx)]
    return np.rint(z * 2).astype(int)


def canopy(ground, surface, route):
    # Height of objects above bare earth in strips parallel to the track.
    # Suppress isolated objects and gaps between crowns. Buildings and
    # bridges also appear here, so their footprints are excluded at render.
    tangent = np.roll(route, -1, axis=0) - np.roll(route, 1, axis=0)
    right = np.column_stack([tangent[:, 1], -tangent[:, 0]])
    right /= np.linalg.norm(right, axis=1, keepdims=True)
    rows = []
    for side in [-1, 1]:
        for near, far in zip(BANDS, BANDS[1:]):
            d = np.arange(near, far, 2) * side
            pos = route[::2, None, :] + right[::2, None, :] * d[None, :, None]
            coords = (pos - [WEST + 0.5, SOUTH + 0.5]).transpose(2, 0, 1)[::-1]
            bare = ndimage.map_coordinates(ground, coords, order=1)
            above = ndimage.map_coordinates(surface, coords, order=1)
            height = (above - bare).reshape(LAP // 12, -1)
            assert np.isfinite(height).all(), "Missing surface tiles"
            heights = np.quantile(height, 0.8, axis=1)
            rows.append(
                "".join(
                    np.base_repr(n, 36)
                    for n in np.clip(np.rint(heights), 0, 35).astype(int)
                )
            )
    return rows


def bake(data, surface, verbose):
    p, right, half, xy, ends, ways = route()
    h, bank, apron = roadbed(data, p, right)
    # Use the *three-dimensional* distance to advance every physics metre.
    # Keep surveyed heights unchanged and fit only a common horizontal scale.
    ds = np.linalg.norm(np.diff(np.vstack([p, p[0]]), axis=0), axis=1)
    dy = np.diff(np.r_[h, h[0]])
    scale = 1.0
    for _ in range(4):
        scale *= LAP / np.hypot(ds * scale, dy).sum()
    meters = np.r_[0, np.cumsum(np.hypot(ds * scale, dy))]
    start = meters[T13]
    raw = np.column_stack([p, h, bank, half, apron])
    spline = interpolate.CubicSpline(
        meters, np.vstack([raw, raw[0]]), bc_type="periodic"
    )
    samples = spline((start + np.arange(LAP)) % LAP)
    woods = canopy(data, surface, samples[:, :2])
    origin, datum = samples[0, :2].copy(), samples[0, 2]
    forward = samples[1, :2] - samples[-1, :2]
    forward /= np.linalg.norm(forward)
    rotation = np.array([[forward[1], -forward[0]], [-forward[0], -forward[1]]])
    samples[:, :2] = (samples[:, :2] - origin) @ rotation * scale
    samples[:, 2] -= datum
    # Periodic cubic B-spline coefficients keep the tangent and its first
    # derivative continuous, including between the last knot and T13.
    controls = ndimage.spline_filter1d(
        samples[::STEP], order=3, axis=0, mode="grid-wrap"
    )
    values = np.rint(controls * [1000, 1000, 1000, 10000, 1000, 10000]).astype(int)
    hills = terrain(data)
    frame = [*origin, datum, *forward, scale, WEST, SOUTH, CELL]
    print(f"3D fit ×{scale:.7f}, T13 {datum:.2f} m, relief {np.ptp(h):.2f} m")
    err = spatial.cKDTree(samples[:, :2]).query((xy - origin) @ rotation * scale)[0]
    assert err.max() < 0.65
    if verbose:
        print("OSM node to nearest game sample (m)", np.percentile(err, [50, 95, 100]))
        # Cross-check the interpolated bridge profiles against the first
        # returns. Median across the road rejects most cars and structures.
        for a, b in BRIDGES:
            idx = np.arange(a, b + 1) % len(p)
            pts = (
                p[idx, None, :]
                + right[idx, None, :] * np.arange(-1.0, 1.1, 0.5)[None, :, None]
            )
            coords = (pts - [WEST + 0.5, SOUTH + 0.5]).transpose(2, 0, 1)[::-1]
            deck = np.median(ndimage.map_coordinates(surface, coords, order=1), axis=1)
            print(
                f"Bridge {a}..{b} | DOM1 median absolute deviation {np.median(abs(deck - h[idx])):.3f} m"
            )
        for w, end in zip(ways, ends):
            print(round(meters[round(end)] - start), w["name"] or w["id"])
    return "\n".join(
        [
            "// Generated by scripts/nordschleife.py. See docs/NORDSCHLEIFE.md.",
            "// © OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/copyright",
            "// © GeoBasis-DE / LVermGeoRP, dl-de/by-2-0, www.lvermgeo.rlp.de [Daten bearbeitet]",
            "// biome-ignore format: UTM easting, northing, datum, forward, scale and terrain frame",
            f"export const ringFrame = {json.dumps([float(v) for v in frame], separators=(',', ':'))} as const",
            "// biome-ignore format: x, z, elevation (mm), crossfall (1e-4), half-width (mm), apron (1e-4), every 6 m",
            "export const ringKnots: number[][] = [",
            *("  [" + ",".join(map(str, row)) + "]," for row in values),
            "]",
            "// biome-ignore format: terrain rows, south to north, half metres above NHN",
            "export const ringRelief: number[][] = [",
            *("  [" + ",".join(map(str, row)) + "]," for row in hills),
            "]",
            f"export const forestBands = {BANDS} as const",
            "// Metres above ground, base 36. Left then right, near to far, every 12 m.",
            "export const ringCanopy = [",
            *(f"  '{row}'," for row in woods),
            "]",
            "",
        ]
    )


# Survey chainage before length correction, wrapping through the final corner.
BRIDGES = [(-33, 10), (196, 241), (1934, 1986), (8037, 8086), (17906, 17953)]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument(
        "--download", action="store_true", help="fetch missing 2025 tiles"
    )
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--verbose", action="store_true")
    args = parser.parse_args()
    output = bake(
        relief(args.cache, args.download),
        relief(args.cache, args.download, "dom1"),
        args.verbose,
    )
    if args.check:
        if output != OUTPUT.read_text():
            raise SystemExit(f"{OUTPUT.name} is stale")
    else:
        OUTPUT.write_text(output)
