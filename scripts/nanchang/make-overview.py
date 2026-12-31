#!/usr/bin/env python3
"""Paint the city-wide cartographic relief from the local public data files.

The output is a map texture, not a satellite image. Roads and water are
generalized at this scale. Requires numpy and Pillow.
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / 'public' / 'nanchang'
SIZE = 2048
SPAN = 144000.0


def pixels(flat):
    return [((flat[i] / SPAN + .5) * SIZE, (flat[i + 1] / SPAN + .5) * SIZE)
            for i in range(0, len(flat) - 1, 2)]


def hillshade(image):
    meta = json.loads((DATA / 'elevation.json').read_text(encoding='utf-8'))
    raw = np.fromfile(DATA / 'elevation.bin', dtype='<i2').reshape(meta['height'], meta['width']).astype('float32')
    # Suppress isolated DEM spikes before interpolating the coarser overview.
    smooth = np.asarray(Image.fromarray(raw, mode='F').filter(ImageFilter.MedianFilter(3)))
    raw = np.where(np.abs(raw - smooth) > 120, smooth, raw)
    axis = (np.arange(SIZE, dtype='float32') / (SIZE - 1) - .5) * SPAN / 1000
    lon = 115.892151 + axis / 96.7
    lat = 28.676493 - axis / 110.85
    x = np.clip((lon - meta['west']) / (meta['east'] - meta['west']) * (meta['width'] - 1), 0, meta['width'] - 1)
    y = np.clip((meta['north'] - lat) / (meta['north'] - meta['south']) * (meta['height'] - 1), 0, meta['height'] - 1)
    x0, y0 = x.astype('int32'), y.astype('int32')
    x1, y1 = np.minimum(x0 + 1, meta['width'] - 1), np.minimum(y0 + 1, meta['height'] - 1)
    fx, fy = x - x0, (y - y0)[:, None]
    h = ((raw[y0[:, None], x0] * (1 - fx) + raw[y0[:, None], x1] * fx) * (1 - fy)
         + (raw[y1[:, None], x0] * (1 - fx) + raw[y1[:, None], x1] * fx) * fy)
    padded = np.pad(h, 1, mode='edge')
    h = sum(padded[j:j + SIZE, i:i + SIZE] for j in range(3) for i in range(3)) / 9
    dz, dx = np.gradient(h, SPAN / (SIZE - 1))
    shade = np.clip((dx * .8 - dz * .6) * 210, -43, 32)
    rgb = np.asarray(image.convert('RGB')).astype('float32')
    # The source texture uses this neutral color outside the municipal boundary.
    mask = np.max(np.abs(rgb - [238, 244, 239]), axis=2) > 8
    rgb += (shade * mask)[..., None]
    return Image.fromarray(np.clip(rgb, 0, 255).astype('uint8'))


def main():
    with Image.open(DATA / 'relief.webp') as source:
        image = hillshade(source)
    data = json.loads((DATA / 'city.json').read_text(encoding='utf-8'))
    draw = ImageDraw.Draw(image, 'RGB')
    for rings in data['lakes']:
        if len(rings[0]) >= 6:
            draw.polygon(pixels(rings[0]), fill='#65aeb7')
    for rank, line in sorted(data['streams']):
        if rank == 1:
            draw.line(pixels(line), fill='#66aab8', width=2)
    # Paint the broad network last, with a light casing for legibility.
    for rank in (3, 2, 1, 0):
        for kind, line in data['roads']:
            if kind != rank:
                continue
            points = pixels(line)
            if len(points) < 2:
                continue
            color = ('#d98557', '#e49b62', '#e9b27a', '#e9c99a')[rank]
            if rank < 2:
                draw.line(points, fill='#f8dfad', width=3, joint='curve')
            draw.line(points, fill=color, width=2 if rank < 2 else 1, joint='curve')
    image.save(DATA / 'overview.webp', 'WEBP', quality=92, method=6)
    print('Wrote', DATA / 'overview.webp')


if __name__ == '__main__':
    main()
