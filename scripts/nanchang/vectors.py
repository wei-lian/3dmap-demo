"""Build Nanchang vector map data from public OpenFreeMap tiles.

This generator mirrors the Shaoxing atlas compiler, but keeps the Nanchang
deliverable small enough for the web atlas. Z12 supplies the city-wide roads,
water, landuse and names. Z14 supplies building footprints and fine urban
features around the central city and selected scenic areas. Coordinates are
stored in the local metre frame used by ``src/views/nanchang``.

The output is an illustrative map layer derived from OpenStreetMap data. It is
not cadastral, survey or navigation data.
"""

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import math
import subprocess
import sys

import mapbox_vector_tile as mvt
import shapely as geo


ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / "artifacts" / "nanchang"
OUT = ROOT / "public" / "nanchang"
BOUNDARY = ROOT / "public" / "nanchang-boundary.json"
CACHE.mkdir(parents=True, exist_ok=True)
OUT.mkdir(parents=True, exist_ok=True)

CENTER_LON = 115.892151
CENTER_LAT = 28.676493


def fetch(name: str, url: str) -> Path:
    path = CACHE / name
    if not path.exists():
        command = [
            "curl.exe" if sys.platform == "win32" else "curl",
            "--fail", "-LsS", "--compressed", "--max-time", "30", "--retry", "3", url,
        ]
        path.write_bytes(subprocess.check_output(command))
    return path


def tile(lon: float, lat: float, zoom: int):
    return (
        (lon + 180.0) / 360.0 * 2**zoom,
        (1.0 - math.asinh(math.tan(math.radians(lat))) / math.pi) * 2 ** (zoom - 1),
    )


def lnglat(x: float, y: float, zoom: int):
    return (
        x * 360.0 / 2**zoom - 180.0,
        math.degrees(math.atan(math.sinh(math.pi * (1.0 - 2.0 * y / 2**zoom)))),
    )


def project(lon: float, lat: float):
    """Convert WGS84 coordinates into the Nanchang local metre frame."""
    return ((lon - CENTER_LON) * 96700.0, (CENTER_LAT - lat) * 110850.0)


def gcj02_to_wgs84(points):
    """Approximate inverse GCJ-02 transform used by DataV boundary data."""
    import numpy as np

    values = np.asarray(points, dtype=float)
    lon, lat = values[:, 0], values[:, 1]
    x, y = lon - 105.0, lat - 35.0

    def wave(t, a, b, c, d):
        return (a * np.sin(t * np.pi / b) + c * np.sin(t * np.pi / d)) * 2.0 / 3.0

    base = wave(x, 20, 1 / 6, 20, 1 / 2)
    dy = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * np.sqrt(np.abs(x))
    dy += base + wave(y, 20, 1, 40, 3) + wave(y, 160, 12, 320, 30)
    dx = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * np.sqrt(np.abs(x))
    dx += base + wave(x, 20, 1, 40, 3) + wave(x, 150, 12, 300, 30)
    return np.column_stack((lon - dx / (111320 * np.cos(lat * np.pi / 180)), lat - dy / 110850))


def transform_boundary_geometry(geometry):
    wgs84 = geo.transform(geometry, gcj02_to_wgs84)

    def local_coordinates(points):
        import numpy as np

        values = np.asarray(points, dtype=float)
        return np.column_stack(((values[:, 0] - CENTER_LON) * 96700.0, (CENTER_LAT - values[:, 1]) * 110850.0))

    return geo.transform(wgs84, local_coordinates)


def parts(shape, kind):
    if shape.geom_type == kind:
        if not shape.is_empty:
            yield shape
    elif hasattr(shape, "geoms"):
        for part in shape.geoms:
            yield from parts(part, kind)


def valid_polygons(shape):
    """Yield valid polygon pieces after clipping tile geometry to the city."""
    if shape.is_empty:
        return
    yield from parts(geo.make_valid(shape), "Polygon")


