import numpy as np, json
from PIL import Image
idx=np.load('bed_idx.npy'); recs=json.load(open('bed_recs.json')); dem=np.load('dem.npy')
n=len(recs)
top=np.array([float(r[0] or 0) for r in recs]); bot=np.array([float(r[1] or 0) for r in recs])
lit=[(r[2] if isinstance(r[2],str) and r[2].count('|')>=2 else '||').lower() for r in recs]
mid=(top+bot)/2
ign=np.array([('igneous' in l.split('|')[0]) or ('plutonic' in l) or ('volcanic' in l.split('|')[1]) for l in lit])
met=np.array([('metamorph' in l.split('|')[0]) for l in lit])
sed=np.array([('sediment' in l.split('|')[0]) for l in lit])
mafic=np.array([any(w in l for w in ['diabase','basalt','gabbro']) for l in lit])
cl=np.zeros(n,np.uint8)
for i in range(1,n):
    m=mid[i]
    if bot[i]==0 and top[i]==0: c=0
    elif m>=539: c=1
    elif m>=458: c=2
    elif m>=443.8: c=3
    elif m>=419.2: c=4
    elif m>=358.9: c=5
    elif m>=252: c=6
    elif m>=145: c=8 if (ign[i] or mafic[i]) else 7
    elif m>=2.6 or sed[i]: c=9
    else: c=9
    if 145<=m<539 and (met[i] or ign[i]) and not (145<=m<252): c=10 if not ign[i] else 11
    cl[i]=c
C=cl[idx]; AT=top[idx]; AB=bot[idx]
# downsample by mode (take every other) -> use nearest of 2x2 top-left then majority
GH,GW=dem.shape
def ds(a): return a.reshape(GH,2,GW,2)[:,0,:,0]
Cc=ds(C); ATc=ds(AT); ABc=ds(AB)
print('class fractions',{int(k):round(float((Cc==k).mean()),3) for k in np.unique(Cc)})
np.save('cls.npy',Cc); np.save('atop.npy',ATc); np.save('abot.npy',ABc)
pal=np.array([[40,40,40],[214,140,160],[110,160,120],[60,140,110],[170,220,180],[200,140,60],[120,140,150],[190,90,70],[40,40,60],[230,210,130],[130,120,150],[220,90,90]],np.uint8)
# hillshade
gy,gx=np.gradient(dem.astype(float)); sh=np.clip(0.5+(-gx*0.7+gy*0.7)/60,0,1)
img=(pal[Cc]*(0.45+0.55*sh[...,None])).astype(np.uint8)
Image.fromarray(img).resize((GW*2,GH*2),Image.NEAREST).save('prev_cls.png')
