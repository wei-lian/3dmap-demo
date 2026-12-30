"""Offline Shaoxing web map. Run with Python, shapely 2.1+, numpy, pillow, mapbox-vector-tile."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json, math, subprocess, sys
import shapely as geo
import numpy as np
import mapbox_vector_tile as mvt
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[3]
CACHE = ROOT/'artifacts/shaoxing'
OUT = ROOT/'public/shaoxing'
CACHE.mkdir(exist_ok=True,parents=True)
OUT.mkdir(exist_ok=True,parents=True)
def fetch(name, url):
    dest = CACHE/name
    if not dest.exists():
        buf = subprocess.check_output(['curl.exe' if sys.platform == 'win32' else 'curl','--fail','-LsS','--compressed','--max-time','30','--retry','3',url])
        dest.write_bytes(buf)
    return dest

def tile(lon, lat, z):
    return (lon+180)/360*2**z, (1-math.asinh(math.tan(math.radians(lat)))/math.pi)*2**(z-1)

def lnglat(x, y, z):
    return x*360/2**z-180,math.degrees(math.atan(math.sinh(math.pi*(1-2*y/2**z))))

def project(lon, lat):
    return (lon-120.6)*96.7, (29.8-lat)*110.85

# Approximate GCJ-02 -> WGS84 for DataV administrative outlines only.
def outline_xy(p):
    lon, lat = p[:,0],p[:,1]
    x,y = lon-105,lat-35
    def wave(t, a, b, c, d):
        return (a*np.sin(t*np.pi/b)+c*np.sin(t*np.pi/d))*2/3
    base = wave(x,20,1/6,20,1/2)
    dy = -100+2*x+3*y+0.2*y*y+0.1*x*y+0.2*np.sqrt(abs(x))+base+wave(y,20,1,40,3)+wave(y,160,12,320,30)
    dx = 300+x+2*y+0.1*x*x+0.1*x*y+0.1*np.sqrt(abs(x))+base+wave(x,20,1,40,3)+wave(x,150,12,300,30)
    return np.column_stack(project(lon-dx/(111320*np.cos(lat*np.pi/180)), lat-dy/110850))

regions = json.loads(fetch('districts.json','https://geo.datav.aliyun.com/areas_v3/bound/330600_full.json').read_text('utf-8'))['features']
districts = {f['properties']['name']:geo.make_valid(geo.transform(geo.geometry.shape(f['geometry']),outline_xy)) for f in regions}
city = geo.union_all(list(districts.values()))
def bounds(z,x,y):
    a,b = project(*lnglat(x,y,z))
    c,d = project(*lnglat(x+1,y+1,z))
    return geo.box(a,b,c,d)

def cells(z):
    for x in range(int(tile(119.7,30.45,z)[0]),int(tile(121.45,29.2,z)[0])+1):
        for y in range(int(tile(119.7,30.45,z)[1]),int(tile(121.45,29.2,z)[1])+1):
            if city.intersects(bounds(z,x,y)):
                yield z,x,y

def download(t):
    z,x,y=t
    if z==10:
        return fetch(f'{z}-{x}-{y}.png',f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png')
    return fetch(f'{z}-{x}-{y}.pbf',f'https://tiles.openfreemap.org/planet/latest/{z}/{x}/{y}.pbf')

# More detail in urban centres. Only data intersecting the city is retained.
centres = [(120.582,29.997),(120.59,30.004),(120.583,29.982),(120.567,29.978),(120.58,30.011),
           (120.476,30.075),(120.464,30.05),(120.455,30.055),(120.483,30.047),(120.488,30.14),(120.498,30.14),
           (120.873,30.025),(120.85,30.0),(120.24,29.705),(120.228,29.694),(120.816,29.59),(120.89,29.503),
           (120.49,29.935),(120.626,30.0),(120.613,29.976),(120.784,29.539),(120.543,30.103),
           (120.47,30.14),(120.608,29.967),(120.63,30.00),(120.779,29.52),(120.54,30.115),
           (120.88,29.49),(120.59,30.026),(120.599,29.99),(120.81,29.58),(120.6,30.00)]
def detailed():
    return sorted({(14,*map(int,tile(*p,14))) for p in centres})
def features(t):
    return mvt.decode(download(t).read_bytes(),default_options={'y_coord_down':True})
def point(t,p):
    z,x,y=t
    return lnglat(x+p[0]/4096,y+p[1]/4096,z)
def inspect():
    import re
    for t in detailed():
        d = features(t)
        print(t,len(d.get('building',{}).get('features',[])))
        for f in d.get('poi',{}).get('features',[]):
            name=f['properties'].get('name','')
            if re.search('故里|古镇|大佛|兰亭|安昌|柯桥|八字|西施|东湖|大禹|仁昌|融光|扇桥|酱园|越剧|曹娥|绍兴大学|绍兴北|鲁迅|陵园|风景|纪念馆|书屋|书圣|禹陵|百草|周家|祖居|沈氏',name) and f['geometry']['type']=='Point':
                print(name,*(round(k,6) for k in point(t,f['geometry']['coordinates'])))

if __name__ == '__main__' and 'fetch' in sys.argv:
    tiles = detailed()+list(cells(10))+list(cells(12))
    print(city.bounds,city.area,len(tiles), flush=True)
    with ThreadPoolExecutor(4) as pool:
        for i,path in enumerate(pool.map(download,tiles)):
            if i%20==0:print(i,path.name,flush=True)
if __name__ == '__main__' and 'inspect' in sys.argv:
    inspect()

# Fixed metric grid for both engines. The 3D mesh follows the administrative polygon.
def surface():
    mosaic = np.zeros((7*256,7*256),dtype=np.float32)
    for z,x,y in cells(10):
        im=np.asarray(Image.open(download((z,x,y))),dtype=np.float32)
        i,j=(x-851)*256,(y-421)*256
        mosaic[j:j+256,i:i+256]=im[:,:,0]*256+im[:,:,1]+im[:,:,2]/256-32768
    def elevation(axis):
        x=(120.6+axis/96.7+180)/360*1024
        y=(1-np.arcsinh(np.tan(np.radians(29.8-axis/110.85)))/np.pi)*512
        ix,iz=(x-851)*256-.5,(y-421)*256-.5
        i,j=ix.astype(int),iz.astype(int)
        fx,fz=ix-i,iz-j
        return np.maximum(0,((1-fz[:,None])*(mosaic[np.ix_(j,i)]*(1-fx)+mosaic[np.ix_(j,i+1)]*fx)
                      +fz[:,None]*(mosaic[np.ix_(j+1,i)]*(1-fx)+mosaic[np.ix_(j+1,i+1)]*fx))).astype('f')
    heights=elevation(np.linspace(-72,72,385))
    heights.astype('<u2').tofile(OUT/'height.bin')
    # Intersect only boundary cells. Interior cells keep a compact regular grid.
    v=np.linspace(-72,72,385)
    x,z=np.meshgrid(v[:-1],v[:-1])
    geo.prepare(city)
    inside=geo.contains_xy(city,x+.1875,z+.1875)
    boundary = city.boundary
    geo.prepare(boundary)
    cut = geo.intersects(boundary,geo.box(x,z,x+.375,z+.375))
    j,i=np.where(cut)
    edges = geo.intersection(geo.box(x[j,i],z[j,i],x[j,i]+.375,z[j,i]+.375),city)
    tris=geo.get_parts(geo.constrained_delaunay_triangles(edges))
    pts=geo.get_coordinates(tris).reshape(-1,4,2)[:,:3]
    j,i=np.where(inside & ~cut)
    v0=np.column_stack([x[j,i],z[j,i]])
    squares=v0[:,None,:]+np.array([[0,0],[0,.375],[.375,0],[.375,0],[0,.375],[.375,.375]])
    points,idx=np.unique(np.vstack((squares.reshape(-1,2),pts.reshape(-1,2))).round(5),axis=0,return_inverse=True)
    faces=idx.reshape(-1,3)
    p=points[faces]
    a,b=p[:,1]-p[:,0],p[:,2]-p[:,0]
    swap=a[:,0]*b[:,1]>a[:,1]*b[:,0]
    faces[swap]=faces[swap,::-1]
    with open(OUT/'surface.bin','wb') as f:
        np.array([len(points),len(faces)],dtype='<u4').tofile(f)
        points.astype('<f4').tofile(f)
        faces.astype('<u4').tofile(f)
    print('terrain',len(points),len(faces),heights.max())
    # Relief shading is sampled at a higher resolution than the navigable mesh.
    elev=elevation(np.linspace(-72,72,1792))
    dz,dx=np.gradient(elev,80)
    shades=np.clip((dx*.9+dz*.56)*.84/np.sqrt(1+dx*dx+dz*dz),-.38,.27)
    stops=[0,22,85,185,360,600,850,1250]
    colors=[[205,222,187],[193,216,170],[154,196,149],[125,177,135],[92,152,126],[71,132,117],[107,152,131],[180,186,143]]
    rgb=np.stack([np.interp(elev,stops,c) for c in zip(*colors)],axis=2)
    rgb+=shades[:,:,None]*152
    return Image.fromarray(np.clip(rgb,0,255).astype('uint8')).resize((4096,4096),Image.Resampling.BICUBIC)

def metric(t, g):
    z,x,y=t
    def convert(p):
        lon=(x+p[:,0]/4096)*360/2**z-180
        lat=np.degrees(np.arctan(np.sinh(math.pi*(1-2*(y+p[:,1]/4096)/2**z))))
        return np.column_stack(project(lon,lat))
    return geo.transform(geo.geometry.shape(g),convert)

def pieces(s,kind):
    if s.geom_type==kind:
        if not s.is_empty: yield s
    elif hasattr(s,'geoms'):
        for part in s.geoms: yield from pieces(part,kind)

def coords(line):
    return (geo.get_coordinates(line)*1000).round().astype(int).flatten().tolist()

def save_json(name,data):
    (OUT/name).write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf8')

def pixel(s):
    return [tuple(p) for p in ((geo.get_coordinates(s)+72)*4096/144).round().astype(int).tolist()]

# Render towns and lakes into the relief and keep separate vectors for closer zoom.
def compile_map():
    relief=surface()
    land=ImageDraw.Draw(relief,'RGBA')
    lakes=[]
    plots=[]
    road_classes=['motorway','trunk','primary','secondary','tertiary','minor','path','service','rail']
    lines,waters,homes=[],[],[]
    ranked={}
    tiles=list(cells(12))+detailed()
    fine=geo.union_all([bounds(*t) for t in detailed()])
    for n,t in enumerate(tiles):
        if n%50==0: print('vectors',n,flush=True)
        z,x,y=t
        clip=bounds(*t).intersection(city)
        base=clip.difference(fine) if z==12 else clip
        if base.is_empty and z==12: continue
        data=features(t)
        for name in ['landuse','water','waterway','building','transportation','transportation_name']:
            if name=='landuse' and z==14:continue
            for f in data.get(name,{}).get('features',[]):
                pr=f['properties']
                kind=pr.get('class')
                if name.startswith('transportation') and kind not in road_classes:continue
                if name=='transportation_name' and not pr.get('name') and not pr.get('ref'):continue
                s=metric(t,f['geometry'])
                if not s.is_valid:s=geo.make_valid(s)
                if name in ['landuse','water','building']:
                    for poly in pieces(s.intersection(clip if name=='landuse' else base),'Polygon'):
                        if name=='building':
                            if poly.area<.000022 or pr.get('render_height',8)<0:continue
                            homes.append([pr.get('render_height',0),coords(poly.exterior.simplify(.001))])
                        elif name=='landuse':
                            col={'residential':(240,233,208,187),'industrial':(204,209,202,215),'commercial':(237,215,181,202),'retail':(242,224,197,215)}.get(kind,(219,227,193,180))
                            land.polygon(pixel(poly.exterior),fill=col)
                            if poly.area>.0005:
                                plots.append([kind,coords(poly.exterior.simplify(.004))])
                        elif poly.area>.00035:
                            lakes.append(poly.simplify(.007))
                    continue
                for part in pieces(s.intersection(base),'LineString'):
                    if name=='waterway':
                        if part.length>.045 and kind in ['river','canal','stream']:
                            waters.append([int(kind=='river'),coords(part.simplify(.008))])
                        continue
                    if name=='transportation':
                        if part.length>.012:
                            lines.append([road_classes.index(kind),coords(part.simplify(.005))])
                    else:
                        label=pr.get('name') or pr.get('ref')
                        if label and part.length>.028:
                            key=(label,kind)
                            ranked.setdefault(key,[]).append(part.simplify(.006))
    relief.save(OUT/'relief.webp',quality=90)
    save_json('landuse.json',plots)
    for poly in lakes:
        land.polygon(pixel(poly.exterior),fill='#65b5be')
        for hole in poly.interiors:land.polygon(pixel(hole),fill='#bfd6a9')
    for c,line in waters:
        if c:land.line([((line[i]/1000+72)*4096/144,(line[i+1]/1000+72)*4096/144) for i in range(0,len(line),2)],fill='#69b3bf',width=2)
    # Join adjacent label geometry, keeping distant homonyms separate.
    labels=[]
    for (name,k),group in ranked.items():
        merged=geo.line_merge(geo.MultiLineString(group))
        paths=sorted(pieces(merged,'LineString'),key=lambda s:-s.length)
        for path in paths:
            labels.append([name,road_classes.index(k),coords(path)])
    districts_data={name:[coords(p.exterior) for p in pieces(g,'Polygon')] for name,g in districts.items()}
    lakes_data=[[coords(p.exterior),*[coords(h) for h in p.interiors]] for p in lakes]
    save_json('city.json',dict(outline=coords(city.exterior),districts=districts_data,roads=lines,streams=waters,lakes=lakes_data,names=labels))
    save_json('buildings.json',homes)
    print('roads',len(lines),'names',len(set(m[0] for m in labels)),'labels',len(labels),'lakes',len(lakes),'streams',len(waters),'buildings',len(homes))
    # Static print texture for the Blender overview; the web draws these at each scale.
    for r,line in sorted(lines,reverse=True):
        if r>3:continue
        pts=[((line[i]/1000+72)*4096/144,(line[i+1]/1000+72)*4096/144) for i in range(0,len(line),2)]
        land.line(pts,fill=['#c88048','#d9a357','#fff4d7','#ffffff'][r],width=[6,4,3,2][r])
    for g in districts.values():
        for p in pieces(g,'Polygon'):land.line(pixel(p.exterior),fill='#335d59',width=3)
    relief.resize((2048,2048),Image.Resampling.LANCZOS).save(CACHE/'print.png')

if __name__=='__main__' and 'compile' in sys.argv:compile_map()


# Additional map locations, distinct from the sites with detailed architecture.
def locations():
    import re
    indexed={}
    categories={'museum':'博物馆','stadium':'体育场','park':'公园','hospital':'医院','college':'高校','attraction':'景点'}
    for t in list(cells(12))+detailed():
        for f in features(t).get('poi',{}).get('features',[]):
            p=f['properties']
            name=p.get('name','')
            if not name or len(name)>18:continue
            if t[0]==12 and p.get('class')=='railway' and p.get('subclass') in ('station','subway'):
                kind='铁路' if p.get('subclass')=='station' else '地铁'
                if kind=='铁路' and not name.endswith('站'):name+='站'
                if kind=='地铁':name+='地铁站'
            elif t[0]==14 and p.get('class') in categories:
                kind=categories[p['class']]
                if kind=='景点' and not re.search('故居|祖居|遗址|书屋|台门|纪念|故里|故园|古街|碑亭|百草园|古桥',name):continue
                if kind=='医院' and not name.endswith('医院'):continue
                if kind=='高校' and '校区' not in name and '大学' not in name:continue
            else: continue
            loc=point(t,geo.geometry.shape(f['geometry']).centroid.coords[0])
            site=geo.Point(*project(*loc))
            area=next((k for k,v in districts.items() if v.contains(site)),None)
            if area:indexed[name]=dict(name=name,kind=kind,area=area,lon=round(loc[0],6),lat=round(loc[1],6))
    save_json('locations.json',list(indexed.values()))
    print('POI',len(indexed))

if __name__=='__main__' and ('locations' in sys.argv or 'compile' in sys.argv):locations()