boundary_features = json.loads(BOUNDARY.read_text(encoding="utf-8"))["features"]
districts = {}
for feature in boundary_features:
    raw = geo.geometry.shape(feature["geometry"])
    converted = geo.make_valid(transform_boundary_geometry(raw))
    districts[feature["properties"].get("name", "南昌市域")] = converted
city = geo.make_valid(geo.union_all(list(districts.values())))


def bounds(zoom: int, x: int, y: int):
    a, b = project(*lnglat(x, y, zoom))
    c, d = project(*lnglat(x + 1, y + 1, zoom))
    return geo.box(a, b, c, d)


def cells(zoom: int):
    west = CENTER_LON + city.bounds[0] / 96700.0
    east = CENTER_LON + city.bounds[2] / 96700.0
    north = CENTER_LAT - city.bounds[1] / 110850.0
    south = CENTER_LAT - city.bounds[3] / 110850.0
    left, top = tile(west, north, zoom)
    right, bottom = tile(east, south, zoom)
    for x in range(math.floor(left), math.floor(right) + 1):
        for y in range(math.floor(top), math.floor(bottom) + 1):
            if city.intersects(bounds(zoom, x, y)):
                yield zoom, x, y


# Z14 coverage concentrates on the built-up centre and the main tourist areas.
CORE_POINTS = [
    (115.884, 28.682),  # Tengwang Pavilion
    (115.900, 28.676),  # Bayi Square
    (115.855, 28.690),  # Qiushui Square
    (115.851, 28.704),  # Jiangxi Museum
    (115.845, 28.665),  # Nanchang Star
    (115.882, 28.617),  # Xianghu
    (115.892, 28.624),  # Zoo
    (115.732, 28.720),  # Meiling
    (115.548, 28.846),  # Anyi ancient villages
    (116.242, 28.377),  # Jinxian / Fenghuanggou corridor
]


def detailed_cells():
    result = set()
    for lon, lat in CORE_POINTS:
        x, y = tile(lon, lat, 14)
        # A 3x3 window covers the main landmark and its surrounding blocks.
        for ix in range(math.floor(x) - 1, math.floor(x) + 2):
            for iy in range(math.floor(y) - 1, math.floor(y) + 2):
                candidate = (14, ix, iy)
                if city.intersects(bounds(*candidate)):
                    result.add(candidate)
    return sorted(result)


def download(tile_key):
    zoom, x, y = tile_key
    return fetch(
        f"{zoom}-{x}-{y}.pbf",
        f"https://tiles.openfreemap.org/planet/latest/{zoom}/{x}/{y}.pbf",
    )


def features(tile_key):
    return mvt.decode(download(tile_key).read_bytes(), default_options={"y_coord_down": True})


def metric(tile_key, geometry):
    zoom, tx, ty = tile_key

    def convert(coordinates):
        import numpy as np

        values = np.asarray(coordinates, dtype=float)
        lon = (tx + values[:, 0] / 4096.0) * 360.0 / 2**zoom - 180.0
        lat = np.degrees(np.arctan(np.sinh(np.pi * (1.0 - 2.0 * (ty + values[:, 1] / 4096.0) / 2**zoom))))
        return np.column_stack(project(lon, lat))

    shape = geo.transform(geo.geometry.shape(geometry), convert)
    return geo.make_valid(shape) if not shape.is_valid else shape


ROAD_CLASSES = ["motorway", "trunk", "primary", "secondary", "tertiary", "minor", "path", "service", "rail"]
ROAD_INDEX = {kind: index for index, kind in enumerate(ROAD_CLASSES)}
LANDUSE = {"residential", "commercial", "industrial", "retail"}


def underground(properties):
    """OpenFreeMap marks tunnels with brunnel and/or a negative layer."""
    try:
        below = float(properties.get("layer", 0)) < 0
    except (TypeError, ValueError):
        below = False
    return properties.get("brunnel") == "tunnel" or below


