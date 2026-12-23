# bake/*.png -> tool data: table levels (webp), table sprite, re-centred aerial levels, manifest + scene.json, wood colour
import os, re, json, glob, shutil, numpy as np
from PIL import Image
D='/home/claude/context-climate/public/orders-of-magnitude/'; B='/home/claude/oom/bake/'
def nm(e): return 't_'+('m' if e<0 else '')+('%.2f'%abs(e)).rstrip('0').rstrip('.').replace('.','p')+'.webp'
lv=[]; wood='#8C6F54'
for f in sorted(glob.glob(B+'t_*.png'), key=lambda f: float(re.search(r't_([+-][\d.]+)\.png',f).group(1))):
    e=float(re.search(r't_([+-][\d.]+)\.png',f).group(1)); im=Image.open(f).convert('RGB')
    im.save(D+nm(e),quality=88,method=4); lv.append({'e':e,'src':nm(e)})
    if abs(e-1.5)<1e-6:
        # sprite: central 16 m with a radial feather, drawn over the aerial levels
        N=im.size[0]; w=16.0; c=int(N*w/10**1.5/2); cr=im.crop((N//2-c,N//2-c,N//2+c,N//2+c)).resize((768,768),Image.LANCZOS)
        y,x=np.mgrid[0:768,0:768]; r=np.hypot(x-383.5,y-383.5)/384
        a=np.clip((0.86-r)/0.5,0,1); a=(a*a*(3-2*a)*255).astype(np.uint8)
        sp=np.dstack([np.array(cr),a]); Image.fromarray(sp,'RGBA').save(D+'t_sprite.webp',quality=88,method=4)
    if abs(e+2.5)<1e-6:
        a=np.array(im)[im.size[1]//2-200:im.size[1]//2+200, im.size[0]//2-200:im.size[0]//2+200].reshape(-1,3)
        wood='#%02X%02X%02X'%tuple(int(v) for v in np.median(a,0))
for f in glob.glob('/home/claude/oom/recenter/g_*.webp'): shutil.copy(f,D+os.path.basename(f))
m=json.load(open(D+'manifest.json')); m['table']=lv; m['table_sprite']={'w':16,'src':'t_sprite.webp'}
m['src']['table']='3D model rendered for this tool'
# simulated SEM frames: grey-scale, feathered edge on all but the widest
import cv2
sem=[]
for f in sorted(glob.glob('/home/claude/oom/sem/sem_*.png'), key=lambda f: float(re.search(r'sem_([+-][\d.]+)\.png',f).group(1))):
    e=float(re.search(r'sem_([+-][\d.]+)\.png',f).group(1)); g=np.array(Image.open(f).convert('L')); N=g.shape[0]
    name='s_m'+('%.1f'%abs(e)).rstrip('0').rstrip('.').replace('.','p')+'.webp'
    if e<-4.5+1e-6 and abs(e+4.5)>1e-6:
        u=np.minimum(np.arange(N),N-1-np.arange(N))/N; a1=np.clip(u/0.07,0,1); a1=a1*a1*(3-2*a1); a=(np.outer(a1,a1)*255).astype(np.uint8)
        Image.fromarray(np.dstack([g,g,g,a]),'RGBA').save(D+name,quality=84,method=4)
    else: Image.fromarray(np.dstack([g,g,g]),'RGB').save(D+name,quality=84,method=4)
    sem.append({'e':e,'src':name})
m['sem']=sem
json.dump(m,open(D+'manifest.json','w'),separators=(', ',': '))
sc=json.load(open(D+'scene.json')); sc['lat']=40.8381497; sc['lon']=-73.6309625; json.dump(sc,open(D+'scene.json','w'),separators=(',',':'))
p='/home/claude/context-climate/public/orders-of-magnitude.html'; s=open(p,encoding='utf-8').read()
pass
print('levels',[l['e'] for l in lv],'wood',wood, 'data MB', round(sum(os.path.getsize(D+f) for f in os.listdir(D))/1e6,1))
