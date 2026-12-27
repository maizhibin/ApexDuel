#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy==2.4.6", "scipy==1.17.1", "pyproj==3.7.2"]
# ///
"""Rebuild all four Grand Prix roads offline. See docs/GRAND-PRIX.md."""

import argparse
import gzip
import hashlib
import json
from pathlib import Path

import numpy as np
import pyproj
from scipy import interpolate, ndimage, spatial

HERE = Path(__file__).resolve().parent
OUTPUT = HERE.parents[1] / "src/game/grand-prix-data.ts"
# UTM zone, FIA centreline metres, start line after control line in metres.
ROUTES = {
    "monza": (32, 5793, 309),
    "silverstone": (30, 5891, 134.36),
    "shanghai": (51, 5451, 190),
    "redbull": (33, 4326, 119.7),
}


def fingerprint(road):
    return hashlib.sha256(np.rint(road * 1000).astype("<i8").tobytes()).hexdigest()


def smooth(values, sigma):
    return ndimage.gaussian_filter1d(values, sigma, axis=0, mode="wrap")


def lengths(points):
    return np.r_[0, np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))]


def nodes(name):
    coords = json.loads((HERE / "routes.json").read_text())[name]["nodes"]
    projection = pyproj.Transformer.from_crs(
        4326, 32600 + ROUTES[name][0], always_xy=True
    )
    xy = np.column_stack(projection.transform(*(np.array(coords) * 1e-7).T))
    return np.vstack([xy, xy[0]])


def direction(v):
    return v / np.linalg.norm(v, axis=-1, keepdims=True)


def tangent(points):
    return direction(np.roll(points, -1, axis=0) - np.roll(points, 1, axis=0))


def curve(xy, sigma):
    s = lengths(xy)
    # Constrain the cubic on long, sparsely digitised straights so it
    # cannot inherit a sideways swing from the adjacent corner.
    t = np.concatenate(
        [
            np.linspace(a, b, int(np.ceil((b - a) / 22)), endpoint=False)
            for a, b in zip(s, s[1:])
        ]
        + [[s[-1]]]
    )
    p = np.column_stack([np.interp(t, s, v) for v in xy.T])
    d = np.linspace(0, s[-1], round(s[-1]), endpoint=False)
    path = interpolate.CubicSpline(t, p, bc_type="periodic")(d)
    # A difference of Gaussians preserves the radius of smooth arcs.
    filtered = smooth(path, sigma)
    return filtered + 0.5 * (filtered - smooth(filtered, sigma * np.sqrt(2)))


def centre(name):
    xy = nodes(name)
    if name == "shanghai":
        # T14. A free spline through the unevenly spaced nodes pinches to
        # 8 m. The closest circular arc tangent to both straights fits the
        # ten interior nodes with a 0.56 m RMS perpendicular residual.
        start, end = xy[229], xy[240]
        a, b = direction(start - xy[228]), direction(xy[241] - end)
        corner = start + a * np.linalg.solve(np.column_stack([a, -b]), end - start)[0]
        radius = 11.389
        angle = np.arccos(a @ b)
        turn = np.linspace(0, angle, 24)[:, None]
        right = np.array([a[1], -a[0]])
        arc = corner + radius * (
            a * (np.sin(turn) - np.tan(angle / 2)) + right * (1 - np.cos(turn))
        )
        xy = np.vstack([xy[:230], arc, xy[240:]])

    short = curve(xy, 6)
    road = short.copy()
    # Suppress spurious steering impulses on long sweepers. Broaden
    # the filter only where the fit still agrees with the local path.
    for scale in range(8, 23, 2):
        a = smooth(short, scale)
        candidate = a + 0.5 * (a - smooth(a, scale * np.sqrt(2)))
        diff = np.linalg.norm(candidate - short, axis=1)
        error = ndimage.maximum_filter1d(diff, 2 * scale + 1, mode="wrap")
        weight = smooth(np.exp(-((error / 0.45) ** 3)), scale * 0.46)
        road += (candidate - road) * weight[:, None]
    return road


