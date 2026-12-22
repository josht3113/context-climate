import numpy as np, json
from scipy import ndimage
from PIL import Image
LON0,LON1,LAT0,LAT1=-80.5,-70.5,39.8,45.5
dem=np.load('dem.npy')/1000.0; cf=np.load('cf.npy'); dE=np.load('dE.npy'); GH,GW=dem.shape
KX=np.cos(np.radians(42.65))*111.19; KY=111.19
lon=LON0+(np.arange(GW)+0.5)/GW*(LON1-LON0); lat=LAT1-(np.arange(GH)+0.5)/GH*(LAT1-LAT0)
LO,LA=np.meshgrid(lon,lat); X=(LO-LON0)*KX; Y=(LA-LAT0)*KY
fit=json.load(open('fit.json')); co=np.array(fit['co']); NB,NT=fit['NB'],fit['NT']
def b3(xn,yn): return np.stack([np.ones_like(xn),xn,yn,xn*xn,xn*yn,yn*yn,xn**3,xn*xn*yn,xn*yn*yn,yn**3],-1)
def b1(xn,yn): return np.stack([np.ones_like(xn),xn,yn,xn*xn,xn*yn,yn*yn],-1)
xn=(X-400)/400; yn=(Y-300)/300
B0=b3(xn,yn)@co[:NB]
To=np.stack([np.clip(b1(xn,yn)@co[NB+j*NT:NB+(j+1)*NT],0.03,3.2) for j in range(5)],0)
# keep the polynomial sane outside the fitted area
B0=np.clip(B0,-4.6,1.5)
H=np.concatenate([B0[None],B0[None]+np.cumsum(To,0)],0)     # 6 horizons: top basement, top CmO, UO, S, D, CP
craton=(dE<0)&(cf>=1)&(cf<=6)
demS=ndimage.gaussian_filter(dem,0.8)
EPS=0.015
def clamp(H):
    Hc=H.copy()
    for j in range(6):
        # horizon j = top of package j (0 basement). Surface class c: horizons j<=c-2 below DEM, j>=c-1 above DEM
        below=craton&(cf-2>=j); above=craton&(cf-1<=j)
        Hc[j]=np.where(below,np.minimum(Hc[j],demS-EPS),Hc[j]); Hc[j]=np.where(above,np.maximum(Hc[j],demS+EPS),Hc[j])
    return Hc
P=H.copy()
for sig in [22,14,9,6,4,2.5,1.5]:
    Hc=clamp(P); C=Hc-P
    wgt=craton.astype(float)
    Cb=np.stack([ndimage.gaussian_filter(C[j]*wgt,sig)/(ndimage.gaussian_filter(wgt,sig)+1e-3) for j in range(6)],0)
    P=P+Cb*1.0
    for j in range(1,6): P[j]=np.maximum(P[j],P[j-1]+0.01)
Hf=clamp(P)
for j in range(1,6): Hf[j]=np.maximum(Hf[j],Hf[j-1]+0.005)
pred=1+(demS[None]>Hf[:5]).sum(0)
print('final outcrop match (pre-exact clamp)',((1+(demS[None]>P[:5]).sum(0)==cf)&craton).sum()/craton.sum(),'exact',((pred==cf)&craton).sum()/craton.sum())
print('adjust mag med',np.median(np.abs(Hf-P)[:,craton]),'p99',np.percentile(np.abs(Hf-P)[:,craton],99))
def ij(lo,la): return int((LAT1-la)/(LAT1-LAT0)*GH),int((lo-LON0)/(LON1-LON0)*GW)
for nm,lo,la in [('Buffalo',-78.87,42.89),('Syracuse',-76.15,43.05),('Utica',-75.23,43.1),('Elmira',-76.8,42.09),('Slide Mtn',-74.39,42.0),('Albany',-73.9,42.65),('Watertown',-75.9,43.97),('Marcy',-73.92,44.11),('Old Forge',-74.97,43.71),('Scranton',-75.66,41.4),('Harrisburg',-76.88,40.27)]:
    i,j=ij(lo,la); print(nm.ljust(10),'cls',cf[i,j],'dem',round(float(dem[i,j]),2),'H',np.round(P[:,i,j],2))
np.save('H.npy',P.astype(np.float32)); np.save('To.npy',To.astype(np.float32))
# quick section preview at lat 42.1 and 44.0
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
fig,ax=plt.subplots(3,1,figsize=(14,9))
colr=['#8C7378','#B4AA8C','#6f8f6a','#93A3A6','#A0563F','#7E6E5A']
for a,la in zip(ax,[44.0,42.1,40.9]):
    i=int((LAT1-la)/(LAT1-LAT0)*GH); x=X[i]; s=dem[i]
    a.fill_between(x,-5,np.minimum(P[0,i],s),color=colr[0])
    for j in range(1,6): a.fill_between(x,np.minimum(P[j-1,i],s),np.minimum(P[j,i],s),color=colr[j])
    a.plot(x,s,'k',lw=.6); a.fill_between(x,-5,2,where=dE[i]>0,color='#666',alpha=.5); a.set_ylim(-5,2); a.set_title('lat %.1f'%la)
plt.tight_layout(); plt.savefig('prev_sec.png',dpi=70)
