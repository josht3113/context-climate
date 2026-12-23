import sys, bpy, importlib, addon_utils
def init():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="bl_ext.user_default.mpfb")
def dyn(p,k):
    for a in list(sys.modules):
        if a.endswith(p):
            return getattr(importlib.import_module(a),k)
    raise ValueError(p)

import math, mathutils
from mathutils import Vector, Matrix, Euler
def setup_cycles(res=600, spp=24, denoise=True):
    sc=bpy.context.scene
    sc.render.engine='CYCLES'
    sc.cycles.device='CPU'
    sc.cycles.samples=spp
    sc.cycles.use_adaptive_sampling=True
    try:
        sc.cycles.use_denoising=denoise
        sc.cycles.denoiser='OPENIMAGEDENOISE'
    except Exception as e:
        print('denoise', e); sc.cycles.use_denoising=False
    sc.render.resolution_x=res; sc.render.resolution_y=res; sc.render.resolution_percentage=100
    sc.render.threads_mode='FIXED'; sc.render.threads=2
    sc.render.image_settings.file_format='PNG'
def sky(sun_alt=63.4, sun_az=236.0, strength=1.0):
    w=bpy.data.worlds.new('W'); bpy.context.scene.world=w; w.use_nodes=True
    nt=w.node_tree; bg=nt.nodes['Background']
    st=nt.nodes.new('ShaderNodeTexSky')
    for t in ('MULTIPLE_SCATTERING','NISHITA','SINGLE_SCATTERING'):
        try: st.sky_type=t; break
        except Exception: pass
    print('sky', st.sky_type)
    st.sun_elevation=math.radians(sun_alt)
    # blender sun_rotation: angle about Z; az measured from north(+Y) clockwise
    st.sun_rotation=math.radians(sun_az)
    try: st.sun_intensity=1.0; st.sun_size=math.radians(0.545)
    except Exception as e: print(e)
    nt.links.new(st.outputs[0], bg.inputs[0]); bg.inputs[1].default_value=strength
    return st
def cam(loc, target=(0,0,0), ortho=None, fov=None, up='Y'):
    cd=bpy.data.cameras.new('C'); c=bpy.data.objects.new('C',cd); bpy.context.scene.collection.objects.link(c)
    c.location=loc
    d=Vector(target)-Vector(loc)
    c.rotation_euler=d.to_track_quat('-Z',up).to_euler()
    if ortho: cd.type='ORTHO'; cd.ortho_scale=ortho
    if fov: cd.sensor_fit='HORIZONTAL'; cd.angle=fov
    cd.clip_start=0.01; cd.clip_end=1000
    bpy.context.scene.camera=c
    return c
def render(path):
    bpy.context.scene.render.filepath=path
    bpy.ops.render.render(write_still=True)
def mat(name, color, rough=0.6, **kw):
    m=bpy.data.materials.new(name); m.use_nodes=True
    b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=(*color,1); b.inputs['Roughness'].default_value=rough
    for k,v in kw.items(): b.inputs[k].default_value=v
    return m
