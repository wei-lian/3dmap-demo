"""从已缓存的 OpenFreeMap 十二级瓦片提取绍兴植被类型，供网页近景采样。"""

from math import atan, degrees, pi, sinh
from pathlib import Path

import mapbox_vector_tile
import numpy as np
from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parents[1]
TILES = ROOT / "artifacts/shaoxing"
OUTPUT = ROOT / "public/shaoxing/cover.bin"
STEP = 16
WIDTH = 144000 // STEP
TYPES = {"wood": 1, "farmland": 2, "grass": 3, "wetland": 3}


def project(u, v):
    """与市域米制坐标对齐。瓦片内的 y 坐标从南向北递增。"""
    lon = u * 360 / 4096 - 180
    lat = degrees(atan(sinh(pi * (1 - 2 * v / 4096))))
    return (round((lon - 120.6) * 96700 / STEP + WIDTH / 2),
            round((29.8 - lat) * 110850 / STEP + WIDTH / 2))


def draw_tile(image, path):
    """只拼接瓦片本体，保留多边形内环，避免重复绘制缓冲带。"""
    _, x, y = map(int, path.stem.split("-"))
    layer = mapbox_vector_tile.decode(path.read_bytes()).get("landcover")
    if not layer:
        return
    size = layer["extent"]
    left, top = project(x, y)
    right, bottom = project(x + 1, y + 1)
    patch = Image.new("L", (right - left, bottom - top))
    draw = ImageDraw.Draw(patch)
    for item in layer["features"]:
        code = TYPES.get(item["properties"].get("class"))
        g = item["geometry"]
        if not code or g["type"] not in ("Polygon", "MultiPolygon"):
            continue
        parts = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
        for rings in parts:
            for i, ring in enumerate(rings):
                pts = [project(x + a / size, y + 1 - b / size) for a, b in ring]
                draw.polygon([(u - left, v - top) for u, v in pts], fill=0 if i else code)
    image.paste(patch, (left, top))


def compile_cover():
    """按行压缩游程。低两位是地类，高六位存长度，零表示后跟 uint16 长度。"""
    files = sorted(TILES.glob("12-*.pbf"))
    if not files:
        raise FileNotFoundError("请先准备 artifacts/shaoxing 中的十二级矢量瓦片")
    image = Image.new("L", (WIDTH, WIDTH))
    for path in files:
        draw_tile(image, path)
    cells = np.asarray(image).ravel()
    starts = np.r_[0, np.flatnonzero(cells[1:] != cells[:-1]) + 1]
    runs = bytearray()
    for start, end in zip(starts, [*starts[1:], len(cells)]):
        code = int(cells[start])
        length = int(end - start)
        while length > 63:
            n = min(65535, length)
            runs.append(code)
            runs.extend(n.to_bytes(2, "little"))
            length -= n
        if length:
            runs.append(length * 4 + code)
    OUTPUT.write_bytes(runs)
    print(f"{len(files)} tiles, {len(starts)} runs, {len(runs)} bytes")


if __name__ == "__main__":
    compile_cover()