def underground_mask(tile_key, data):
    # transportation_name omits brunnel/layer. Clip its lines against the
    # corresponding underground transportation features before merging labels.
    tunnels = [metric(tile_key, item["geometry"])
               for item in data.get("transportation", {}).get("features", [])
               if item.get("properties", {}).get("class") in ROAD_INDEX
               and underground(item.get("properties", {}))]
    return geo.union_all(tunnels).buffer(2) if tunnels else None


def surface_shape(tile_key, item, layer_name, mask):
    properties = item.get("properties", {})
    if underground(properties):
        return None
    shape = metric(tile_key, item["geometry"])
    if layer_name == "transportation_name" and mask is not None:
        shape = shape.difference(mask)
    return shape


def coords(geometry):
    return geo.get_coordinates(geometry).round().astype(int).flatten().tolist()


def save_json(name, data):
    (OUT / name).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def compile_surface_roads():
    """Refresh roads and labels without regenerating unrelated city layers."""
    z12, z14 = list(cells(12)), detailed_cells()
    fine = geo.union_all([bounds(*key) for key in z14]) if z14 else geo.GeometryCollection()
    roads, ranked = [], {}
    for index, tile_key in enumerate(z12 + z14):
        if index % 50 == 0:
            print(f"surface roads {index}/{len(z12) + len(z14)}", flush=True)
        clip = bounds(*tile_key).intersection(city)
        base = clip.difference(fine) if tile_key[0] == 12 and not fine.is_empty else clip
        if base.is_empty:
            continue
        data = features(tile_key)
        mask = underground_mask(tile_key, data)
        for layer in ("transportation", "transportation_name"):
            for item in data.get(layer, {}).get("features", []):
                properties = item.get("properties", {})
                kind = properties.get("class")
                label = properties.get("name") or properties.get("ref")
                if layer == "transportation" and kind not in ROAD_INDEX or layer == "transportation_name" and not label:
                    continue
                if kind not in ROAD_INDEX:
                    kind = "minor"
                shape = surface_shape(tile_key, item, layer, mask)
                if shape is None or shape.is_empty:
                    continue
                try:
                    for part in parts(shape.intersection(base), "LineString"):
                        if layer == "transportation" and part.length >= 12:
                            roads.append([ROAD_INDEX[kind], coords(part.simplify(5))])
                        elif layer == "transportation_name" and part.length >= 28:
                            ranked.setdefault((label, ROAD_INDEX[kind]), []).append(part.simplify(6))
                except (ValueError, TypeError, geo.GEOSException):
                    continue
    labels = []
    for (label, kind), group in ranked.items():
        merged = geo.line_merge(geo.MultiLineString(group))
        for path in sorted(parts(merged, "LineString"), key=lambda item: -item.length):
            labels.append([label, kind, coords(path)])
    city_file = OUT / "city.json"
    existing = json.loads(city_file.read_text(encoding="utf-8"))
    existing["roads"], existing["names"] = roads, labels
    save_json("city.json", existing)
    print({"surface_roads": len(roads), "surface_names": len(labels)}, flush=True)


