"""Extract mapped green areas and illustrative tree placements from cached tiles.

Landcover polygons come from the same OpenFreeMap tiles as vectors.py. Tree
positions are deterministic illustrations within mapped park, garden and wood
areas, not surveyed individual trees. Buildings, roads and water are excluded.
Requires the dependencies used by vectors.py in artifacts/shaoxing/deps.
"""
from pathlib import Path
import json
import math
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "artifacts/shaoxing/deps"))
import numpy as np
import shapely as geo
import mapbox_vector_tile as mvt
import vectors as v

DATA = ROOT / "public/nanchang"
KINDS = {
    "forest": "wood", "wood": "wood", "park": "park", "garden": "garden",
    "grass": "grass", "grassland": "grass", "meadow": "grass",
    "recreation_ground": "grass", "golf_course": "grass",
    "flowerbed": "flowerbed", "scrub": "scrub",
}
TREE_SPACING = {"wood": 18, "park": 14, "garden": 11}


def read(name):
    return json.loads((DATA / name).read_text(encoding="utf8"))


def save(name, value):
    (DATA / name).write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")), encoding="utf8")


def polygon(flat):
    return geo.Polygon(list(zip(flat[::2], flat[1::2])))


def extract():
    fine_tiles = v.detailed_cells()
    fine = geo.union_all([v.bounds(*tile) for tile in fine_tiles])
    plots, fine_plots = [], []
    for tile in list(v.cells(12)) + fine_tiles:
        zoom, x, y = tile
        target = v.bounds(*tile).intersection(v.city)
        if zoom == 12:
            target = target.difference(fine)
        if target.is_empty:
            continue
        file = v.CACHE / f"{zoom}-{x}-{y}.pbf"
        if not file.exists():
            raise FileNotFoundError(f"Missing cached tile: {file}")
        layers = mvt.decode(file.read_bytes(), default_options={"y_coord_down": True})
        for item in layers.get("landcover", {}).get("features", []):
            props = item.get("properties", {})
            kind = KINDS.get(props.get("subclass"))
            if not kind or props.get("class") not in {"grass", "wood"}:
                continue
            try:
                shape = v.metric(tile, item["geometry"]).intersection(target)
                for poly in v.valid_polygons(shape):
                    if poly.area < (50 if zoom == 14 else 800):
                        continue
                    poly = poly.simplify(1 if zoom == 14 else 12, preserve_topology=True)
                    rings = [v.coords(poly.exterior), *[v.coords(hole) for hole in poly.interiors]]
                    plots.append([kind, rings])
                    if zoom == 14 and kind in TREE_SPACING:
                        fine_plots.append((kind, poly))
            except (ValueError, TypeError, geo.GEOSException):
                continue
    return plots, fine_plots


def obstacles():
    city = read("city.json")
    shapes = []
    widths = [26, 22, 17, 13, 10, 7, 3, 5, 8]
    for kind, flat in city["roads"]:
        points = list(zip(flat[::2], flat[1::2]))
        if len(points) >= 2:
            shapes.append(geo.LineString(points).buffer(widths[kind] / 2 + 2.5))
    for _, flat in read("buildings.json"):
        if len(flat) >= 6:
            shape = polygon(flat)
            shapes.append(geo.make_valid(shape).buffer(3))
    for rings in city["lakes"]:
        if len(rings[0]) >= 6:
            shapes.append(geo.make_valid(polygon(rings[0])).buffer(2))
    return geo.STRtree(shapes)


def tree_points(plots):
    blocked = obstacles()
    result = set()
    for kind, shape in plots:
        spacing = TREE_SPACING[kind]
        minx, minz, maxx, maxz = shape.bounds
        # Global grid and hash keep positions fixed across tile boundaries.
        gx, gz = np.meshgrid(
            np.arange(math.floor(minx / spacing), math.ceil(maxx / spacing) + 1),
            np.arange(math.floor(minz / spacing), math.ceil(maxz / spacing) + 1),
        )
        gx, gz = gx.ravel(), gz.ravel()
        h = ((gx * 73856093) ^ (gz * 19349663)) & 0x7fffffff
        jx = ((h % 1021) / 1021 - .5) * .7
        jz = (((h // 1021) % 1019) / 1019 - .5) * .7
        xs, zs = (gx + .5 + jx) * spacing, (gz + .5 + jz) * spacing
        keep = geo.contains_xy(shape, xs, zs) & ((h % 100) < (65 if kind == "wood" else 55))
        xs, zs, h = xs[keep], zs[keep], h[keep]
        if not len(xs):
            continue
        points = geo.points(xs, zs)
        excluded = blocked.query(points, predicate="intersects")
        allowed = np.ones(len(xs), dtype=bool)
        if excluded.size:
            allowed[excluded[0]] = False
        for x, z, seed in zip(xs[allowed], zs[allowed], h[allowed]):
            result.add((round(float(x)), round(float(z)), int(seed % 256)))
    return sorted(result)


if __name__ == "__main__":
    plots, fine_plots = extract()
    trees = tree_points(fine_plots)
    save("green-areas.json", plots)
    save("illustrative-trees.json", trees)
    print(f"{len(plots)} mapped green polygons, {len(trees)} illustrative trees")