def lidar(name, source, road):
    assert source["path"] == fingerprint(road), (
        "Re-extract profiles after a path change"
    )
    h, slope, rms = (
        np.array(source["profile"]).T / np.array([1000, 10000, 1000])[:, None]
    )
    # The Monza pedestrian underpass and legacy oval bridge corrupt the
    # DTM at road level. Mark neighbouring pixels too, then join the two
    # trustworthy approaches. Do not inherit the old oval's banking.
    filtered = ndimage.median_filter(h, 7, mode="wrap")
    outlier = (rms > 0.055) | (np.abs(h - filtered) > 0.08)
    bad = ndimage.maximum_filter1d(outlier, 9, mode="wrap")
    assert bad.sum() < 0.02 * len(road)
    stations = np.arange(len(road))
    for field in (filtered, slope):
        field[bad] = np.interp(
            stations[bad], stations[~bad], field[~bad], period=len(road)
        )
    h = smooth(filtered, 13 if name == "monza" else 7)
    bank = smooth(ndimage.median_filter(slope, 7, mode="wrap"), 8)
    return h, bank, source["bounds"], source["terrain"]


def profile(s, lap, anchors):
    x, values = np.array(anchors, dtype=float).T
    # Neighbouring anchors across the lap joint give the same bounded
    # slope on both sides of the line. No ringing past an extremum.
    return interpolate.PchipInterpolator(
        np.concatenate([x - lap, x, x + lap]), np.tile(values, 3)
    )(s)


def half_width(name, s, lap):
    # Width is a model, not a resurvey of both white lines. At Spielberg
    # use the white-line separation on the 2022 BEV ortho as a guide.
    if name == "silverstone":
        return np.full_like(s, 7.5)
    widths = {
        "monza": [
            (0, 12),
            (580, 12),
            (810, 11),
            (1900, 11),
            (2150, 10.5),
            (2640, 10.5),
            (3000, 11.5),
            (4450, 11.5),
            (4730, 12),
        ],
        "redbull": [
            (0, 12.4),
            (230, 12.4),
            (335, 12.9),
            (515, 12.7),
            (987, 12.1),
            (1275, 12.3),
            (1510, 11.9),
            (3570, 12),
            (3800, 12.2),
            (3885, 12.7),
            (4160, 12.4),
        ],
        "shanghai": [
            (0, 15),
            (700, 15),
            (1100, 14),
            (2800, 14),
            (3050, 15),
            (3350, 15),
            (3550, 14),
            (4750, 14),
            (5020, 15),
        ],
    }
    return 0.5 * profile(s, lap, widths[name])


def shanghai(s, lap):
    # No continuous elevation survey here. Interpolate the main-road
    # engineering levels and turn sequence, not the surrounding earthworks.
    # Fit +3% / -8% after smoothing and a 7.4 m range. At T5–6 the
    # measured relative drop (ATL03, 2020-02-09) is ~1.48 m in 204 m.
    h = profile(
        s,
        lap,
        [
            (0, 6.08),
            (230, 6.12),
            (320, 7.12),
            (446, 10.33),
            (565, 11.9),
            (603, 11.46),
            (645.5, 8.64),
            (693, 6.16),
            (756, 5.45),
            (875, 5.5),
            (1120, 6.30),
            (1260, 6.08),
            (1468, 4.58),
            (1550, 4.53),
            (1835, 7.50),
            (2130, 5.08),
            (2360, 5.19),
            (2600, 6.00),
            (2980, 4.90),
            (3150, 5.43),
            (3290, 6.02),
            (3730, 4.50),
            (4280, 4.50),
            (4640, 4.85),
            (5020, 6.08),
        ],
    )
    # Signed crossfall estimates. The 2.5% drainage plane transitions to
    # positive superelevation on the opening right onto the back straight.
    # The published maximum is 12%, not 12 degrees. Positioning that
    # maximum in T13 is a modelling choice. See docs/GRAND-PRIX.md.
    bank = profile(
        s,
        lap,
        [
            (0, -2.5),
            (275, -2.5),
            (466, -4.2),
            (595, -5.2),
            (645, -2.7),
            (700, 2.5),
            (845, 3),
            (1000, 2.5),
            (1120, -2.5),
            (1410, -3.8),
            (1510, -2.5),
            (1760, 2.5),
            (1860, 3.5),
            (2030, -2.5),
            (2190, -3.5),
            (2250, -2.5),
            (2360, 3.3),
            (2500, 2.5),
            (2960, 2.5),
            (3040, -3.5),
            (3120, -8),
            (3210, -12),
            (3270, -12),
            (3390, -6),
            (3540, -2.5),
            (4500, -2.5),
            (4620, -4),
            (4720, -2.5),
            (5000, 2.5),
            (5200, -2.5),
        ],
    )
    # Surrounding flat reclaimed site, not a measured terrain raster.
    return smooth(h, 7), smooth(bank * 0.01, 7), [0, 0, 32], [[18, 18], [18, 18]]