def compile_vectors():
    z12 = list(cells(12))
    z14 = detailed_cells()
    fine = geo.union_all([bounds(*key) for key in z14]) if z14 else geo.GeometryCollection()
    print({"z12": len(z12), "z14": len(z14), "city_bounds": city.bounds}, flush=True)

    roads, streams, lakes, plots, buildings, labels = [], [], [], [], [], []
    ranked = {}
    all_tiles = z12 + z14
    for index, tile_key in enumerate(all_tiles):
        if index % 20 == 0:
            print(f"vectors {index}/{len(all_tiles)}", flush=True)
        zoom, _, _ = tile_key
        clip = bounds(*tile_key).intersection(city)
        base = clip.difference(fine) if zoom == 12 and not fine.is_empty else clip
        if base.is_empty and zoom == 12:
            continue
        data = features(tile_key)
        tunnel_mask = underground_mask(tile_key, data)
        for layer_name in ("landuse", "water", "waterway", "building", "transportation", "transportation_name"):
            for item in data.get(layer_name, {}).get("features", []):
                properties = item.get("properties", {})
                kind = properties.get("class")
                if layer_name == "transportation" and kind not in ROAD_INDEX:
                    continue
                if layer_name == "transportation_name":
                    if not (properties.get("name") or properties.get("ref")):
                        continue
                    kind = kind if kind in ROAD_INDEX else "minor"
                shape = (surface_shape(tile_key, item, layer_name, tunnel_mask)
                         if layer_name in {"transportation", "transportation_name"}
                         else metric(tile_key, item["geometry"]))
                if shape is None or shape.is_empty:
                    continue
                try:
                    if layer_name in {"landuse", "water", "building"}:
                        target = clip if layer_name == "landuse" else base
                        for poly in valid_polygons(shape.intersection(target)):
                            if layer_name == "building":
                                try:
                                    height = float(properties.get("render_height") or properties.get("height") or 8)
                                except (TypeError, ValueError):
                                    height = 8
                                if poly.area >= 22 and height >= 0:
                                    buildings.append([round(height, 2), coords(poly.exterior)])
                            elif layer_name == "landuse":
                                if kind in LANDUSE and poly.area >= 500:
                                    plots.append([kind, coords(poly.exterior.simplify(4))])
                            elif poly.area >= 350:
                                lakes.append(poly.simplify(7))
                        continue
                    if layer_name == "waterway":
                        if kind in {"river", "canal", "stream"}:
                            for part in parts(shape.intersection(base), "LineString"):
                                if part.length >= 45:
                                    streams.append([int(kind == "river"), coords(part.simplify(8))])
                        continue
                    if layer_name == "transportation":
                        for part in parts(shape.intersection(base), "LineString"):
                            if part.length >= 12:
                                roads.append([ROAD_INDEX[kind], coords(part.simplify(5))])
                        continue
                    label = properties.get("name") or properties.get("ref")
                    if label:
                        for part in parts(shape.intersection(base), "LineString"):
                            if part.length >= 28:
                                ranked.setdefault((label, ROAD_INDEX[kind]), []).append(part.simplify(6))
                except (ValueError, TypeError, geo.GEOSException):
                    # One malformed vector feature should not discard the tile.
                    continue

    for (label, kind), group in ranked.items():
        merged = geo.line_merge(geo.MultiLineString(group))
        for path in sorted(parts(merged, "LineString"), key=lambda item: -item.length):
            labels.append([label, kind, coords(path)])

    districts_data = {
        name: [coords(poly.exterior) for poly in parts(shape, "Polygon")]
        for name, shape in districts.items()
    }
    lakes_data = []
    for poly in lakes:
        lakes_data.append([coords(poly.exterior), *[coords(hole) for hole in poly.interiors]])

    outline = max(parts(city, "Polygon"), key=lambda item: item.area)
    save_json(
        "city.json",
        {
            "outline": coords(outline.exterior),
            "districts": districts_data,
            "roads": roads,
            "streams": streams,
            "lakes": lakes_data,
            "names": labels,
        },
    )
    save_json("landuse.json", plots)
    save_json("buildings.json", buildings)
    print({"roads": len(roads), "streams": len(streams), "lakes": len(lakes_data), "landuse": len(plots), "buildings": len(buildings), "names": len(labels)}, flush=True)


def main():
    if "surface-roads" in sys.argv:
        compile_surface_roads()
    if "fetch" in sys.argv or "compile" in sys.argv:
        tiles = list(cells(12)) + detailed_cells()
        with ThreadPoolExecutor(max_workers=8) as pool:
            for index, path in enumerate(pool.map(download, tiles), 1):
                if index % 25 == 0:
                    print(f"downloaded {index}/{len(tiles)} {path.name}", flush=True)
    if "compile" in sys.argv:
        compile_vectors()


if __name__ == "__main__":
    main()
