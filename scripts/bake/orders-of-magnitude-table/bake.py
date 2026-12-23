import sys, os, time, math, json; sys.path.insert(0,'/home/claude/oom')
import bpy, numpy as np, hum, person, scene
OUT='/home/claude/oom/bake/'; os.makedirs(OUT,exist_ok=True)
TARGET=np.array([149.8,151.8,134.3])
lin=lambda c: np.where(c<=0.04045,c/12.92,((c+0.055)/1.055)**2.4)
gf=OUT+'gain.json'
if os.path.exists(gf): scene.GROUND_GAIN[:]=json.load(open(gf))
scene.build(); sc=bpy.context.scene
hum.setup_cycles(64,16); hum.sky(strength=0.032)
sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'
sc.cycles.max_bounces=6; sc.cycles.caustics_reflective=False; sc.cycles.caustics_refractive=False
if not os.path.exists(gf):
    hid=[o for o in bpy.data.objects if o.name!='ground' and o.type in('MESH','EMPTY','ARMATURE')]
    for o in hid: o.hide_render=True
    g=np.array(scene.GROUND_GAIN)
    node=bpy.data.materials['ground'].node_tree.nodes['GAIN']
    for it in range(5):
        node.inputs[7].default_value=(*g,1)
        scene.camera(1.0); hum.render(OUT+'cal.png')
        px=np.array(__import__('PIL.Image',fromlist=['x']).open(OUT+'cal.png').convert('RGB'),float).reshape(-1,3).mean(0)
        print('CAL',it,g.round(3),px.round(1)); 
        g=g*(lin(TARGET/255)/np.maximum(lin(px/255),1e-4))**0.9
    json.dump(list(map(float,g)),open(gf,'w')); node.inputs[7].default_value=(*g,1)
    for o in hid: o.hide_render=False
jobs=[(float(a.split(':')[0]),int(a.split(':')[1]),int(a.split(':')[2])) for a in sys.argv[1:]]
for e,res,spp in jobs:
    fn=OUT+('t_%+.2f.png'%e)
    if os.path.exists(fn): continue
    sc.render.resolution_x=res; sc.render.resolution_y=res; sc.cycles.samples=spp
    scene.camera(10**e); t=time.time(); hum.render(fn+'.tmp.png'); os.rename(fn+'.tmp.png',fn); print('BAKED',e,round(time.time()-t),'s',flush=True)
