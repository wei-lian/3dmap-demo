"""Run from blender-workflow: python scripts/blue_guide/sheets.py
Requires Pillow, NumPy, Node, Three and Playwright with Chromium. No external images.
The output is deliberately staged in caches. Accepted reference sheets are never overwritten.
"""
from pathlib import Path
import subprocess
import sys
from PIL import Image,ImageChops

BASE=Path(__file__).resolve().parent
CACHE=BASE.parents[1]/'caches/blue-guide'
SHEETS=(
    ('one','01-turnaround',["01-front","02-left","03-back","04-right"]),
    ('two','02-character',["05-three-quarter","06-back-angle","07-portrait","08-profile","09-neutral","10-shut","11-happy","12-open"]))


def compose(name,views):
    s=4
    width=396*s
    gap=18*s
    one=len(views)==4
    output=Image.new('RGB',(width*4+gap*5,(540 if one else 540+375+18)*s+2*gap),'white')
    for i,file in enumerate(views):
        with Image.open(CACHE/'views'/(file+'.png')) as src:
            src=src.convert('RGB')
            box=ImageChops.difference(src,Image.new('RGB',src.size,'white')).getbbox()
            if not box or src.width!=width:raise ValueError('Empty or improperly scaled view: '+file)
            if one or i<2:
                if min(*box[:2],src.width-box[2],src.height-box[3])<10:
                    raise ValueError('Clipped full figure: '+file)
            output.paste(src,(gap+i%4*(width+gap),gap+(0 if one or i<2 else 114*s if i<4 else 558*s)))
    output.save(CACHE/(name+'.png'),compress_level=5,dpi=(300,300))
    print(name,output.size)


if __name__=='__main__':
    subprocess.run([sys.executable,'-m','blue_guide.design'],check=True,cwd=BASE.parent)
    for part,name,views in SHEETS:
        subprocess.run(['node',str(BASE/'orthographic.cjs'),part],check=True,cwd=BASE.parent)
        compose(name,views)
