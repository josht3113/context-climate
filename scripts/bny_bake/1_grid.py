import numpy as np, json, math, glob, mapbox_vector_tile, collections
from PIL import Image, ImageDraw
LON0,LON1,LAT0,LAT1=-80.5,-70.5,39.8,45.5
GW,GH=640,496
def gx(lon): return (np.asarray(lon)-LON0)/(LON1-LON0)*GW
def gy(lat): return (LAT1-np.asarray(lat))/(LAT1-LAT0)*GH
# ---- DEM from terrarium z8
d=np.load('raw/data/building-ny/terrarium_z8.npz'); Z=d['z'].astype(np.float32); z,x0,y0,x1,y1=[int(v) for v in d['meta']]
n=2**z
lon=LON0+(np.arange(GW)+0.5)/GW*(LON1-LON0); lat=LAT1-(np.arange(GH)+0.5)/GH*(LAT1-LAT0)
# supersample 3x3
SS=3
lonf=LON0+(np.arange(GW*SS)+0.5)/(GW*SS)*(LON1-LON0); latf=LAT1-(np.arange(GH*SS)+0.5)/(GH*SS)*(LAT1-LAT0)
px=((lonf+180)/360*n-x0)*256; py=((1-np.arcsinh(np.tan(np.radians(latf)))/np.pi)/2*n-y0)*256
PX,PY=np.meshgrid(px,py)
ix=np.clip(PX.astype(int),0,Z.shape[1]-1); iy=np.clip(PY.astype(int),0,Z.shape[0]-1)
dem=Z[iy,ix].reshape(GH,SS,GW,SS).mean(axis=(1,3))
print('dem',dem.min(),dem.max(), 'L.Ontario',dem[int(gy(43.6)),int(gx(-77.5))],'Erie',dem[int(gy(42.4)),int(gx(-80.0))],'Marcy',dem[int(gy(44.11)),int(gx(-73.92))],'ocean',dem[int(gy(40.0)),int(gx(-72.0))], 'Slide',dem[int(gy(42.0)),int(gx(-74.39))])
np.save('dem.npy',dem)
# ---- bedrock raster from macrostrat tiles
cls=np.zeros((GH*2,GW*2),np.uint8); at=np.zeros((GH*2,GW*2),np.float32); ab=np.zeros((GH*2,GW*2),np.float32); lith=np.zeros((GH*2,GW*2),np.uint8)
imA=Image.new('I',(GW*2,GH*2),0); drA=ImageDraw.Draw(imA)
refs=collections.Counter(); recs=[(0,0,0,'')]
def t2ll(tx,ty,zz,xx,yy,ext=4096):
    nn=2**zz; X=(xx+tx/ext)/nn; Y=(yy+1-ty/ext)/nn
    lo=X*360-180; la=np.degrees(np.arctan(np.sinh(np.pi*(1-2*Y))))
    return lo,la
for fn in sorted(glob.glob('raw/data/building-ny/mvt/*.mvt')):
    zz,xx,yy=[int(v) for v in fn.split('/')[-1][:-4].split('_')]
    t=mapbox_vector_tile.decode(open(fn,'rb').read())
    for f in t.get('units',{}).get('features',[]):
        p=f['properties']; g=f['geometry']
        polys=[g['coordinates']] if g['type']=='Polygon' else g['coordinates'] if g['type']=='MultiPolygon' else []
        recs.append((p.get('best_age_top') or 0,p.get('best_age_bottom') or 0,(p.get('lith_class1') or '')+'|'+(p.get('lith_type1') or '')+'|'+(p.get('lith') or '')[:60],p.get('name') or '')); rid=len(recs)-1
        refs[(p.get('source_id'),p.get('ref_title') or p.get('ref_name'))]+=1
        for poly in polys:
            for k,ring in enumerate(poly):
                a=np.array(ring,float)
                if len(a)<3: continue
                lo,la=t2ll(a[:,0],a[:,1],zz,xx,yy)
                pts=list(zip((gx(lo)*2).tolist(),(gy(la)*2).tolist()))
                drA.polygon(pts,fill=(rid if k==0 else 0))
idx=np.asarray(imA)
print('recs',len(recs),'covered',(idx>0).mean())
for r,c in refs.most_common(14): print(c,r)
np.save('bed_idx.npy',idx); json.dump(recs,open('bed_recs.json','w'))
