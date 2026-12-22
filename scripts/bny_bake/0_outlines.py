import json, sys
from shapely.geometry import shape, box, mapping
from shapely.ops import unary_union
W,E,S,N=-80.9,-70.1,39.5,45.8
bb=box(W,S,E,N)
def load(n): return json.load(open('ne/%s.geojson'%n))['features']
out={}
# land (coast) polygons
land=unary_union([shape(f['geometry']).buffer(0) for f in load('ne_10m_land')]).intersection(bb)
lakes=[]
for f in load('ne_10m_lakes')+load('ne_10m_lakes_north_america'):
    g=shape(f['geometry']).buffer(0)
    if g.intersects(bb):
        a=g.area
        if a>0.004: lakes.append((f['properties'].get('name'),g))
print('lakes',[(n,round(g.area,3)) for n,g in lakes])
lk=unary_union([g for n,g in lakes]).intersection(bb)
def rings(g,tol):
    g=g.simplify(tol,preserve_topology=True); res=[]
    gs=[g] if g.geom_type=='Polygon' else list(g.geoms)
    for p in gs:
        if p.geom_type!='Polygon' or p.area<tol*tol*4: continue
        res.append([[ [round(x,3),round(y,3)] for x,y in p.exterior.coords]]+[[[round(x,3),round(y,3)] for x,y in r.coords] for r in p.interiors if abs(shape({'type':'Polygon','coordinates':[list(r.coords)]}).area)>tol*tol*8])
    return res
out['land']=rings(land,0.006); out['lakes']=rings(lk,0.006)
# state lines
sl=[]
for f in load('ne_10m_admin_1_states_provinces_lines'):
    if not f['geometry']: continue
    g=shape(f['geometry'])
    if g.intersects(bb):
        g=g.intersection(bb).simplify(0.006)
        for l in ([g] if g.geom_type=='LineString' else list(getattr(g,'geoms',[]))):
            if l.geom_type=='LineString' and l.length>0.05: sl.append([[round(x,3),round(y,3)] for x,y in l.coords])
out['lines']=sl
# NY polygon
for f in load('ne_50m_admin_1_states_provinces'):
    p=f['properties']
    if p.get('name')=='New York':
        g=shape(f['geometry']); print('NY area',g.area); out['ny']=rings(g,0.004)
ny=None
riv=[]
want={'Hudson','Mohawk','Susquehanna','Delaware','Connecticut','St. Lawrence','Genesee','Allegheny','Niagara','Saint Lawrence'}
for f in load('ne_10m_rivers_lake_centerlines')+load('ne_10m_rivers_north_america'):
    n=f['properties'].get('name') or ''
    if n in want and f['geometry']:
        g=shape(f['geometry'])
        if g.intersects(bb):
            g=g.intersection(bb).simplify(0.008)
            for l in ([g] if g.geom_type=='LineString' else list(getattr(g,'geoms',[]))):
                if l.geom_type=='LineString' and l.length>0.08: riv.append({'n':n,'c':[[round(x,3),round(y,3)] for x,y in l.coords]})
out['rivers']=riv
print({k:len(v) for k,v in out.items()}, len(json.dumps(out)))
json.dump(out,open('vec.json','w'),separators=(',',':'))
