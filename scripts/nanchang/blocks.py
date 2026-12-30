from pathlib import Path
import json, math, struct, collections
ROOT=Path(__file__).resolve().parents[2]
LAND=ROOT/'public/nanchang/landuse.json'
BUILD=ROOT/'public/nanchang/buildings.json'
CITY=ROOT/'public/nanchang/city.json'
OUT=ROOT/'public/nanchang/blocks.bin'
land=json.loads(LAND.read_text(encoding='utf-8'))
buildings=json.loads(BUILD.read_text(encoding='utf-8'))
city=json.loads(CITY.read_text(encoding='utf-8'))
# Spatially index existing measured footprints. A block stands only where the
# public land-use polygon has no nearby mapped building.
CELL=120
existing=collections.defaultdict(list)
for _,flat in buildings:
    xs=flat[::2]; zs=flat[1::2]
    x=sum(xs)/len(xs); z=sum(zs)/len(zs)
    existing[(math.floor(x/CELL),math.floor(z/CELL))].append((x,z))
# Roads are another exclusion mask. Use every third point to keep compiler small.
roads=collections.defaultdict(list)
for row in city.get('roads',[]):
    flat=row[1] if len(row)>1 else []
    for idx in range(0,len(flat),4):
        x,z=flat[idx],flat[idx+1]
        roads[(math.floor(x/CELL),math.floor(z/CELL))].append((x,z))

def near_index(index,x,z,radius):
    lo=math.floor((x-radius)/CELL); hi=math.floor((x+radius)/CELL)
    lz=math.floor((z-radius)/CELL); hz=math.floor((z+radius)/CELL)
    r2=radius*radius
    for ix in range(lo,hi+1):
      for iz in range(lz,hz+1):
        if any((x-a)**2+(z-b)**2<r2 for a,b in index.get((ix,iz),())): return True
    return False

# Records are 16 bytes. X/Z, width/depth and height use scene decimetres.
# Scene coordinates are raw public metre coordinates * .1, so int32 / 10.
records=[]; seen=set(); counts=collections.Counter()
for kind,flat in land:
    if kind not in {'residential','commercial','retail','industrial'}: continue
    xs=flat[::2]; zs=flat[1::2]
    if len(xs)<3: continue
    minx,maxx=min(xs),max(xs); minz,maxz=min(zs),max(zs)
    width=maxx-minx; depth=maxz-minz
    if width*depth<500 or width<18 or depth<18: continue
    x=sum(xs)/len(xs); z=sum(zs)/len(zs)
    if near_index(existing,x,z,58) or near_index(roads,x,z,32): continue
    # Keep overlapping land-use slivers from producing duplicate blocks.
    key=(round(x/48),round(z/48))
    if key in seen: continue
    seen.add(key)
    # Buildings use slightly wider footprints at overview distance, while
    # industrial plots remain broad low sheds and commercial plots are taller.
    max_side=190 if kind in {'industrial','residential'} else 130
    width=min(max_side,max(24,width*.54)); depth=min(max_side,max(24,depth*.54))
    if kind=='industrial': height=24 + ((abs(round(x))+abs(round(z)))%12)
    elif kind in {'commercial','retail'}: height=46 + ((abs(round(x))*3+abs(round(z)))%26)
    else: height=28 + ((abs(round(x))*5+abs(round(z))*3)%18)
    style={'industrial':2,'commercial':1,'retail':1,'residential':0}[kind]
    # deterministic orientation follows the dominant plot axis.
    yaw=0 if width>=depth else math.pi/2
    x10=int(round(x/10)); z10=int(round(z/10))
    w10=max(5,min(255,int(round(width))))
    d10=max(5,min(255,int(round(depth))))
    h10=max(5,min(255,int(round(height))))
    yaw10=int(round(-yaw*10000))
    seed=(abs(round(x)) * 31 + abs(round(z)) * 17 + style*7) & 0xffff
    records.append(struct.pack('<iiBBBBhH',x10,z10,w10,d10,h10,style,yaw10,seed))
    counts[kind]+=1
OUT.write_bytes(b''.join(records))
print('wrote',OUT,'records',len(records),'counts',dict(counts),'bytes',OUT.stat().st_size)
