"""Render schematic, georeferenced map previews, not photographs.

Inputs are the checked-in Nanchang OSM vectors and AWS Terrarium DEM. The
orthographic view uses the actual local metre coordinates and sampled heights.
Building heights without OSM height tags use the compiler's default. This
script needs numpy, Pillow and shapely 2; the local project dependency directory
is also supported. Run from any directory with Python 3.

Map data © OpenStreetMap contributors, via OpenFreeMap.
https://www.openstreetmap.org/copyright · https://openfreemap.org/
Elevation: AWS Open Data Terrain Tiles (Terrarium).
https://registry.opendata.aws/terrain-tiles/
"""
from __future__ import annotations

import argparse
import json
import math
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LOCAL_DEPS = ROOT / "artifacts/shaoxing/deps"
if LOCAL_DEPS.is_dir():
    sys.path.insert(0, str(LOCAL_DEPS))

import numpy as np
import shapely as geo
from PIL import Image, ImageDraw
from shapely.strtree import STRtree

DATA = ROOT / "public/nanchang"
OUT = DATA / "previews"
CENTER_LON, CENTER_LAT = 115.892151, 28.676493
W, H, SS = 480, 270, 2
ANGLE = math.radians(23)
CA, SA = math.cos(ANGLE), math.sin(ANGLE)
TILT = .53

# The view spans differ by site type. These are map windows centred on the
# place coordinates, not surveyed scenic-area boundaries.
WIDE = {"meiling", "hongya", "yaohu", "aixihu", "xianghu", "zoo", "haihun", "anjian", "jinfeng"}


def read(name):
    return json.loads((DATA / name).read_text(encoding="utf8"))


def ring(flat):
    return list(zip(flat[::2], flat[1::2]))


class Elevation:
    def __init__(self):
        self.meta = read("elevation.json")
        self.grid = np.fromfile(DATA / "elevation.bin", dtype="<i2").reshape(
            self.meta["height"], self.meta["width"]
        ).astype(np.float32)

    def __call__(self, x, z):
        m = self.meta
        lon, lat = CENTER_LON + x / 96700, CENTER_LAT - z / 110850
        u = min(m["width"] - 1, max(0, (lon - m["west"]) / (m["east"] - m["west"]) * (m["width"] - 1)))
        v = min(m["height"] - 1, max(0, (m["north"] - lat) / (m["north"] - m["south"]) * (m["height"] - 1)))
        i, j = int(u), int(v)
        a, b = u - i, v - j
        i1, j1 = min(i + 1, m["width"] - 1), min(j + 1, m["height"] - 1)
        return float((self.grid[j, i] * (1 - a) + self.grid[j, i1] * a) * (1 - b)
                     + (self.grid[j1, i] * (1 - a) + self.grid[j1, i1] * a) * b)


def terrain_height(height):
    # Match atlas.vue cityHeight, expressed in metres rather than scene units.
    height = max(0, height)
    return 4 + height


class Layer:
    def __init__(self, rows, kind):
        self.shapes, self.values = [], []
        for value, flat in rows:
            points = ring(flat)
            if len(points) < (3 if kind == "polygon" else 2):
                continue
            shape = geo.Polygon(points) if kind == "polygon" else geo.LineString(points)
            if shape.is_empty:
                continue
            self.shapes.append(shape)
            self.values.append(value)
        self.tree = STRtree(self.shapes)

    def clip(self, window):
        for index in self.tree.query(window):
            shape = self.shapes[index]
            try:
                if not shape.is_valid:
                    shape = geo.make_valid(shape)
                shape = shape.intersection(window)
                if not shape.is_empty:
                    yield self.values[index], shape
            except geo.GEOSException:
                continue


def parts(shape, kind):
    if shape.geom_type == kind:
        yield shape
    elif hasattr(shape, "geoms"):
        for child in shape.geoms:
            yield from parts(child, kind)


def shade(color, amount):
    return tuple(max(0, min(255, round(c + amount))) for c in color)


