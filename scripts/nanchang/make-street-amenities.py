"""Place illustrative roadside trees and lamps beside mapped urban streets.

Inputs are the checked-in Nanchang vector and infill layers in local metres.
Roads, buildings, water and existing infill are excluded. These are
illustrative placements, not surveyed locations.
"""
from pathlib import Path
import json
import math
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "artifacts/shaoxing/deps"))
import numpy as np
import shapely as geo

DATA = ROOT / "public/nanchang"
WIDTH = [26, 22, 17, 13, 10, 7, 3, 5, 8]


def read(name):
    return json.loads((DATA / name).read_text(encoding="utf8"))


def pairs(flat):
    return list(zip(flat[::2], flat[1::2]))


def polygon(flat):
    return geo.make_valid(geo.Polygon(pairs(flat)))


def blocked_blocks():
    # Same 16-byte little-endian record as blocks.js.
    dtype = np.dtype([("x", "<i4"), ("z", "<i4"), ("w", "u1"), ("d", "u1"),
                      ("h", "u1"), ("style", "u1"), ("yaw", "<i2"), ("seed", "<u2")])
    rows = np.fromfile(DATA / "blocks.bin", dtype=dtype)
    angle = -rows["yaw"].astype(float) / 10000
    c, s = np.cos(angle), np.sin(angle)
    w, d = rows["w"].astype(float) / 2, rows["d"].astype(float) / 2
    x, z = rows["x"].astype(float), rows["z"].astype(float)
    corners = []
    for a, b in [(-w, -d), (w, -d), (w, d), (-w, d)]:
        corners.append(np.stack((x + c*a + s*b, z - s*a + c*b), axis=1))
    return geo.polygons(np.stack(corners, axis=1))


def candidates(roads):
    trees, lamps = [], []
    for rank, flat in roads:
        # Highway and minor paths do not imply a planted sidewalk.
        if rank not in (1, 2, 3, 4):
            continue
        path = pairs(flat)
        travelled = 0.0
        for (ax, az), (bx, bz) in zip(path, path[1:]):
            dx, dz = bx-ax, bz-az
            length = math.hypot(dx, dz)
            if length < 1e-6:
                continue
            ux, uz = dx/length, dz/length
            nx, nz = -uz, ux
            # Continuous distance along a road prevents clusters at vertices.
            step = 22 if rank < 3 else 19
            t = (step * .5 - travelled) % step
            while t < length:
                x, z = ax + ux*t, az + uz*t
                seed = ((round(x)*73856093) ^ (round(z)*19349663)) & 0x7fffffff
                side = 1 if seed % 2 else -1
                offset = WIDTH[rank]/2 + 3.2
                trees.append((x + nx*offset*side, z + nz*offset*side, seed % 256))
                if seed % 3 == 0:
                    # Lamps face the road. Their locations are checked separately.
                    offset = WIDTH[rank]/2 + 1.8
                    lamps.append((x - nx*offset*side, z - nz*offset*side,
                                  math.atan2(nx*side, nz*side)))
                t += step
            travelled += length
    return trees, lamps


def main():
    city = read("city.json")
    roads = city["roads"]
    # Include every mapped road in the exclusion index, including paths.
    road_shapes = []
    for rank, flat in roads:
        if len(flat) >= 4:
            road_shapes.append(geo.LineString(pairs(flat)).buffer(WIDTH[min(rank, 8)]/2 + 1.0, quad_segs=2))
    obstacles = geo.STRtree([
        *road_shapes,
        *(polygon(flat) for _, flat in read("buildings.json") if len(flat) >= 6),
        *(geo.make_valid(geo.Polygon(pairs(rings[0]), [pairs(r) for r in rings[1:]]))
          for rings in city["lakes"] if rings and len(rings[0]) >= 6),
        *blocked_blocks(),
    ])
    urban = geo.STRtree([polygon(flat) for _, flat in read("landuse.json") if len(flat) >= 6])
    trees, lamps = candidates(roads)
    def filter_rows(rows, clearance):
        if not rows:
            return []
        points = geo.points(np.asarray(rows)[:, :2])
        in_urban = np.zeros(len(rows), dtype=bool)
        hits = urban.query(points, predicate="intersects")
        if hits.size:
            in_urban[hits[0]] = True
        blocked = np.zeros(len(rows), dtype=bool)
        hits = obstacles.query(points, predicate="dwithin", distance=clearance)
        if hits.size:
            blocked[hits[0]] = True
        return [row for row, ok in zip(rows, in_urban & ~blocked) if ok]
    trees = [[round(x), round(z), seed] for x, z, seed in filter_rows(trees, 2.1)]
    lamps = [[round(x), round(z), round(angle, 4)] for x, z, angle in filter_rows(lamps, .45)]
    (DATA / "street-amenities.json").write_text(
        json.dumps({"trees": trees, "lamps": lamps}, separators=(",", ":")), encoding="utf8")
    print(f"{len(trees)} roadside trees, {len(lamps)} lamps")


if __name__ == "__main__":
    main()
