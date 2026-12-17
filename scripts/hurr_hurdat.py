import numpy as np, datetime as dt
def parse(path):
    storms=[]; cur=None
    for line in open(path):
        p=[x.strip() for x in line.split(',')]
        if p[0][:2] in ('AL','EP','CP') and len(p)<8:
            cur={'id':p[0],'name':p[1].title(),'fix':[]}; storms.append(cur); continue
        d,t,rec,stt=p[0],p[1],p[2],p[3]
        lat=float(p[4][:-1])*(1 if p[4][-1]=='N' else -1); lon=float(p[5][:-1])*(-1 if p[5][-1]=='W' else 1)
        w=int(p[6]); pr=int(p[7])
        tm=dt.datetime(int(d[:4]),int(d[4:6]),int(d[6:]),int(t[:2]),int(t[2:]))
        cur['fix'].append((tm,lat,lon,w,stt,rec,pr))
    for s in storms: s['year']=s['fix'][0][0].year
    return storms
TROP={'TD','TS','HU','SD','SS'}
def named(s):  # reached TS strength while tropical/subtropical
    return any(f[4] in ('TS','HU','SS') for f in s['fix'])
def genesis(s):
    for f in s['fix']:
        if f[4] in TROP: return f
    return None
def dense(s,step_h=0.5):
    """Interpolated positions: arrays t(hours since first), lat, lon, wind, hu(bool: hurricane status)."""
    F=s['fix']; T0=F[0][0]
    out=[]
    for a,b in zip(F[:-1],F[1:]):
        ha=(a[0]-T0).total_seconds()/3600; hb=(b[0]-T0).total_seconds()/3600
        n=max(1,int(np.ceil((hb-ha)/step_h)))
        for k in range(n):
            f=k/n
            la=a[1]+(b[1]-a[1])*f; lo=a[2]+(b[2]-a[2])*f; w=a[3]+(b[3]-a[3])*f
            st=a[4] if f<0.5 else b[4]
            out.append((ha+(hb-ha)*f,la,lo,w,st,a[0]+dt.timedelta(hours=(hb-ha)*f)))
    a=F[-1]; out.append(((a[0]-T0).total_seconds()/3600,a[1],a[2],a[3],a[4],a[0]))
    return out
R=6371.0
def dist_km(la1,lo1,la2,lo2):
    p1,p2=np.radians(la1),np.radians(la2); dl=np.radians(lo2-lo1); dp=p2-p1
    h=np.sin(dp/2)**2+np.cos(p1)*np.cos(p2)*np.sin(dl/2)**2
    return 2*R*np.arcsin(np.sqrt(np.minimum(1,h)))