def landmark_image(faces, project, x, z, ground):
    # Rasterize the model with a depth buffer. Sorting whole triangles by their
    # centres creates visible wedges on long roof and facade triangles.
    width, height = W * SS, H * SS
    depth = np.full((height, width), -np.inf, dtype=np.float32)
    rgba = np.zeros((height, width, 4), dtype=np.uint8)
    for color, vertices in faces:
        a, b, c = np.array(vertices)
        normal = np.cross(b - a, c - a)
        length = np.linalg.norm(normal)
        if length < 1e-6:
            continue
        normal /= length
        light = max(0, float(normal @ np.array([-.45, .82, .35])))
        rgb = tuple(round(int(color[i:i + 2], 16) * (.70 + .30 * light)) for i in (0, 2, 4))
        screen = [project(x + u, z + v, ground + h) for u, h, v in vertices]
        depths = [SA * u + CA * v + TILT * h for u, h, v in vertices]
        (ax, ay), (bx, by), (cx, cy) = screen
        x0 = max(0, math.floor(min(ax, bx, cx)))
        x1 = min(width, math.ceil(max(ax, bx, cx)))
        y0 = max(0, math.floor(min(ay, by, cy)))
        y1 = min(height, math.ceil(max(ay, by, cy)))
        if x0 >= x1 or y0 >= y1:
            continue
        det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(det) < 1e-9:
            continue
        yy, xx = np.ogrid[y0:y1, x0:x1]
        u = ((by - cy) * (xx + .5 - cx) + (cx - bx) * (yy + .5 - cy)) / det
        v = ((cy - ay) * (xx + .5 - cx) + (ax - cx) * (yy + .5 - cy)) / det
        w = 1 - u - v
        d = u * depths[0] + v * depths[1] + w * depths[2]
        target = depth[y0:y1, x0:x1]
        visible = (u >= -1e-7) & (v >= -1e-7) & (w >= -1e-7) & (d > target)
        target[visible] = d[visible]
        rgba[y0:y1, x0:x1][visible] = (*rgb, 255)
    return Image.fromarray(rgba)


def landmark_triangles():
    # Export the actual local Three.js landmark geometry used by the atlas.
    # Other sites retain their mapped footprints without invented buildings.
    code = r'''
import * as T from 'three';
import { createDetailedLandmark } from './src/views/nanchang/landmarks.js';
import { LANDMARK_BOUNDS } from './src/views/nanchang/buildings.js';
import { TENGWANG_MODEL_SCALE } from './src/views/nanchang/landmark-footprints.js';
const output = {};
for (const id of ['tengwang','shengjin','nanchang-star','bayi-square','bayi-museum','jiangxi-museum','wanshougong']) {
  const root = createDetailedLandmark(id), faces = [];
  // The atlas uses one scene unit per 10 metres. Convert its model scale
  // back to metres for the orthographic renderer, including the smaller tower.
  const sceneScale = ['bayi-museum','jiangxi-museum','wanshougong'].includes(id) ? .1
    : id === 'shengjin' ? .025 : TENGWANG_MODEL_SCALE;
  root.updateMatrixWorld(true);
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    const p=mesh.geometry.getAttribute('position'), ix=mesh.geometry.index;
    const color=mesh.material.color.getHexString();
    for (let i=0; i<(ix ? ix.count : p.count); i+=3) {
      const vertices=[];
      for (let j=0;j<3;j++) {
        const v=new T.Vector3().fromBufferAttribute(p,ix ? ix.getX(i+j) : i+j).applyMatrix4(mesh.matrixWorld);
        vertices.push(v.toArray().map(n=>n*sceneScale*10));
      }
      faces.push([color,vertices]);
    }
  });
  output[id]=faces;
}
console.log(JSON.stringify({ models: output, bounds: LANDMARK_BOUNDS }));
'''
    data = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", code], cwd=ROOT, encoding="utf8"))
    return data["models"], data["bounds"]


def display_buildings():
    # 与三维地图共用高度估算规则，避免缩略图和放大后的街区体量不一致。
    code = r'''
import fs from 'node:fs';
import { centerAndExtent, displayBuildingHeight } from './src/views/nanchang/buildings.js';
const rows = JSON.parse(fs.readFileSync('public/nanchang/buildings.json', 'utf8'));
console.log(JSON.stringify(rows.map(([height, path]) => {
  const footprint = centerAndExtent(path);
  return [footprint ? displayBuildingHeight(height, footprint) : height, path];
})));
'''
    return json.loads(subprocess.check_output(["node", "--input-type=module", "-e", code], cwd=ROOT, encoding="utf8"))


