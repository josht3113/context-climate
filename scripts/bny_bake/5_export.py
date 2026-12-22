import numpy as np, json
from scipy import ndimage
from PIL import Image, ImageDraw
LON0,LON1,LAT0,LAT1=-80.5,-70.5,39.8,45.5
OUT='public/essrt-6-7/'
dem=np.load('dem.npy'); cf=np.load('cf.npy'); cls0=np.load('cls.npy'); H=np.load('H.npy'); GH,GW=dem.shape
at=np.load('atop.npy'); ab=np.load('abot.npy')
hole=cls0==0
ind=ndimage.distance_transform_edt(hole,return_distances=False,return_indices=True)
at=at[ind[0],ind[1]]; ab=ab[ind[0],ind[1]]
vec=json.load(open('vec.json'))
def rast(polys,ss=3):
    im=Image.new('L',(GW*ss,GH*ss),0); dr=ImageDraw.Draw(im)
    for poly in polys:
        for k,ring in enumerate(poly):
            pts=[((x-LON0)/(LON1-LON0)*GW*ss,(LAT1-y)/(LAT1-LAT0)*GH*ss) for x,y in ring]
            if len(pts)>=3: dr.polygon(pts,fill=255 if k==0 else 0)
    return np.asarray(im.resize((GW,GH),Image.BOX))
land=rast(vec['land']); lake=rast(vec['lakes']); ny=rast(vec['ny'])
print('land frac',(land>127).mean(),'lake',(lake>127).mean(),'ny',(ny>127).mean())
# file A: elevation (m+2000) in R,G ; B = class | lake<<4 | land<<5 | ny<<6
e=np.clip(np.round(dem)+2000,0,65535).astype(np.uint16)
B=(cf.astype(np.uint8)&15)|((lake>127).astype(np.uint8)<<4)|((land>127).astype(np.uint8)<<5)|((ny>127).astype(np.uint8)<<6)
A=np.stack([(e>>8).astype(np.uint8),(e&255).astype(np.uint8),B],-1)
Image.fromarray(A,'RGB').save(OUT+'bny-a.png')
code=lambda a: np.clip(np.round(np.sqrt(np.maximum(a,0))*7),0,255).astype(np.uint8)
Bf=np.stack([code(at),code(ab),np.zeros_like(cf)],-1)
Image.fromarray(Bf,'RGB').save(OUT+'bny-b.png')
# horizons: half-res atlas 3x2, value m+6000
hh=H.reshape(6,GH//2,2,GW//2,2).mean(axis=(2,4))
v=np.clip(np.round(hh*1000)+6000,0,65535).astype(np.uint16)
atl=np.zeros((GH,GW//2*3,3),np.uint8)
for j in range(6):
    r,c=divmod(j,3); atl[r*GH//2:(r+1)*GH//2,c*GW//2:(c+1)*GW//2,0]=v[j]>>8; atl[r*GH//2:(r+1)*GH//2,c*GW//2:(c+1)*GW//2,1]=v[j]&255
Image.fromarray(atl,'RGB').save(OUT+'bny-h.png')
fit=json.load(open('fit.json'))
out={'grid':{'w':GW,'h':GH,'lon0':LON0,'lon1':LON1,'lat0':LAT0,'lat1':LAT1},'fit':{'co':[round(x,5) for x in fit['co']],'NB':fit['NB'],'NT':fit['NT']},'vec':vec}
json.dump(out,open(OUT+'bny-data.json','w'),separators=(',',':'))
import os
for f in os.listdir(OUT): print(f,os.path.getsize(OUT+f))
