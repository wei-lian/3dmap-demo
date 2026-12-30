"""Build a *schematic* layer only in classified OSM parcels with missing buildings.

Run after atlas_data.py compile. Uses the same projection, clipped source tiles
and final road/water geometry as the map. No cadastral accuracy is implied.
"""
import json
import math
import numpy as np
import shapely as geo

from atlas_data import OUT, bounds, cells, city, features, metric, pieces

KINDS = ('residential', 'commercial', 'industrial', 'retail')
RECORD = np.dtype([('x', '<i4'), ('z', '<i4'), ('w', 'u1'), ('d', 'u1'),
                   ('h', 'u1'), ('kind', 'u1'), ('yaw', '<i2'), ('style', '<u2')])


def xy(vertices):
    return np.asarray(vertices).reshape(-1, 2)


def exclusion_zones():
    data = json.loads((OUT / 'city.json').read_bytes())
    homes = json.loads((OUT / 'buildings.json').read_bytes())
    masks = [geo.Polygon(xy(v[0]), [xy(r) for r in v[1:]]) for v in data['lakes']]
    masks.extend(geo.Polygon(xy(r)) for _, r in homes)
    # Distance from the entire oriented footprint, not just from its centre.
    zones = [(geo.STRtree(masks), 4)]
    for lines, widths in [(data['roads'], [27, 23, 18, 14, 11, 8, 4, 6, 14]),
                          (data['streams'], [10, 28])]:
        for dist in set(widths):
            paths = [geo.LineString(xy(v)) for k, v in lines if widths[k] == dist]
            zones.append((geo.STRtree(paths), dist))
    return zones


def plots():
    for t in cells(12):
        clip = bounds(*t).intersection(city)
        parcels = features(t).get('landuse', {}).get('features', [])
        # Resolve classification overlaps locally, favouring the more
        # specific uses over a broad residential district.
        zones = [[] for _ in KINDS]
        for f in parcels:
            use = f['properties'].get('class')
            if use in KINDS:
                shape = metric(t, f['geometry'])
                if not shape.is_valid:
                    shape = geo.make_valid(shape)
                zones[KINDS.index(use)].extend(pieces(shape, 'Polygon'))
        for k in [3, 1, 2, 0]:
            if not zones[k]:
                continue
            mapped = geo.union_all(zones[k]).intersection(clip)
            for poly in pieces(mapped, 'Polygon'):
                if poly.area > .0007:
                    yield k, geo.transform(poly, lambda a: a * 1000)
            clip = clip.difference(mapped)


def sample(plot, kind, rng):
    # A local frame following the longest boundary segment. Streets share an
    # alignment within a block, but the lot width, gaps and building form vary.
    edge = np.diff(geo.get_coordinates(plot.exterior), axis=0)
    u, v = edge[np.argmax((edge * edge).sum(axis=1))]
    yaw = round(((math.atan2(v, u) + math.pi / 2) % math.pi - math.pi / 2) * 10000)
    cs, sn = math.cos(yaw / 10000), math.sin(yaw / 10000)
    rot = np.array([[cs, sn], [-sn, cs]])
    uv = geo.get_coordinates(plot.exterior) @ rot.T
    low, high = uv.min(axis=0), uv.max(axis=0)
    pitch = np.array([(44, 33), (51, 46), (78, 59), (62, 51)][kind])
    count = np.maximum(1, ((high - low) / pitch + .28).astype(int))
    delta = (high - low) / count
    slots = np.indices(count).reshape(2, -1).T
    n = len(slots)
    wh = np.floor(rng.uniform([.42, .36], [.76, .68], (n, 2)) * delta).astype(int)
    centers = np.rint((low + (slots + rng.uniform(.43, .57, (n, 2))) * delta) @ rot)
    corners = np.array([[-1, -1], [1, -1], [1, 1], [-1, 1]]) * (wh[:, None, :] / 2)
    shapes = geo.polygons((corners @ rot) + centers[:, None, :])
    geo.prepare(plot)
    keep = geo.contains(plot, shapes) & (wh.min(axis=1) >= 8) & (rng.random(n) > .135)
    rows = np.zeros(keep.sum(), dtype=RECORD)
    rows['x'], rows['z'] = centers[keep].T
    rows['w'], rows['d'] = wh[keep].T
    rows['yaw'], rows['kind'] = yaw, kind
    rows['style'] = rng.integers(0, 65536, size=len(rows))
    floors = [rng.choice([3, 5, 6, 8, 11, 16]), 11, 2, 4][kind]
    rows['h'] = np.round(np.clip(rng.normal(floors, max(1, floors * .24), len(rows)), 2, 24)) * [3, 4, 4, 4][kind]
    return rows, shapes[keep]


def build():
    rng = np.random.default_rng(330600)
    batches = [sample(plot, kind, rng) for kind, plot in plots()]
    records, shapes = (np.concatenate(a) for a in zip(*batches))
    valid = np.ones(len(records), dtype=bool)
    for tree, gap in exclusion_zones():
        hit, _ = tree.query(shapes, predicate='dwithin', distance=gap)
        valid[hit] = False
    records = records[valid]
    records.tofile(OUT / 'blocks.bin')
    print(len(records), 'illustrative blocks', records.nbytes, 'bytes')
    print(dict(zip(KINDS, np.bincount(records['kind']).tolist())))


if __name__ == '__main__':
    build()
