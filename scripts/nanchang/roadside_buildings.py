"""Add conservative, illustrative street-front infill to compiled blocks.

The input is the existing blocks.bin produced by blocks.py. All positions are
metres in the atlas frame. Only streets near mapped buildings or urban land use
are considered. Water, green space, roads and occupied plots are excluded.
"""
from pathlib import Path
import math
import random
import struct
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'artifacts/shaoxing/deps'))
from shapely.geometry import LineString
from shapely.strtree import STRtree

from blocks import DATA, ROAD_WIDTH, coordinates, obstacles, polygon, read, rectangle

RECORD = struct.Struct('<iiBBBBhH')
CELL = 64


def cells(shape):
    left, top, right, bottom = shape.bounds
    return ((i, j) for i in range(math.floor(left / CELL), math.floor(right / CELL) + 1)
            for j in range(math.floor(top / CELL), math.floor(bottom / CELL) + 1))


def record_footprint(x, z, width, depth, angle):
    return rectangle(x, z, width, depth, math.cos(angle), math.sin(angle))


def compile_roadside(base):
    city = read('city.json')
    blocked = obstacles(city)
    green = [p for _, rings in read('green-areas.json') for flat in rings
             if (p := polygon(flat)) is not None]
    green_index = STRtree(green)
    support = [p.buffer(55) for _, flat in read('landuse.json') if (p := polygon(flat)) is not None]
    support.extend(p.buffer(135) for _, flat in read('buildings.json') if (p := polygon(flat)) is not None)
    urban_index = STRtree(support)
    occupied = {}

    def mark(shape):
        for key in cells(shape):
            occupied.setdefault(key, []).append(shape)

    def taken(shape):
        return any(shape.intersects(other) for key in cells(shape) for other in occupied.get(key, ()))

    for x, z, w, d, _, _, angle, _ in RECORD.iter_unpack(base):
        mark(record_footprint(x, z, w + 3, d + 3, angle / 10000))

    output = bytearray()
    for rank, flat in city['roads']:
        # Highways, railways and footpaths have no inferred frontage.
        if rank not in (2, 3, 4, 5):
            continue
        points = coordinates(flat)
        if len(points) < 2:
            continue
        line = LineString(points)
        if line.length < 22 or not len(urban_index.query(line, predicate='intersects')):
            continue
        seed = (round(points[0][0]) * 73856093 ^ round(points[0][1]) * 19349663 ^ rank) & 0xffffffff
        rng = random.Random(seed)
        # Sample along the polyline, so curved streets retain aligned facades.
        spacing = 27 if rank < 5 else 22
        distance = rng.uniform(5, spacing)
        while distance < line.length - 4:
            center = line.interpolate(distance)
            before = line.interpolate(max(0, distance - 2))
            after = line.interpolate(min(line.length, distance + 2))
            dx, dz = after.x - before.x, after.y - before.y
            length = math.hypot(dx, dz)
            if length < .01:
                distance += spacing
                continue
            ux, uz = dx / length, dz / length
            for side in (-1, 1):
                if rng.random() < .20:
                    continue
                width, depth = rng.uniform(13, 19), rng.uniform(9, 13)
                offset = ROAD_WIDTH[rank] / 2 + depth / 2 + rng.uniform(3.5, 6)
                x, z = center.x - uz * offset * side, center.y + ux * offset * side
                footprint = rectangle(x, z, width, depth, ux, uz)
                if not len(urban_index.query(footprint, predicate='intersects')):
                    continue
                if len(blocked.query(footprint, predicate='intersects')) or len(green_index.query(footprint, predicate='intersects')):
                    continue
                margin = rectangle(x, z, width + 3, depth + 3, ux, uz)
                if taken(margin):
                    continue
                # Test the rounded, serialized footprint as well as the ideal one.
                angle = round(math.atan2(uz, ux) * 10000)
                w, d = round(width), round(depth)
                px, pz = round(x), round(z)
                actual = record_footprint(px, pz, w, d, angle / 10000)
                if len(blocked.query(actual, predicate='intersects')) or len(green_index.query(actual, predicate='intersects')):
                    continue
                height = rng.choice((8, 10, 12, 14, 17))
                output.extend(RECORD.pack(px, pz, w, d, height, 0, angle, rng.randrange(65536)))
                mark(margin)
            distance += spacing
    return bytes(output)


