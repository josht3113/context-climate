# Simulated scanning-electron-microscope views of the grain surface: one multi-scale height field,
# sampled per level and shaded the way a secondary-electron detector responds (bright edges, side-lit relief).
import numpy as np, cv2, os
OUT='/home/claude/oom/sem/'; os.makedirs(OUT,exist_ok=True)
N=1280
def hashf(ix,iy,seed):
    h=(ix.astype(np.int64)*374761393+iy.astype(np.int64)*668265263+seed*2147483647)&0xFFFFFFFF
    h=((h^(h>>13))*1274126177)&0xFFFFFFFF; h=h^(h>>16)
    return h.astype(np.float64)/4294967296.0
def vnoise(x,y,seed):
    ix=np.floor(x); iy=np.floor(y); fx=x-ix; fy=y-iy
    u=fx*fx*fx*(fx*(fx*6-15)+10); v=fy*fy*fy*(fy*(fy*6-15)+10)
    ix=ix.astype(np.int64); iy=iy.astype(np.int64)
    a=hashf(ix,iy,seed); b=hashf(ix+1,iy,seed); c=hashf(ix,iy+1,seed); d=hashf(ix+1,iy+1,seed)
    return (a*(1-u)+b*u)*(1-v)+(c*(1-u)+d*u)*v-0.5
def height(X,Y,px):
    """height (m) at positions X,Y (m); px = pixel size (m). Only wavelengths the pixel grid can show are summed."""
    h=np.zeros_like(X)
    lam=2.0e-4; k=0
    while lam>2.2*px:
        amp=0.055*lam                                  # self-similar roughness
        n=vnoise(X/lam+11.3*k,Y/lam-7.1*k,100+k)
        h+=amp*n
        if 3e-7<lam<6e-5:                              # stepped fracture faces: ridged term
            XR=X*0.89+Y*0.45; YR=-X*0.45+Y*0.89; r=1-np.abs(2*vnoise(XR/(lam*1.7)+3.3*k,YR/(lam*0.9)+5.5*k,300+k)); h+=0.03*lam*r*r
        lam/=1.9; k+=1
    # V-shaped impact pits (a few micrometres) and smaller ones
    for cell,depth,seed,dens in ((1.1e-5,1.5e-6,500,0.32),(1.9e-6,3.0e-7,520,0.3),(3.1e-7,5e-8,540,0.28)):
        if cell<5*px: continue
        gx=np.floor(X/cell); gy=np.floor(Y/cell)
        for dx in (-1,0,1):
            for dy in (-1,0,1):
                cx=gx+dx; cy=gy+dy
                on=hashf(cx,cy,seed)<dens
                px0=(cx+0.2+0.6*hashf(cx,cy,seed+1))*cell; py0=(cy+0.2+0.6*hashf(cx,cy,seed+2))*cell
                rr=(0.18+0.3*hashf(cx,cy,seed+3))*cell; ang=hashf(cx,cy,seed+4)*np.pi
                ux=(X-px0)*np.cos(ang)+(Y-py0)*np.sin(ang); uy=-(X-px0)*np.sin(ang)+(Y-py0)*np.cos(ang)
                d=np.sqrt((ux/1.0)**2+(uy/0.55)**2)/rr+0.45*ux/rr
                h-=np.where(on,depth*np.clip(1-d,0,1),0)
    # conchoidal fracture arcs
    for cx,cy,R0,lamc,A in ((3.1e-5,-2.2e-5,6e-5,5.5e-6,3.5e-7),(-4.5e-5,1.5e-5,7e-5,8e-6,5e-7),(0.6e-5,0.9e-5,1.6e-5,1.4e-6,9e-8)):
        if lamc<4*px: continue
        th=np.arctan2(Y-cy,X-cx); r=np.hypot(X-cx,Y-cy)*(1+0.12*np.sin(3*th+cx*1e5)); w=np.clip(np.cos(th-cx*2e5)*1.6,0,1); h+=A*np.sin(r/lamc*2*np.pi)*np.exp(-((r-R0*0.5)/(R0*0.45))**2)*w
    return h
def level(e):
    W=10.0**e; px=W/N
    u=(np.arange(N)+0.5)/N-0.5; X,Y=np.meshgrid(u*W,-u*W)
    h=height(X,Y,px)
    gy,gx=np.gradient(h,px)
    slope=np.hypot(gx,gy)
    I=0.34+0.30*np.tanh(slope*1.1)+0.20*np.tanh((gx*0.65+gy*0.65)*0.9)          # edge brightening + detector to the upper right
    lap=cv2.Laplacian(h.astype(np.float32),cv2.CV_32F,ksize=3)/(px)                # ridges glow, pits stay dark
    I+=0.10*np.tanh(-lap*0.35)
    big=cv2.GaussianBlur(h.astype(np.float32),(0,0),N/14); I+=0.10*np.tanh((h-big)/(0.012*W))
    I=cv2.GaussianBlur(I.astype(np.float32),(0,0),0.7 if e>-7.2 else 1.6)         # near the resolution limit the image softens
    rng=np.random.default_rng(int(-e*100)); I=I+rng.normal(0,0.035 if e>-7.2 else 0.06,I.shape).astype(np.float32)
    I=np.clip((I-0.08)/0.9,0,1)**0.9
    g=(I*255).astype(np.uint8)
    cv2.imwrite(OUT+('sem_%+.2f.png'%e),g); return g
if __name__=='__main__':
    import sys
    for e in [float(a) for a in sys.argv[1:]]: level(e); print('sem',e,flush=True)
