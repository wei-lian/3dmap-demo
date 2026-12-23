"""Image atlases for visible skin, textile dyes and masked hair cards."""
import io
import numpy as np
from PIL import Image, ImageDraw, ImageOps, ImageFilter, ImageEnhance
from profiles import CLOTHING
from textiles import finish

PALETTES = {
    'yan': ('#324868', '#d9d1ba', '#395667'),
    'he': ('#9c5650', '#ebeee8', '#ac754d'),
    'chuan': ('#344753', '#bacfd9', '#496e6f'),
    'qing': ('#427676', '#c25131', '#485173'),
    'chen': ('#35576e', '#e5c595', '#4f654a'),
    'yue': ('#6c5482', '#b4dce5', '#735565')
}


def encode(image, alpha=False, quality=90):
    data = io.BytesIO()
    if alpha:
        # Drop inherited ICC/EXIF chunks. Preserve palette transparency.
        for key in list(image.info):
            if key != 'transparency':
                del image.info[key]
        image.save(data, 'PNG', compress_level=5)
    else:
        image.convert('RGB').save(data, 'JPEG', quality=quality, subsampling=0, optimize=True)
    return data.getvalue()


def exposed_skin(lib, base, faces, person, rig):
    """只保留换装后可见的头颈、手臂与手部 UV 岛。"""
    image = lib.image('young_asian_' + person.gender)
    width = 1536
    image = image.resize((width, width), Image.Resampling.LANCZOS)
    mask = Image.new('L', image.size, 0)
    painter = ImageDraw.Draw(mask)
    for uv in np.rint(base.uv[faces[:, :, 1]] * (width - 1)).astype(int):
        painter.polygon(uv.ravel().tolist(), fill=255)
    mask = mask.filter(ImageFilter.MaxFilter(9))
    fill = Image.new('RGB', image.size, '#c99378')
    tint={'yan':(1.,.98,.96),'he':(1.03,.97,.98),'chuan':(.94,.92,.88),
          'chen':(.98,.95,.93),'qing':(.94,.92,.91),'yue':(1.,.99,1.)}[person.key]
    rgb=np.asarray(image.convert('RGB'),dtype=np.float32)
    rgb=(rgb-128.)*1.055+128.
    rgb*=np.asarray(tint,dtype=np.float32)
    image=Image.fromarray(np.clip(rgb,0,255).astype('uint8'))
    # The scalp lies just behind translucent hair cards. Soften the short hairline over
    # several millimetres so the skin does not flash through during head movements.
    x,y,z=base.xyz.T
    ratio=person.height/1.76
    threshold={'chuan':.064,'chen':.063,'qing':.075,'he':.076,'yue':.074,'yan':.069}[person.key]
    cutoff=rig.eye[1]+ratio*(threshold+.008*np.sin(x*45.)**2+.002*np.cos(x*174.+.26))
    fade=np.clip((y-cutoff+.006)/.014,0.,1.)
    indices=faces[:,:,0]
    cover=fade[indices].mean(1)
    scalp=Image.new('L',image.size,0)
    brush=ImageDraw.Draw(scalp)
    for t,face in zip(cover,faces):
        if t>0:
            verts=np.rint(base.uv[face[:,1]]*(width-1)).astype(int)
            brush.polygon(verts.ravel().tolist(),fill=round(252*t))
    scalp=scalp.filter(ImageFilter.GaussianBlur(3.15))
    image.paste('#342526' if person.key in ('he','chen','qing') else '#232029',(0,0,width,width),scalp)
    fill.paste(image, (0, 0), mask)
    return encode(fill, quality=94)


def clothing(lib, name, person, surface):
    image = lib.image(CLOTHING[name]).convert('RGB').resize((1024, 1024), Image.Resampling.LANCZOS)
    color = PALETTES[person.key][['knit', 'tee', 'coat'].index(name)]
    if name == 'tee':
        # Remove the upstream demo wordmark. Keep the shirt fabric, add a small campus monogram.
        arr = np.array(image)
        for left, top, right, bottom in [(202, 117, 305, 168), (456, 125, 642, 214), (746, 145, 772, 198)]:
            arr[top:bottom, left:right] = np.resize(arr[top - 18:top, left:right], (bottom - top, right - left, 3))
        image = Image.fromarray(arr)
        box = (0, 0, 1024, 435)
        fabric = image.crop(box).convert('L')
        fabric = fabric.point(lambda v: min(255, v * 1.20))
        image.paste(ImageOps.colorize(fabric, '#0c1222', color), box)
        select=np.zeros((1024,1024),bool)
        select[:435]=True
        select[146:169,207:232]=False
        d = ImageDraw.Draw(image)
        ink = '#254b72' if person.key != 'qing' else '#fff1d7'
        for x in (215, 219, 223):
            d.line((x, 156, x, 163), ink, width=2)
        d.line([(211, 154), (219, 150), (227, 154), (211, 154)], ink, width=2)
        d.line((212, 165, 226, 165), ink, width=2)
    else:
        rgb = np.asarray(image)
        gray = image.convert('L')
        if name == 'coat':
            y, x = np.indices(gray.size)
            select = ((y < 563) | (x > 611)) & (rgb[:, :, 1] >= rgb[:, :, 0] * .89)
            level = 2.67
        else:
            x = np.indices(gray.size)[1]
            select = (x < 359) | (x > 733)
            level = 2.20
        gray = gray.point(lambda v: min(255, v * level))
        fabric = ImageOps.colorize(gray, '#090d1c', color, whitepoint=167)
        image.paste(fabric, (0, 0), Image.fromarray(select.astype('uint8') * 255))
    return encode(finish(image,name,person,surface,select),quality=95)


def hair(lib, person):
    image = lib.image(person.hair).resize((768, 768), Image.Resampling.LANCZOS)
    alpha = image.getchannel('A')
    values = image.convert('L')
    exposure = {'short01': 2.0, 'short04': 1.19, 'short02': .73, 'bob01': .94, 'long01': .75, 'ponytail01': .63}
    values = values.point(lambda v: min(255, v * exposure[person.hair]))
    tint = '#806457' if person.key in ('chen', 'he', 'qing') else '#6f6464'
    result = ImageOps.colorize(values, '#090811', tint, whitepoint=113)
    result.putalpha(alpha.point(lambda v: min(255, int(v * 1.18))))
    # Reduce the file and transfer budget while retaining the alpha gradient on the edges.
    return encode(result.quantize(colors=128, method=Image.Quantize.FASTOCTREE), True)


def detail(lib, name, size):
    im = lib.image(name).resize((size, size), Image.Resampling.LANCZOS)
    if name == 'brown':
        alpha = im.getchannel('A')
        eye = ImageEnhance.Color(im.convert('RGB')).enhance(.3)
        iris = ImageDraw.Draw(eye)
        for cx, cy, side in [(149, 363, 1), (362, 152, -1)]:
            # Matched key and fill catchlights, mirrored on the eye UV islands.
            for dx, dy, radius, shade in [(-16,-20,6,'#fff9f3'), (21,13,3,'#bdcedf')]:
                x, y = cx + side * dx, cy + dy
                iris.ellipse((x-radius, y-radius, x+radius, y+radius), shade)
        eye.putalpha(alpha)
        im = eye
    elif name.startswith('eyebrow'):
        alpha = im.getchannel('A')
        im = ImageOps.colorize(alpha, '#825947', '#392b26', blackpoint=36, whitepoint=247)
        im.putalpha(alpha.filter(ImageFilter.GaussianBlur(1.62)))
    return encode(im.quantize(colors=128, method=Image.Quantize.FASTOCTREE), True)
