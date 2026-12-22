import numpy as np, json
from scipy import ndimage
from PIL import Image
LON0,LON1,LAT0,LAT1=-80.5,-70.5,39.8,45.5
dem=np.load('dem.npy')/1000.0; cf=np.load('cf.npy'); dE=np.load('dE.npy'); GH,GW=dem.shape
KX=np.cos(np.radians(42.65))*111.19; KY=111.19
lon=LON0+(np.arange(GW)+0.5)/GW*(LON1-LON0); lat=LAT1-(np.arange(GH)+0.5)/GH*(LAT1-LAT0)
LO,LA=np.meshgrid(lon,lat); X=(LO-LON0)*KX; Y=(LA-LAT0)*KY
region=(dE<-12)&((LA>41.75)|((LO<-76.3)&(LA>41.2)))
demS=ndimage.gaussian_filter(dem,1.0)
def b3(xn,yn): return np.stack([np.ones_like(xn),xn,yn,xn*xn,xn*yn,yn*yn,xn**3,xn*xn*yn,xn*yn*yn,yn**3],-1)
def b1(xn,yn): return np.stack([np.ones_like(xn),xn,yn,xn*xn,xn*yn,yn*yn],-1)
NB,NT=10,6
def row(xn,yn,k):   # surface top of package k (k=0 basement) = B0 + sum_{j<=k} T_j
    r=np.zeros((len(xn),NB+5*NT)); r[:,:NB]=b3(xn,yn)
    for j in range(1,k+1): r[:,NB+(j-1)*NT:NB+j*NT]=b1(xn,yn)
    return r
rows=[];rhs=[];wts=[]
for k in range(1,6):
    edge=(cf==k)&ndimage.binary_dilation(cf==k+1)&region
    ys,xs=np.nonzero(edge); xn=(X[ys,xs]-400)/400; yn=(Y[ys,xs]-300)/300
    rows.append(row(xn,yn,k-1)); rhs.append(demS[ys,xs]); wts.append(np.full(len(ys),1.0)); print('contact',k,len(ys))
# thickness priors from macrostrat (craton NY/N-PA columns)
cols=json.load(open('cols.json')); keys=['CmO','UO','S','D','CP']
for cid,wt in [(304,1),(305,1),(306,1),(310,1),(311,1),(312,1),(313,1),(314,.6),(1598,1),(1597,.6)]:
    c=cols[str(cid)]; xn=np.array([((c['lon']-LON0)*KX-400)/400]); yn=np.array([((c['lat']-LAT0)*KY-300)/300])
    for j,kname in enumerate(keys):
        r=np.zeros((1,NB+5*NT)); r[:,NB+j*NT:NB+(j+1)*NT]=b1(xn,yn); v=c['th'].get(kname,0)/1000*0.8
        if kname=='CP' and v==0: v=0.0
        rows.append(r); rhs.append(np.array([v])); wts.append(np.array([12.0*wt]))
# basement depth anchors (published Precambrian structure, approx)
for lo,la,z,wt in [(-76.8,42.05,-2.9,40),(-75.9,42.1,-2.6,40),(-78.43,42.08,-2.4,40),(-74.39,42.0,-2.5,40),(-77.3,41.6,-3.6,30),(-79.3,41.7,-2.3,30),(-75.2,41.5,-3.4,30),(-77.6,43.16,-0.75,30),(-78.87,42.89,-0.9,30),(-76.15,43.05,-1.2,30)]:
    xn=np.array([((lo-LON0)*KX-400)/400]); yn=np.array([((la-LAT0)*KY-300)/300]); rows.append(row(xn,yn,0)); rhs.append(np.array([z])); wts.append(np.array([wt]))
# smoothness prior on thickness higher-order terms
for j in range(5):
    for q in range(3,NT):
        r=np.zeros((1,NB+5*NT)); r[0,NB+j*NT+q]=1; rows.append(r); rhs.append(np.array([0.0])); wts.append(np.array([6.0]))
M=np.concatenate(rows); bv=np.concatenate(rhs); w0=np.concatenate(wts); w=w0.copy()
for it in range(10):
    co,*_=np.linalg.lstsq(M*w[:,None],bv*w,rcond=None); r=bv-M@co; s=0.12; w=w0/np.sqrt(1+(r/s)**2)
nc=sum(len(x) for x in rhs[:5]); print('contact resid med',np.median(np.abs(r[:nc])),'p90',np.percentile(np.abs(r[:nc]),90))
xn=(X-400)/400; yn=(Y-300)/300
B0=b3(xn,yn)@co[:NB]; T=np.stack([np.maximum(0.02,b1(xn,yn)@co[NB+j*NT:NB+(j+1)*NT]) for j in range(5)],0)
cum=np.cumsum(T,0)
def ij(lo,la): return int((LAT1-la)/(LAT1-LAT0)*GH),int((lo-LON0)/(LON1-LON0)*GW)
for nm,lo,la,ex in [('Buffalo',-78.87,42.89,-0.9),('Rochester',-77.6,43.16,-0.75),('Syracuse',-76.15,43.05,-1.2),('Utica',-75.23,43.1,-0.4),('Elmira',-76.8,42.09,-2.9),('Binghamton',-75.9,42.1,-2.7),('Olean',-78.43,42.08,-2.4),('Slide Mtn',-74.39,42.0,-2.7),('Albany',-73.9,42.65,-1.0),('Watertown',-75.9,43.97,0.0),('Erie PA',-80.08,42.12,-1.6),('Toronto',-79.4,43.7,-0.3)]:
    i,j=ij(lo,la); print(nm.ljust(10),'B0',round(float(B0[i,j]),2),'exp',ex,'T',np.round(T[:,i,j],2),'dem',round(float(dem[i,j]),2))
top=B0[None]+cum
pred=1+(dem[None]>np.concatenate([B0[None],top[:4]],0)).sum(0)
mk=region&(cf>=1)&(cf<=6)
print('outcrop match',((pred==cf)&mk).sum()/mk.sum(), 'within1',((np.abs(pred.astype(int)-cf)<=1)&mk).sum()/mk.sum())
pal=np.array([[40,40,40],[214,140,160],[110,160,120],[60,140,110],[170,220,180],[200,140,60],[120,140,150],[190,90,70],[40,40,60],[230,210,130],[130,120,150],[220,90,90]],np.uint8)
im=np.concatenate([pal[np.where(region,cf,0)],pal[np.where(region,np.clip(pred,0,6),0)]],1)
Image.fromarray(im).save('prev_pred.png')
json.dump({'co':co.tolist(),'NB':NB,'NT':NT},open('fit.json','w'))
