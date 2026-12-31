"""Compile illustrative urban infill within mapped land use.

These are not surveyed buildings. Each footprint is contained in its land-use
polygon and checked against mapped buildings, roads, streams and water. The
same 16-byte format as the original compiler keeps the browser reader simple.
Requires Shapely 2 in artifacts/shaoxing/deps.
"""
from pathlib import Path
import json
import math
import random
import struct
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'artifacts/shaoxing/deps'))
from shapely.geometry import LineString, Polygon
from shapely.strtree import STRtree
from shapely import make_valid

DATA = ROOT / 'public/nanchang'
ROAD_WIDTH = (26, 22, 17, 13, 10, 7, 3, 8, 12)


def read(name):
    return json.loads((DATA / name).read_text(encoding='utf8'))


def coordinates(flat):
    return list(zip(flat[::2], flat[1::2]))


def polygon(flat):
    points = coordinates(flat)
    if len(points) < 3:
        return None
    p = Polygon(points)
    if not p.is_valid:
        p = make_valid(p)
    return p if not p.is_empty else None


def obstacles(city):
    shapes = []
    for _, flat in read('buildings.json'):
        p = polygon(flat)
        if p is not None:
            shapes.append(p.buffer(2))
    for rank, flat in city['roads']:
        points = coordinates(flat)
        if len(points) >= 2:
            shapes.append(LineString(points).buffer(ROAD_WIDTH[min(8, rank)] / 2 + 2, cap_style=2))
    for _, flat in city['streams']:
        points = coordinates(flat)
        if len(points) >= 2:
            shapes.append(LineString(points).buffer(5, cap_style=2))
    for rings in city['lakes']:
        if not rings or len(rings[0]) < 6:
            continue
        p = Polygon(coordinates(rings[0]), [coordinates(r) for r in rings[1:] if len(r) >= 6])
        shapes.append((p if p.is_valid else make_valid(p)).buffer(2))
    return STRtree(shapes)


def polygons(shape):
    if shape.geom_type == 'Polygon':
        yield shape
    elif hasattr(shape, 'geoms'):
        for part in shape.geoms:
            yield from polygons(part)


def rectangle(x, z, w, d, ux, uz):
    vx, vz = -uz, ux
    return Polygon([(x + a * ux + b * vx, z + a * uz + b * vz)
                    for a, b in [(-w/2, -d/2), (w/2, -d/2), (w/2, d/2), (-w/2, d/2)]])


def main():
    city = read('city.json')
    blocked = obstacles(city)
    records, occupied = [], {}
    # Index previously placed footprints so adjacent land-use polygons cannot
    # produce intersecting buildings. Coordinates here are metres.
    cell_size = 80
    def cells(shape):
        a, b, c, d = shape.bounds
        return ((i, j) for i in range(math.floor(a/cell_size), math.floor(c/cell_size)+1)
                for j in range(math.floor(b/cell_size), math.floor(d/cell_size)+1))

    for kind, flat in read('landuse.json'):
        if kind not in {'residential', 'commercial', 'retail', 'industrial'}:
            continue
        shape = polygon(flat)
        if shape is None:
            continue
        style = 2 if kind == 'industrial' else 1 if kind in {'commercial', 'retail'} else 0
        for plot in polygons(shape):
            if plot.area < 180:
                continue
            bounds = list(plot.minimum_rotated_rectangle.exterior.coords)[:4]
            edges = [(bounds[(i+1)%4][0]-bounds[i][0], bounds[(i+1)%4][1]-bounds[i][1]) for i in range(4)]
            ux, uz = max(edges, key=lambda v: v[0]**2 + v[1]**2)
            length = math.hypot(ux, uz)
            if length < 1:
                continue
            ux, uz = ux/length, uz/length
            # Fix axis sign so the same plot produces the same layout.
            if ux < 0 or (abs(ux) < 1e-8 and uz < 0):
                ux, uz = -ux, -uz
            vx, vz = -uz, ux
            us = [x*ux + z*uz for x, z in bounds]
            vs = [x*vx + z*vz for x, z in bounds]
            u0, u1, v0, v1 = min(us), max(us), min(vs), max(vs)
            # Limit density in very large parcels. These are illustrative
            # buildings rather than an assertion of precise occupancy.
            step_u, step_v = ((27, 21), (36, 28), (55, 36))[style]
            factor = max(1, math.sqrt((u1-u0)*(v1-v0) / (48*step_u*step_v)))
            step_u *= factor
            step_v *= factor
            seed = (round(plot.centroid.x)*73856093 ^ round(plot.centroid.y)*19349663) & 0xffffffff
            rng = random.Random(seed)
            for i in range(math.ceil((u1-u0)/step_u)):
                for j in range(math.ceil((v1-v0)/step_v)):
                    if rng.random() < .19:
                        continue
                    u = u0 + (i + .5 + rng.uniform(-.09, .09))*step_u
                    v = v0 + (j + .5 + rng.uniform(-.09, .09))*step_v
                    x, z = u*ux + v*vx, u*uz + v*vz
                    w, d, h = ((rng.uniform(13, 22), rng.uniform(9, 15), rng.uniform(8, 22)),
                               (rng.uniform(19, 29), rng.uniform(12, 21), rng.uniform(12, 32)),
                               (rng.uniform(29, 47), rng.uniform(17, 28), rng.uniform(7, 16)))[style]
                    footprint = rectangle(x, z, w, d, ux, uz)
                    if not plot.covers(footprint) or len(blocked.query(footprint, predicate='intersects')):
                        continue
                    margin = rectangle(x, z, w+3, d+3, ux, uz)
                    keys = list(cells(margin))
                    if any(margin.intersects(p) for key in keys for p in occupied.get(key, ())):
                        continue
                    for key in keys:
                        occupied.setdefault(key, []).append(margin)
                    # Record x/z and sizes in metres, and yaw in
                    # 1/10000 radians. Three.js rotates X toward negative Z.
                    records.append(struct.pack('<iiBBBBhH', round(x), round(z),
                                               round(w), round(d), round(h), style,
                                               round(math.atan2(uz, ux)*10000), rng.randrange(65536)))
    # 补充已建成街区的沿街建筑，使用同一套道路、水域和绿地约束。
    from roadside_buildings import compile_roadside, RECORD
    base = b''.join(records)
    roadside = compile_roadside(base)
    (DATA / 'blocks.bin').write_bytes(base + roadside)
    print('Illustrative infill records', len(records), 'street-front records', len(roadside) // RECORD.size)


if __name__ == '__main__':
    main()
