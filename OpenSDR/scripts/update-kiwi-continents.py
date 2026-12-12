"""Kontinentgrenzen aus Natural Earth (Public Domain) fuer KiwiSDR aktualisieren."""
import json
import sys
from urllib.request import urlopen
from pathlib import Path
root = Path(__file__).resolve().parents[1]
source = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_geography_regions_polys.geojson'
with open(sys.argv[1]) if len(sys.argv)>1 else urlopen(source, timeout=30) as response:
    data = json.load(response)
codes={'Europe':'EU','Asia':'AS','Africa':'AF','North America':'NA','South America':'SA','Oceania':'OC','Antarctica':'AN'}
def d2(p,a,b):
    dx,dy=b[0]-a[0],b[1]-a[1]
    t=max(0,min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy))) if dx or dy else 0
    return (p[0]-a[0]-t*dx)**2+(p[1]-a[1]-t*dy)**2
def simplify(points,tol=.15):
    keep={0,len(points)-1}; stack=[(0,len(points)-1)]
    while stack:
        a,b=stack.pop()
        if b-a<2: continue
        distance,i=max((d2(points[j],points[a],points[b]),j) for j in range(a+1,b))
        if distance>tol*tol: keep.add(i);stack.extend([(a,i),(i,b)])
    out=[[round(x,3),round(y,3)] for x,y in (points[i] for i in sorted(keep))]
    return out if len(out)>3 else [[round(x,3),round(y,3)] for x,y in points]
regions=[]
for feature in data['features']:
    p=feature['properties'];g=feature['geometry']
    if p['FEATURECLA'] not in ('Continent','Island group','Island','Isthmus'): continue
    polygons=g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]
    for polygon in polygons:
        ring=simplify(polygon[0])
        bbox=[min(v[0] for v in ring),min(v[1] for v in ring),max(v[0] for v in ring),max(v[1] for v in ring)]
        regions.append([codes[p['REGION']],bbox,ring if bbox[2]-bbox[0]>2 or bbox[3]-bbox[1]>2 else None])
output='// Natural Earth 1:110m geography_regions_polys, Public Domain.\n// Quelle und Verarbeitung: THIRD_PARTY_NOTICES.md. Koordinaten auf 0,001 Grad gerundet.\nexport default '+json.dumps(regions,separators=(',',':'))+';\n'
(root/'src/kiwi-continent-regions.js').write_text(output)
print('Kontinentregionen:',len(regions),'Bytes:',len(output))