def render(place, layers, elevation, landmarks, landmark_bounds):
    model_id = 'tengwang' if place['id'] == 'wangteng-park' else place['id']
    x, z = (place["lon"] - CENTER_LON) * 96700, (CENTER_LAT - place["lat"]) * 110850
    width, depth = ((1800, 1500) if place["id"] == "nanchang-star" else
                    (1800, 1250) if place["id"] in WIDE else
                    (1000, 850) if model_id in landmarks else (900, 700))
    left, right, top, bottom = x - width / 2, x + width / 2, z - depth / 2, z + depth / 2
    window = geo.box(left, top, right, bottom)
    img = Image.new("RGB", (W * SS, H * SS), (228, 237, 232))
    draw = ImageDraw.Draw(img)
    # Sample a wider area than the visible window. The central crop fills the
    # card with local terrain instead of showing the edges of a map tile.
    n, m = (100, 76) if place["id"] in WIDE else (60, 48)
    samples = np.array([[terrain_height(elevation(left + width * i / n, top + depth * j / m))
                         for i in range(n + 1)] for j in range(m + 1)])
    base = float(samples.min())
    heights_y = [((SA * (left + width * i / n - x) + CA * (top + depth * j / m - z)) * TILT
                  - (samples[j, i] - base) * 1.6)
                 for j in range(m + 1) for i in range(n + 1)]
    ymin, ymax = min(heights_y) - 45, max(heights_y)
    scale = min((W - 36) / (CA * width + SA * depth),
                (H - 50) / (ymax - ymin)) * SS * 2.5
    ycenter = (ymin + ymax) / 2
    origin_x, origin_y = W * SS / 2, H * SS * .48 - ycenter * scale
    if model_id in landmarks:
        # Fit the actual projected model, including the 153 m wheel. A fixed
        # zoom clips tall landmarks when the card has a wide aspect ratio.
        vertices = [v for _, triangle in landmarks[model_id] for v in triangle]
        px = [CA * u - SA * v for u, _, v in vertices]
        ground_offset = terrain_height(elevation(x, z)) - base
        py = [(SA * u + CA * v) * TILT - h - ground_offset for u, h, v in vertices]
        x0, x1, y0, y1 = min(px), max(px), min(py), max(py)
        # The courtyard is small. Leave room for the surrounding street block.
        fit = .40 if model_id == 'wanshougong' else .72
        scale = min(W * SS * fit / (x1 - x0), H * SS * .78 / (y1 - y0))
        origin_x = W * SS / 2 - (x0 + x1) / 2 * scale
        origin_y = H * SS / 2 - (y0 + y1) / 2 * scale
    if place["id"] in WIDE:
        # Extend the terrain behind the visible frame. Mountain slopes can
        # project beyond the original window and expose its straight edge.
        width, depth = width * 1.8, depth * 1.8
        left, right, top, bottom = x - width / 2, x + width / 2, z - depth / 2, z + depth / 2
        window = geo.box(left, top, right, bottom)
        n, m = round(n * 1.8), round(m * 1.8)
        samples = np.array([[terrain_height(elevation(left + width * i / n, top + depth * j / m))
                             for i in range(n + 1)] for j in range(m + 1)])

    def project(u, v, h=None):
        if h is None:
            h = terrain_height(elevation(u, v))
        dx, dz = u - x, v - z
        return (origin_x + (CA * dx - SA * dz) * scale,
                origin_y + ((SA * dx + CA * dz) * TILT - (h - base)) * scale)

    def poly(points, color):
        draw.polygon(points, fill=color)

    def projected(coords, height=None):
        return [project(u, v, height) for u, v in coords]

    # Terrain cells are ordered back to front. A light hillshade provides
    # relief in mountainous areas without inventing photographic detail.
    cells = [(i, j) for j in range(m) for i in range(n)]
    cells.sort(key=lambda ij: SA * width * ij[0] / n + CA * depth * ij[1] / m)
    for i, j in cells:
        uv = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
        heights = [samples[b, a] for a, b in uv]
        slope = ((heights[0] - heights[1]) / (width / n)
                 + (heights[0] - heights[3]) / (depth / m)) * 70
        h = sum(heights) / 4
        color = (205, 222, 191) if h < 55 else (181, 210, 174) if h < 180 else (151, 189, 157)
        corners = [project(left + width * a / n, top + depth * b / m, samples[b, a]) for a, b in uv]
        poly(corners, shade(color, max(-22, min(22, slope))))

    for kind, shape in layers["land"].clip(window):
        color = {"residential": (218, 222, 198), "commercial": (230, 217, 188),
                 "industrial": (204, 212, 198), "retail": (230, 217, 188)}.get(kind)
        if color:
            for p in parts(shape, "Polygon"):
                poly(projected(p.exterior.coords), color)

    for kind, shape in layers["green"].clip(window):
        color = {"wood": (145, 173, 130), "park": (167, 191, 141),
                 "garden": (169, 197, 149), "grass": (177, 200, 154),
                 "flowerbed": (198, 199, 154), "scrub": (161, 181, 138)}.get(kind)
        if color:
            for p in parts(shape, "Polygon"):
                poly(projected(p.exterior.coords), color)

    for _, shape in layers["water"].clip(window):
        for p in parts(shape, "Polygon"):
            poly(projected(p.exterior.coords), (109, 183, 194))
    for kind, shape in layers["streams"].clip(window):
        for p in parts(shape, "LineString"):
            draw.line(projected(p.coords), fill=(101, 173, 189), width=(4 if kind else 2) * SS, joint="curve")
    # Road hierarchy matches the source compiler. Draw casing before centres.
    roads = list(layers["roads"].clip(window))
    roads.sort(key=lambda item: -item[0])
    for rank, shape in roads:
        color = [(224, 152, 87), (234, 175, 103), (245, 204, 139), (248, 228, 184),
                 (249, 242, 216), (249, 245, 228), (237, 231, 207), (246, 239, 217), (143, 151, 146)][min(8, rank)]
        for p in parts(shape, "LineString"):
            points = projected(p.coords)
            thickness = (5 if rank < 2 else 3 if rank < 4 else 2) * SS
            draw.line(points, fill=(173, 175, 153), width=thickness + SS, joint="curve")
            draw.line(points, fill=color, width=thickness, joint="curve")

    buildings = []
    for height, shape in layers["buildings"].clip(window):
        for p in parts(shape, "Polygon"):
            if p.area < 12:
                continue
            centre = p.centroid
            if model_id in landmark_bounds:
                half_x, half_z = (value * 10 for value in landmark_bounds[model_id])
                min_x, min_z, max_x, max_z = p.bounds
                if min_x <= x + half_x and max_x >= x - half_x and min_z <= z + half_z and max_z >= z - half_z:
                    continue
            order = SA * (centre.x - x) + CA * (centre.y - z)
            buildings.append((order, height, p))
    # Draw buildings and landmark faces in the same depth order. Otherwise a
    # landmark incorrectly covers a foreground building in the preview.
    objects = []
    for order, height, p in buildings:
        centre = p.centroid
        h = terrain_height(elevation(centre.x, centre.y))
        objects.append((order + (h + height * .5) * .6, "building", (height, p, h)))

    if model_id in landmarks:
        ground = terrain_height(elevation(x, z))
        model = landmark_image(landmarks[model_id], project, x, z, ground)
        objects.append((ground * .6, "model", model))

    for _, kind, item in sorted(objects, key=lambda obj: obj[0]):
        if kind == "model":
            img.paste(item, (0, 0), item)
            continue
        height, p, h = item
        points = list(p.exterior.coords)
        low, high = projected(points, h), projected(points, h + height)
        for k in range(len(points) - 1):
            poly([low[k], low[k + 1], high[k + 1], high[k]], (134, 153, 144) if k % 2 else (163, 177, 160))
        poly(high, (224, 219, 195) if height < 25 else (177, 198, 193))

    return img.resize((W, H), Image.Resampling.LANCZOS)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--only", nargs="+", help="Render only the specified place IDs")
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    command = ["node", "--input-type=module", "-e",
               "import {places} from './src/views/nanchang/places.js'; console.log(JSON.stringify(places))"]
    places = json.loads(subprocess.check_output(command, cwd=ROOT, encoding="utf8"))
    if args.only:
        unknown = set(args.only) - {place["id"] for place in places}
        if unknown:
            parser.error(f"Unknown place IDs: {', '.join(sorted(unknown))}")
        places = [place for place in places if place["id"] in args.only]
    city = read("city.json")
    layers = {
        "land": Layer(read("landuse.json"), "polygon"),
        "green": Layer([(kind, rings[0]) for kind, rings in read("green-areas.json") if rings], "polygon"),
        "water": Layer([(0, p[0]) for p in city["lakes"]], "polygon"),
        "streams": Layer(city["streams"], "line"),
        "roads": Layer(city["roads"], "line"),
        "buildings": Layer(display_buildings(), "polygon"),
    }
    elevation = Elevation()
    landmarks, landmark_bounds = landmark_triangles()
    for place in places:
        image = render(place, layers, elevation, landmarks, landmark_bounds)
        image.save(OUT / (place["id"] + ".webp"), "WEBP", quality=88, method=6)
        print(place["id"], flush=True)
    print(f"Wrote {len(places)} map previews to {OUT}")


if __name__ == "__main__":
    main()
