import json,re
s=open('src/views/nanchang/osm-roads.js',encoding='utf8').read().split('=',1)[1]
roads=json.loads(s)
out=[[-3750,-2120],[-2850,-2570],[-1450,-2460],[-350,-2640],[980,-2350],[2650,-1760],[3570,-760],[3450,650],[3580,1880],[2400,2980],[950,3260],[-800,3050],[-2220,2390],[-3370,1120],[-3760,-240]]
def inside(x,z):
 a=False
 for i in range(len(out)):
  j=i-1; xi,zi=out[i]; xj,zj=out[j]
  if (zi>z)!=(zj>z) and x<((xj-xi)*(z-zi))/(zj-zi)+xi: a=not a
 return a
ways=seg=0;minx=10**9;maxx=-10**9;minz=10**9;maxz=-10**9
for w in roads:
 pts=[((lon-115.892151)*96.7*100,(28.676493-lat)*110.85*100) for lon,lat in w['points']]
 hit=False
 for (ax,az),(bx,bz) in zip(pts,pts[1:]):
  minx=min(minx,ax,bx);maxx=max(maxx,ax,bx);minz=min(minz,az,bz);maxz=max(maxz,az,bz)
  if inside((ax+bx)/2,(az+bz)/2): seg+=1;hit=True
 if hit: ways+=1
print({'roads':len(roads),'ways':ways,'seg':seg,'minx':minx,'maxx':maxx,'minz':minz,'maxz':maxz})
