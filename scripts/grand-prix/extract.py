#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy==2.4.6", "scipy==1.17.1", "pyproj==3.7.2", "rasterio==1.4.4"]
# ///
"""Optional rebuild of the LiDAR profiles from local GeoTIFFs (docs/GRAND-PRIX.md)."""

import argparse
import gzip
import hashlib
import json
from pathlib import Path

import numpy as np
import pyproj
from pyproj.transformer import TransformerGroup
from rasterio.merge import merge
from scipy import ndimage

from bake import HERE, ROUTES, centre, fingerprint, tangent


def raster(folder, name):
    mask, epsg = {
        "monza": ("lombardia_*_DTM.tiff", 4326),
        "silverstone": ("SP64se_DTM_1m.tif", 27700),
        "redbull": ("bev-DTM.tif", 3035),
    }[name]
    data, transform = merge(sorted(folder.glob(mask)), nodata=np.nan)
    inverse = ~transform
    crs = 32600 + ROUTES[name][0]
    project = pyproj.Transformer.from_crs(crs, epsg, always_xy=True)
    if epsg == 27700:
        pyproj.datadir.append_data_dir(str(folder.resolve()))
        group = TransformerGroup(crs, epsg, always_xy=True)
        project = next(t for t in group.transformers if "uk_os_OSTN15" in t.definition)

    def sample(xy):
        x, y = project.transform(xy[..., 0], xy[..., 1], errcheck=True)
        u, v = inverse * (x, y)
        return ndimage.map_coordinates(
            data[0], [v - 0.5, u - 0.5], order=1, cval=np.nan
        ).astype(float)

    return sample


def backdrop(points, sample):
    # Terrain well outside the kerb only. Average 64 elevations per 32 m
    # square. Extend the nearest cell beyond the acquired image bounds.
    cell = 32
    west, south = np.floor((points.min(axis=0) - 224) / cell).astype(int) * cell
    x, y = np.ceil((points.max(axis=0) + 224) / cell).astype(int) * cell
    e, n = np.meshgrid(np.arange(west + 2, x, 4), np.arange(south + 2, y, 4))
    field = sample(np.stack([e, n], axis=-1))
    blocks = field.reshape(len(field) // 8, 8, field.shape[1] // 8, 8)
    counts = np.isfinite(blocks).sum(axis=(1, 3))
    avg = np.nansum(blocks, axis=(1, 3)) / np.maximum(1, counts)
    nearest = ndimage.distance_transform_edt(
        counts == 0, return_distances=False, return_indices=True
    )
    return [int(west), int(south), cell], np.rint(avg[tuple(nearest)] * 4).astype(
        int
    ).tolist()


def extract(name, sample, width):
    road = centre(name)
    right = tangent(road)[:, ::-1] * [1, -1]
    offsets = np.arange(-width, width + 0.1, 0.5)
    z = sample(road[:, None, :] + right[:, None, :] * offsets[None, :, None])
    assert np.all(np.isfinite(z)), "incomplete coverage under the road"
    # A plane fitted across the central metres rejects painted kerbs and
    # grass. Record fit error too so bridge artefacts can be removed later.
    bank = z @ offsets / (offsets @ offsets)
    h = z.mean(axis=1)
    error = z - (h[:, None] + offsets * bank[:, None])
    rms = np.sqrt(np.mean(error**2, axis=1))
    print(
        name,
        z.shape,
        "rms in mm",
        np.round(np.percentile(rms, [50, 95, 100]) * 1000, 2),
    )
    bounds, terrain = backdrop(road, sample)
    return {
        "path": fingerprint(road),
        "profile": np.rint(np.column_stack([h, bank, rms]) * [1000, 10000, 1000])
        .astype(int)
        .tolist(),
        "bounds": bounds,
        "terrain": terrain,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    for line in (HERE / "dem.sha256").read_text().splitlines():
        digest, file = line.split()
        with (args.folder / file).open("rb") as src:
            if hashlib.file_digest(src, "sha256").hexdigest() != digest:
                raise ValueError(f"Unexpected raster version: {file}")
    data = {
        name: extract(name, raster(args.folder, name), width)
        for name, width in [("monza", 3), ("silverstone", 4), ("redbull", 3.5)]
    }
    src = json.dumps(data, separators=(",", ":")).encode()
    target = HERE / "profiles.json.gz"
    if args.check:
        if gzip.decompress(target.read_bytes()) != src:
            raise SystemExit("Profiles have changed")
    else:
        target.write_bytes(gzip.compress(src, mtime=0))
