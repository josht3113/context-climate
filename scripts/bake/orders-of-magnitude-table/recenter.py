# Re-centre the aerial/satellite levels on the picnic table without refetching: each new level is
# resampled from the old levels (finest one that covers each point), old alpha feather kept.
import numpy as np, cv2, json, sys
from PIL import Image
SRC='/home/claude/context-climate/public/orders-of-magnitude/'; OUT='/home/claude/oom/recenter/'
DX,DY=-26.56,-1.27          # new centre relative to the old one (m east, m north)
names={1.5:'g_1p5',2.0:'g_2p0',2.5:'g_2p5',3.0:'g_3p0',3.5:'g_3p5',4.0:'g_4',4.5:'g_4p5',5.0:'g_5'}
old={e:np.array(Image.open(SRC+n+'.webp').convert('RGBA')) for e,n in names.items()}
for e in (1.5,2.0,2.5,3.0,3.5,4.0,4.5):
    N=old[e].shape[0]; W=10**e
    # output pixel centres -> metres from the OLD centre
    u=(np.arange(N)+0.5)/N-0.5
    X=(u*W+DX).astype(np.float32); Y=(-u*W+DY).astype(np.float32)      # row index grows southward
    X,Y=np.meshgrid(X,Y)
    out=np.zeros((N,N,3),np.float32); got=np.zeros((N,N),np.float32)
    for eo in sorted([k for k in old if k>=e-1e-9], reverse=True):     # coarse first, finer pasted on top
        So=old[eo]; No=So.shape[0]; Wo=10**eo
        mx=((X/Wo+0.5)*No-0.5).astype(np.float32); my=((0.5-Y/Wo)*No-0.5).astype(np.float32)
        rgb=cv2.remap(So[:,:,:3],mx,my,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
        a=cv2.remap(So[:,:,3],mx,my,cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT,borderValue=0).astype(np.float32)/255
        m=(mx>8)&(mx<No-9)&(my>8)&(my<No-9)
        wgt=np.where(m,np.clip((a-0.9)/0.1,0,1),0).astype(np.float32)   # only the fully opaque interior
        wgt=cv2.GaussianBlur(wgt,(0,0),6)*wgt.clip(0,1) if eo>e-1e-9 else wgt
        if eo==max(k for k in old if k>=e-1e-9): wgt=np.maximum(wgt,(a>0.02).astype(np.float32)*0.999)
        out=out*(1-wgt[...,None])+rgb*wgt[...,None]; got=np.maximum(got,wgt)
    res=np.dstack([out.clip(0,255).astype(np.uint8),old[e][:,:,3]])
    Image.fromarray(res,'RGBA').save(OUT+names[e]+'.webp',quality=86,method=4)
    print(e, names[e], 'covered',round(float((got>0.5).mean()),3))