def array(values):
    return json.dumps(values, separators=(",", ":"))


def bake(name, sources, verbose):
    zone, lap, offset = ROUTES[name]
    road = centre(name)
    s = np.linspace(0, lap, len(road), endpoint=False)
    if name == "shanghai":
        h, bank, bounds, terrain = shanghai(s, lap)
    else:
        h, bank, bounds, terrain = lidar(name, sources[name], road)
    half = half_width(name, s, lap)

    # Fit the measured heights unscaled. A single horizontal scale factor
    # makes the 3D distance travelled match the full FIA centreline length.
    dx = np.linalg.norm(np.roll(road, -1, axis=0) - road, axis=1)
    dh = np.roll(h, -1) - h
    scale = 1.0
    for _ in range(4):
        scale *= lap / np.hypot(dx * scale, dh).sum()
    metres = np.r_[0, np.cumsum(np.hypot(dx * scale, dh))]
    raw = np.column_stack([road, h, bank, half])
    spline = interpolate.CubicSpline(
        metres, np.vstack([raw, raw[0]]), bc_type="periodic"
    )
    # OSM starts at the front of the grid. Distance zero in the game is
    # the timing loop behind it, so all three sector lengths are exact.
    samples = spline((np.arange(lap) - offset) % lap)
    origin, datum = samples[0, :2].copy(), samples[0, 2]
    tx, ty = direction(samples[1, :2] - samples[-1, :2])
    rotation = np.array([[ty, -tx], [-tx, -ty]])
    samples[:, :2] = (samples[:, :2] - origin) @ rotation * scale
    samples[:, 2] -= datum
    # Equal spacing over a closed lap, including the short final interval.
    count = round(lap / 3.5)
    at = np.linspace(0, lap, count, endpoint=False)
    dense = interpolate.CubicSpline(
        np.arange(lap + 1), np.vstack([samples, samples[0]]), bc_type="periodic"
    )
    knots = ndimage.spline_filter1d(dense(at), order=3, axis=0, mode="grid-wrap")
    controls = np.rint(knots * [1000, 1000, 1000, 10000, 1000]).astype(int)
    frame = [*origin, datum, tx, ty, scale, *bounds]
    measured = (nodes(name) - origin) @ rotation * scale
    error = spatial.cKDTree(samples[:, :2]).query(measured)[0]
    assert error.max() < 1.1 and abs(scale - 1) < 0.005
    print(
        f"{name} {lap} m | relief {np.ptp(h):.2f} m | max node discrepancy {error.max():.2f} m"
    )
    if verbose:
        grade = np.gradient(samples[:, 2])
        print(f"  UTM {zone}N | scale {scale:.7f} | datum {datum:.3f} m")
        print(
            f"  grade {grade.min():+.2%} to {grade.max():+.2%}, bank {bank.min():+.2%} to {bank.max():+.2%}"
        )
    return [
        f"  {name}: {{",
        f"    length: {lap},",
        f"    frame: {array([round(float(v), 10) for v in frame])},",
        "    knots: [",
        *("      " + array(row) + "," for row in controls.tolist()),
        "    ],",
        "    terrain: [",
        *("      " + array(row) + "," for row in terrain),
        "    ],",
        "  },",
    ]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--verbose", action="store_true")
    args = parser.parse_args()
    sources = json.loads(gzip.decompress((HERE / "profiles.json.gz").read_bytes()))
    output = [
        "// Generated by scripts/grand-prix/bake.py. See docs/GRAND-PRIX.md for survey dates and licences.",
        "// Routes © OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/copyright",
        "// Adapted terrain © MASE (PST) and BEV, CC BY 4.0. © Environment Agency copyright",
        "// and/or database right 2022. All rights reserved. OGL v3.0. Shanghai profile estimated.",
        "// Frame: UTM easting, northing, elevation, forward, scale, terrain SW, cell size.",
        "// Knots: X/Z/height (mm), crossfall (1e-4), half-width (mm). Terrain: quarter metres, S to N.",
        "// biome-ignore format: compact periodic cubic B-splines and elevation grids",
        "export const gpData = {",
    ]
    for name in ROUTES:
        output.extend(bake(name, sources, args.verbose))
    content = "\n".join([*output, "}", ""])
    if args.check:
        if OUTPUT.read_text() != content:
            raise SystemExit(f"{OUTPUT.name} is stale")
    else:
        OUTPUT.write_text(content)
