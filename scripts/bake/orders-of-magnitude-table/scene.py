import sys; sys.path.insert(0,'/home/claude/oom')
import bpy, bmesh, math, random, hum, person
from mathutils import Vector, Matrix
random.seed(7)
TOP=0.75
def link(o): bpy.context.scene.collection.objects.link(o); return o
def box(name, size, loc, rot=(0,0,0), mat=None, bevel=0.004, parent=None):
    me=bpy.data.meshes.new(name); bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1.0)
    for v in bm.verts: v.co=Vector((v.co.x*size[0],v.co.y*size[1],v.co.z*size[2]))
    bm.to_mesh(me); bm.free()
    o=link(bpy.data.objects.new(name,me)); o.location=loc; o.rotation_euler=rot
    if bevel:
        b=o.modifiers.new('b','BEVEL'); b.width=bevel; b.segments=2
    if mat: me.materials.append(mat)
    if parent: o.parent=parent
    return o

def wood_material():
    m=bpy.data.materials.new('wood'); m.use_nodes=True; nt=m.node_tree; N=nt.nodes; L=nt.links
    b=N['Principled BSDF']
    tc=N.new('ShaderNodeTexCoord'); oi=N.new('ShaderNodeObjectInfo')
    add=N.new('ShaderNodeVectorMath'); add.operation='ADD'
    mul=N.new('ShaderNodeVectorMath'); mul.operation='SCALE'; mul.inputs['Scale'].default_value=37.0
    comb=N.new('ShaderNodeCombineXYZ'); L.new(oi.outputs['Random'],comb.inputs[0]); L.new(oi.outputs['Random'],comb.inputs[1]); L.new(oi.outputs['Random'],comb.inputs[2])
    L.new(comb.outputs[0],mul.inputs[0]); L.new(tc.outputs['Object'],add.inputs[0]); L.new(mul.outputs[0],add.inputs[1])
    def mp(s):
        x=N.new('ShaderNodeMapping'); x.inputs['Scale'].default_value=s; L.new(add.outputs[0],x.inputs[0]); return x
    n1=N.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value=1; n1.inputs['Detail'].default_value=6; n1.inputs['Roughness'].default_value=0.62
    L.new(mp((1.6,34,34)).outputs[0],n1.inputs['Vector'])
    wv=N.new('ShaderNodeTexWave'); wv.wave_type='BANDS'; wv.bands_direction='Y'; wv.inputs['Scale'].default_value=1; wv.inputs['Distortion'].default_value=7; wv.inputs['Detail'].default_value=3; wv.inputs['Detail Scale'].default_value=1.2
    L.new(mp((0.9,26,26)).outputs[0],wv.inputs['Vector'])
    n3=N.new('ShaderNodeTexNoise'); n3.inputs['Scale'].default_value=1; n3.inputs['Detail'].default_value=3
    L.new(mp((6,900,900)).outputs[0],n3.inputs['Vector'])
    n4=N.new('ShaderNodeTexNoise'); n4.inputs['Scale'].default_value=1; n4.inputs['Detail'].default_value=6; n4.inputs['Roughness'].default_value=0.7
    L.new(mp((70,11000,11000)).outputs[0],n4.inputs['Vector'])
    cr=N.new('ShaderNodeValToRGB'); e=cr.color_ramp.elements
    e[0].position=0.25; e[0].color=(0.19,0.135,0.09,1); e[1].position=0.78; e[1].color=(0.40,0.31,0.22,1)
    L.new(n1.outputs['Fac'],cr.inputs[0])
    m1=N.new('ShaderNodeMix'); m1.data_type='RGBA'; m1.blend_type='MULTIPLY'; m1.inputs[7].default_value=(0.74,0.68,0.62,1)
    wr=N.new('ShaderNodeValToRGB'); wr.color_ramp.elements[0].position=0.70; wr.color_ramp.elements[1].position=0.98
    L.new(wv.outputs['Fac'],wr.inputs[0]); L.new(wr.outputs['Color'],m1.inputs[0]); L.new(cr.outputs['Color'],m1.inputs[6])
    m2=N.new('ShaderNodeMix'); m2.data_type='RGBA'; m2.blend_type='MULTIPLY'; m2.inputs[0].default_value=0.5
    fr=N.new('ShaderNodeValToRGB'); fr.color_ramp.elements[0].color=(0.6,0.6,0.6,1); fr.color_ramp.elements[0].position=0.3
    L.new(n3.outputs['Fac'],fr.inputs[0]); L.new(m1.outputs[2],m2.inputs[6]); L.new(fr.outputs['Color'],m2.inputs[7])
    m5=N.new('ShaderNodeMix'); m5.data_type='RGBA'; m5.blend_type='MULTIPLY'; m5.inputs[0].default_value=0.45
    f4=N.new('ShaderNodeValToRGB'); f4.color_ramp.elements[0].color=(0.62,0.6,0.58,1); f4.color_ramp.elements[0].position=0.25; f4.color_ramp.elements[1].color=(1.18,1.18,1.18,1)
    L.new(n4.outputs['Fac'],f4.inputs[0]); L.new(m2.outputs[2],m5.inputs[6]); L.new(f4.outputs['Color'],m5.inputs[7])
    hs=N.new('ShaderNodeHueSaturation'); mr=N.new('ShaderNodeMapRange'); mr.inputs[3].default_value=0.8; mr.inputs[4].default_value=1.2
    L.new(oi.outputs['Random'],mr.inputs[0]); L.new(mr.outputs[0],hs.inputs['Value']); L.new(m5.outputs[2],hs.inputs['Color'])
    L.new(hs.outputs['Color'],b.inputs['Base Color']); b.inputs['Roughness'].default_value=0.72
    bp=N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=0.35; bp.inputs['Distance'].default_value=0.0015
    ad0=N.new('ShaderNodeMath'); ad0.operation='ADD'; L.new(n3.outputs['Fac'],ad0.inputs[0]); L.new(wv.outputs['Fac'],ad0.inputs[1])
    ad=N.new('ShaderNodeMath'); ad.operation='MULTIPLY_ADD'; L.new(n4.outputs['Fac'],ad.inputs[0]); ad.inputs[1].default_value=0.08; L.new(ad0.outputs[0],ad.inputs[2])
    L.new(ad.outputs[0],bp.inputs['Height']); L.new(bp.outputs[0],b.inputs['Normal'])
    return m

GROUND_GAIN=[1.0,1.0,1.0]
def ground_material():
    m=bpy.data.materials.new('ground'); m.use_nodes=True; nt=m.node_tree; N=nt.nodes; L=nt.links
    b=N['Principled BSDF']; tc=N.new('ShaderNodeTexCoord')
    mp=N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(0.01,0.01,1); mp.inputs['Location'].default_value=(0.5,0.5,0)
    L.new(tc.outputs['Object'],mp.inputs[0])
    im=N.new('ShaderNodeTexImage'); im.image=bpy.data.images.load('/home/claude/oom/recenter/ground_100m.png'); im.interpolation='Cubic'; im.extension='EXTEND'
    L.new(mp.outputs[0],im.inputs[0])
    gn=N.new('ShaderNodeMix'); gn.data_type='RGBA'; gn.blend_type='MULTIPLY'; gn.inputs[0].default_value=1.0; gn.name='GAIN'
    gn.inputs[7].default_value=(*GROUND_GAIN,1); L.new(im.outputs['Color'],gn.inputs[6])
    def noise(scale,detail=5,rough=0.6):
        n=N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=scale; n.inputs['Detail'].default_value=detail; n.inputs['Roughness'].default_value=rough
        L.new(tc.outputs['Object'],n.inputs['Vector']); return n
    med=noise(4.0,5); fine=noise(260,3)
    vo=N.new('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value=95; L.new(tc.outputs['Object'],vo.inputs['Vector'])
    vr=N.new('ShaderNodeValToRGB'); ve=vr.color_ramp.elements; ve[0].position=0.0; ve[0].color=(0.72,0.72,0.72,1); ve[1].position=1.0; ve[1].color=(1.22,1.2,1.17,1)
    sep=N.new('ShaderNodeSeparateColor'); L.new(vo.outputs['Color'],sep.inputs[0]); L.new(sep.outputs[0],vr.inputs[0])
    m2=N.new('ShaderNodeMix'); m2.data_type='RGBA'; m2.blend_type='MULTIPLY'; m2.inputs[0].default_value=0.6
    L.new(gn.outputs[2],m2.inputs[6]); L.new(vr.outputs['Color'],m2.inputs[7])
    m3=N.new('ShaderNodeMix'); m3.data_type='RGBA'; m3.blend_type='MULTIPLY'; m3.inputs[0].default_value=0.5
    fr=N.new('ShaderNodeValToRGB'); fr.color_ramp.elements[0].color=(0.72,0.72,0.72,1); fr.color_ramp.elements[1].color=(1.25,1.25,1.25,1)
    L.new(fine.outputs['Fac'],fr.inputs[0]); L.new(m2.outputs[2],m3.inputs[6]); L.new(fr.outputs['Color'],m3.inputs[7])
    m4=N.new('ShaderNodeMix'); m4.data_type='RGBA'; m4.blend_type='MULTIPLY'; m4.inputs[0].default_value=0.35
    mr=N.new('ShaderNodeValToRGB'); mr.color_ramp.elements[0].color=(0.8,0.8,0.8,1); mr.color_ramp.elements[1].color=(1.2,1.2,1.2,1)
    L.new(med.outputs['Fac'],mr.inputs[0]); L.new(m3.outputs[2],m4.inputs[6]); L.new(mr.outputs['Color'],m4.inputs[7])
    L.new(m4.outputs[2],b.inputs['Base Color']); b.inputs['Roughness'].default_value=0.92
    bp=N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=0.6; bp.inputs['Distance'].default_value=0.004
    ad=N.new('ShaderNodeMath'); ad.operation='ADD'; L.new(vo.outputs['Distance'],ad.inputs[0]); L.new(fine.outputs['Fac'],ad.inputs[1])
    L.new(ad.outputs[0],bp.inputs['Height']); L.new(bp.outputs[0],b.inputs['Normal'])
    return m

def picnic_table(name, wood, metal):
    T=link(bpy.data.objects.new(name,None))
    pw,pt,pl,gap=0.140,0.038,1.83,0.008
    for i in range(5):
        y=(i-2)*(pw+gap)
        box(f'{name}_top{i}',(pl+random.uniform(-0.004,0.004),pw,pt),(random.uniform(-0.004,0.004),y,TOP-pt/2-random.uniform(0,0.0015)),(0,0,random.uniform(-0.002,0.002)),wood,0.004,T)
    bz=0.44
    for sgn in (-1,1):
        for j in range(2):
            y=sgn*(0.596+j*(pw+gap))
            box(f'{name}_bench{sgn}{j}',(pl,pw,pt),(random.uniform(-0.004,0.004),y,bz-pt/2),(0,0,random.uniform(-0.002,0.002)),wood,0.004,T)
    for sx in (-0.62,0.62):
        box(f'{name}_cleat',(0.038,0.72,0.09),(sx,0,TOP-pt-0.045),(0,0,0),wood,0.003,T)
        box(f'{name}_bsup',(0.038,1.56,0.09),(sx+0.04*(1 if sx>0 else -1),0,bz-pt-0.045),(0,0,0),wood,0.003,T)
        for sgn in (-1,1):
            # leg from (y=0.30,z=0.71) to (y=0.62,z=0)
            y0,z0,y1,z1=sgn*0.285,TOP-pt-0.075,sgn*0.60,0.03
            ln=math.hypot(y1-y0,z1-z0); ang=math.atan2(z1-z0,y1-y0)
            box(f'{name}_leg',(0.038,ln,0.09),(sx,(y0+y1)/2,(z0+z1)/2),(ang,0,0),wood,0.003,T)
        # bolt heads on top planks and benches
        for i in range(5):
            for dy in (-0.035,0.035):
                c=bpy.data.meshes.new('bolt'); bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=12,radius1=0.0055,radius2=0.0055,depth=0.002); bm.to_mesh(c); bm.free()
                o=link(bpy.data.objects.new('bolt',c)); o.location=(sx,(i-2)*(pw+gap)+dy,TOP+0.0002); o.parent=T; c.materials.append(metal)
    return T

def card_mesh():
    w,h,r,t=0.0635,0.0889,0.0032,0.0003
    bm=bmesh.new(); pts=[]
    for cx,cy,a0 in ((w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)):
        for i in range(6):
            a=math.radians(a0+i*18); pts.append((cx+r*math.cos(a),cy+r*math.sin(a),0))
    vs=[bm.verts.new(p) for p in pts]; f=bm.faces.new(vs)
    ret=bmesh.ops.extrude_face_region(bm,geom=[f]); 
    for v in [g for g in ret['geom'] if isinstance(g,bmesh.types.BMVert)]: v.co.z+=t
    uv=bm.loops.layers.uv.new('UVMap')
    for f in bm.faces:
        for l in f.loops: l[uv].uv=(l.vert.co.x/w+0.5,l.vert.co.y/h+0.5)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    me=bpy.data.meshes.new('card'); bm.to_mesh(me); bm.free(); return me
_cm={}
def card_mat(name):
    if name in _cm: return _cm[name]
    m=bpy.data.materials.new('card_'+name); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']
    t=nt.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(f'/home/claude/oom/cards/{name}.png')
    nt.links.new(t.outputs['Color'],b.inputs['Base Color']); b.inputs['Roughness'].default_value=0.35
    try: b.inputs['Coat Weight'].default_value=0.4; b.inputs['Coat Roughness'].default_value=0.2
    except Exception: pass
    _cm[name]=m; return m
_cmesh=None
def card(name, x, y, z, rotz, parent, tilt=(0,0)):
    global _cmesh
    if _cmesh is None: _cmesh=card_mesh()
    me=_cmesh.copy(); me.materials.append(card_mat(name))
    o=link(bpy.data.objects.new('card',me)); o.location=(x,y,z); o.rotation_euler=(tilt[0],tilt[1],math.radians(rotz)); o.parent=parent
    return o
def stack(n, x, y, rotz, parent, face='back', jitter=1.2, names=None, spread=0.0015):
    z=TOP+0.0002
    for i in range(n):
        nm=(names[i] if names else face)
        card(nm, x+random.gauss(0,spread), y+random.gauss(0,spread), z, rotz+random.gauss(0,jitter), parent); z+=0.00032
    return z

def backpack(name,col,loc,rotz):
    me=bpy.data.meshes.new(name); bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1.0)
    for v in bm.verts: v.co=Vector((v.co.x*0.30,v.co.y*0.44,v.co.z*0.17))
    bm.to_mesh(me); bm.free(); o=link(bpy.data.objects.new(name,me)); o.location=loc; o.rotation_euler=(0.05,0.03,math.radians(rotz))
    b=o.modifiers.new('b','BEVEL'); b.width=0.06; b.segments=4
    s=o.modifiers.new('s','SUBSURF'); s.levels=2; s.render_levels=2
    tx=bpy.data.textures.new(name,'CLOUDS'); tx.noise_scale=0.12
    d=o.modifiers.new('d','DISPLACE'); d.texture=tx; d.strength=0.03
    for p in me.polygons: p.use_smooth=True
    mt=person.cloth_material(name+'m',col,700,0.8); mt.node_tree.nodes['Principled BSDF'].inputs['Sheen Weight'].default_value=0.05; me.materials.append(mt)
    p=box(name+'_pocket',(0.22,0.20,0.05),(0,-0.07,0.09),(0,0,0),mt,0.02,o)
    s2=p.modifiers.new('s','SUBSURF'); s2.levels=2; s2.render_levels=2
    box(name+'_strap',(0.05,0.30,0.012),(0.09,0.30,-0.06),(0,0,0.25),hum.mat(name+'st',(0.03,0.03,0.03),0.8),0.004,o)
    box(name+'_strap2',(0.05,0.28,0.012),(-0.10,0.29,-0.06),(0,0,-0.3),hum.mat(name+'st2',(0.03,0.03,0.03),0.8),0.004,o)
    return o

def grain(T):
    from mathutils import noise
    R=2.25e-4
    me=bpy.data.meshes.new('grain'); bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=6,radius=1.0)
    for v in bm.verts:
        d=v.co.normalized()
        f=1.0+0.22*noise.noise(d*1.3+Vector((3.1,1.7,0.4)))+0.10*noise.noise(d*3.1+Vector((7.0,2.0,5.0)))
        # a few flat fracture faces
        for nrm,cut in ((Vector((0.55,0.3,0.78)).normalized(),0.80),(Vector((-0.7,0.5,0.5)).normalized(),0.86),(Vector((0.1,-0.85,0.5)).normalized(),0.84)):
            t=d.dot(nrm)
            if t>0 and f*t>cut: f=cut/t
        v.co=Vector((d.x*f*1.18,d.y*f*0.92,d.z*f*0.72))*R
    zmin=min(v.co.z for v in bm.verts)
    for v in bm.verts: v.co.z+= -zmin*0.96
    for f in bm.faces: f.smooth=True
    bm.to_mesh(me); bm.free(); o=link(bpy.data.objects.new('grain',me)); o.location=(0,0,TOP); o.rotation_euler=(0,0,0.6); o.parent=T
    m=bpy.data.materials.new('quartzgrain'); m.use_nodes=True; nt=m.node_tree; N=nt.nodes; L=nt.links; b=N['Principled BSDF']
    tc=N.new('ShaderNodeTexCoord')
    n1=N.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value=6000; n1.inputs['Detail'].default_value=3; L.new(tc.outputs['Object'],n1.inputs['Vector'])
    cr=N.new('ShaderNodeValToRGB'); e=cr.color_ramp.elements; e[0].position=0.42; e[0].color=(0.80,0.56,0.30,1); e[1].position=0.62; e[1].color=(0.95,0.93,0.88,1)
    L.new(n1.outputs['Fac'],cr.inputs[0]); L.new(cr.outputs['Color'],b.inputs['Base Color'])
    b.inputs['Transmission Weight'].default_value=0.55; b.inputs['Roughness'].default_value=0.34; b.inputs['IOR'].default_value=1.544
    b.inputs['Subsurface Weight'].default_value=0.0
    n2=N.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value=60000; n2.inputs['Detail'].default_value=8; n2.inputs['Roughness'].default_value=0.7; L.new(tc.outputs['Object'],n2.inputs['Vector'])
    vo=N.new('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value=45000; L.new(tc.outputs['Object'],vo.inputs['Vector'])
    ad=N.new('ShaderNodeMath'); ad.operation='ADD'; L.new(n2.outputs['Fac'],ad.inputs[0]); L.new(vo.outputs['Distance'],ad.inputs[1])
    bp=N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=0.55; bp.inputs['Distance'].default_value=6e-6
    L.new(ad.outputs[0],bp.inputs['Height']); L.new(bp.outputs[0],b.inputs['Normal'])
    me.materials.append(m); return o

def build():
    hum.init()
    wood=wood_material(); metal=hum.mat('metal',(0.16,0.16,0.165),0.6,Metallic=1.0)
    # ground
    bpy.ops.mesh.primitive_plane_add(size=120,location=(0,0,0)); g=bpy.context.object; g.name='ground'; g.data.materials.append(ground_material())
    T=picnic_table('T',wood,metal)
    T2=picnic_table('T2',wood,metal); T2.location=(-3.3,2.9,0); T2.rotation_euler=(0,0,math.radians(68))
    # pebbles
    me=bpy.data.meshes.new('pebbles'); bm=bmesh.new()
    for i in range(900):
        r=random.uniform(0.004,0.016); x=random.uniform(-7,7); y=random.uniform(-7,7)
        ret=bmesh.ops.create_icosphere(bm,subdivisions=1,radius=r,matrix=Matrix.Translation((x,y,r*0.3))@Matrix.Rotation(random.uniform(0,6),4,'Z')@Matrix.Diagonal((1,random.uniform(0.6,1),0.5,1)))
    bm.to_mesh(me); bm.free(); pb=link(bpy.data.objects.new('pebbles',me))
    for p in me.polygons: p.use_smooth=True
    pm=bpy.data.materials.new('peb'); pm.use_nodes=True; nb=pm.node_tree.nodes['Principled BSDF']; nn=pm.node_tree.nodes.new('ShaderNodeTexNoise'); nn.inputs['Scale'].default_value=3
    rr=pm.node_tree.nodes.new('ShaderNodeValToRGB'); rr.color_ramp.elements[0].color=(0.22,0.2,0.18,1); rr.color_ramp.elements[1].color=(0.6,0.55,0.48,1)
    pm.node_tree.links.new(nn.outputs['Fac'],rr.inputs[0]); pm.node_tree.links.new(rr.outputs['Color'],nb.inputs['Base Color']); nb.inputs['Roughness'].default_value=0.9
    me.materials.append(pm)
    lm=bpy.data.meshes.new('leaves'); bm=bmesh.new()
    for i in range(170):
        x=random.uniform(-7,7); y=random.uniform(-7,7); ln=random.uniform(0.03,0.07)
        M=Matrix.Translation((x,y,0.004+random.uniform(0,0.004)))@Matrix.Rotation(random.uniform(0,6.28),4,'Z')@Matrix.Rotation(random.uniform(-0.2,0.2),4,'X')@Matrix.Diagonal((ln,ln*random.uniform(0.35,0.6),1,1))
        bmesh.ops.create_circle(bm,cap_ends=True,segments=10,radius=0.5,matrix=M)
    for i in range(60):
        x=random.uniform(-7,7); y=random.uniform(-7,7)
        M=Matrix.Translation((x,y,0.004))@Matrix.Rotation(random.uniform(0,6.28),4,'Z')@Matrix.Diagonal((random.uniform(0.06,0.22),0.004,0.004,1))
        bmesh.ops.create_cube(bm,size=1,matrix=M)
    bm.to_mesh(lm); bm.free(); lo=link(bpy.data.objects.new('leaves',lm))
    lmat=bpy.data.materials.new('leaf'); lmat.use_nodes=True; lb=lmat.node_tree.nodes['Principled BSDF']; ln_=lmat.node_tree.nodes.new('ShaderNodeTexNoise'); ln_.inputs['Scale'].default_value=1.7
    lr=lmat.node_tree.nodes.new('ShaderNodeValToRGB'); le=lr.color_ramp.elements; le[0].position=0.35; le[0].color=(0.20,0.12,0.05,1); le[1].position=0.65; le[1].color=(0.16,0.22,0.06,1)
    lmat.node_tree.links.new(ln_.outputs['Fac'],lr.inputs[0]); lmat.node_tree.links.new(lr.outputs['Color'],lb.inputs['Base Color']); lb.inputs['Roughness'].default_value=0.7
    lm.materials.append(lmat)
    # cards
    faces=[f'{r}{s}' for s in 'SHDC' for r in range(1,14)]; random.shuffle(faces)
    PX,PY=0.115,-0.02
    z=TOP+0.0002
    for i in range(11):
        card(faces.pop(), PX+random.gauss(0,0.012), PY+random.gauss(0,0.012), z, random.uniform(-40,40)+(90 if i%3==0 else 0), T); z+=0.00035
    stack(22,-0.135,-0.105,14,T,jitter=0.6,spread=0.0006)
    card(faces.pop(),-0.058,0.052,TOP+0.0002,-28,T)          # stray card whose corner sits beside the centre
    # sand grains on the table (centre grain at the origin)
    sg=bpy.data.meshes.new('sand'); bm=bmesh.new()
    for i in range(160):
        r=random.uniform(0.00015,0.00045); x=random.gauss(0,0.16); y=random.gauss(0,0.12)
        if math.hypot(x,y)<0.004: continue
        bmesh.ops.create_icosphere(bm,subdivisions=1,radius=r,matrix=Matrix.Translation((x,y,TOP+r*0.8)))
    bm.to_mesh(sg); bm.free(); so=link(bpy.data.objects.new('sand',sg)); so.parent=T
    sm=hum.mat('quartz',(0.80,0.74,0.62),0.25); sm.node_tree.nodes['Principled BSDF'].inputs['Transmission Weight'].default_value=0.5; sg.materials.append(sm)
    grain(T)
    # props
    bot=bpy.data.meshes.new('bottle'); bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=32,radius1=0.034,radius2=0.034,depth=0.19,matrix=Matrix.Translation((0,0,0.095)))
    bm.to_mesh(bot); bm.free(); bo=link(bpy.data.objects.new('bottle',bot)); bo.location=(0.70,-0.09,TOP); bo.parent=T
    bmat=hum.mat('bottle',(0.10,0.42,0.55),0.25,Metallic=0.0); bot.materials.append(bmat)
    bv=bo.modifiers.new('b','BEVEL'); bv.width=0.006; bv.segments=3
    for p in bot.polygons: p.use_smooth=True
    cap=bpy.data.meshes.new('cap'); bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=24,radius1=0.019,radius2=0.019,depth=0.03,matrix=Matrix.Translation((0,0,0.205)))
    bm.to_mesh(cap); bm.free(); co=link(bpy.data.objects.new('cap',cap)); co.parent=bo; cap.materials.append(hum.mat('cap',(0.05,0.05,0.06),0.4))
    ph=box('phone',(0.072,0.150,0.008),(-0.66,-0.17,TOP+0.004),(0,0,0.5),hum.mat('phone',(0.01,0.01,0.012),0.12),0.004,T)
    backpack('bp1',(0.03,0.03,0.035),(-1.15,1.05,0.085),35); backpack('bp2',(0.30,0.04,0.06),(0.25,-1.32,0.085),-70); backpack('bp3',(0.05,0.10,0.28),(1.25,-0.95,0.085),15)
    # people
    CM=person.cloth_material
    P=[
     dict(name='A',pos=(-0.39,0.665),face=0, kw=dict(gender=0.85,age=0.43,weight=0.5,muscle=0.5,height=0.55,race=(0.05,0.15,0.8),skin=(0.50,0.30,0.21),hair_col=(0.10,0.055,0.03)),
          top=(0.45,0.05,0.05),bot=(0.42,0.36,0.26),hair='short'),
     dict(name='B',pos=(0.60,0.66),face=0, kw=dict(gender=0.12,age=0.42,weight=0.45,muscle=0.4,height=0.45,race=(0.85,0.05,0.1),skin=(0.17,0.09,0.055),hair_col=(0.012,0.010,0.009)),
          top=(0.50,0.50,0.52),bot=(0.10,0.16,0.30),hair='bun'),
     dict(name='C',pos=(-0.58,-0.665),face=180, kw=dict(gender=0.9,age=0.42,weight=0.55,muscle=0.45,height=0.5,race=(0.05,0.85,0.1),skin=(0.47,0.31,0.20),hair_col=(0.013,0.011,0.010)),
          top=(0.07,0.22,0.12),bot=(0.03,0.03,0.035),hair='short'),
     dict(name='D',pos=(0.42,-0.66),face=180, kw=dict(gender=0.1,age=0.42,weight=0.45,muscle=0.4,height=0.5,race=(0.05,0.1,0.85),skin=(0.56,0.36,0.27),hair_col=(0.30,0.19,0.09)),
          top=(0.75,0.52,0.08),bot=(0.12,0.20,0.36),hair='long'),
    ]
    rigs={}
    for p in P:
        hl={'short':1.555,'bun':1.535,'long':1.33}[p['hair']]
        rig,parts,k=person.make_person(p['name'],hair_len=hl,hair_style=p['hair'],top_mat=CM(p['name']+'top',p['top']),bottom_mat=CM(p['name']+'bot',p['bot'],1200),shoe_mat=hum.mat(p['name']+'shoe',(0.75,0.75,0.75),0.6),**p['kw'])
        rig.parent=T; rig.rotation_euler=(0,0,math.radians(p['face']))
        hip=person.H(rig,'upperleg01.L').z
        rig.location=(p['pos'][0],p['pos'][1],0.525-hip); person.upd()
        rigs[p['name']]=(rig,parts,k,p)
    def loc(rig,pt): return rig.matrix_local.inverted()@Vector(pt)
    def dr(rig,v): return rig.matrix_local.inverted().to_3x3()@Vector(v)
    Wz=TOP+0.027
    # every student holds a fan of cards up in front of the chest, clear of the table top
    def fan(xp, side, ncards, yoff=0.47, zoff=0.15):
        n=Vector((0,side*0.6,0.8)); u=Vector((0,-side*0.8,0.6)); w=u.cross(n)
        pivot=Vector((xp,side*yoff,TOP+zoff)); R=Matrix((w,u,n)).transposed().to_4x4()
        for i in range(ncards):
            a=(i-(ncards-1)/2)*math.radians(11)
            o=card(faces.pop(),0,0,0,0,T)
            o.matrix_basis=Matrix.Translation(pivot)@R@Matrix.Rotation(a,4,'Z')@Matrix.Translation((0,0.0889*0.47,i*0.0005))
        return pivot,u,n
    def reset_arm(rig, hand):
        for pb in rig.pose.bones:
            if pb.name.endswith('.'+hand) and pb.name.split('.')[0].rstrip('0123456789-').rstrip('0123456789') in ('upperarm','lowerarm','wrist','finger'):
                pb.matrix_basis=Matrix.Identity(4)
        person.upd()
    def through(nm, rig, hand, cards_):
        """number of hand skin points that sit inside or in front of any of this student's held cards"""
        dg=bpy.context.evaluated_depsgraph_get(); body=bpy.data.objects[nm+'_body']; ev=body.evaluated_get(dg); me=ev.to_mesh()
        wp=rig.matrix_world@rig.pose.bones['wrist.'+hand].head
        pts=[ev.matrix_world@v.co for v in me.vertices]; pts=[p for p in pts if (p-wp).length<0.21]
        ev.to_mesh_clear(); bad=0
        inv=[c.matrix_world.inverted() for c in cards_]
        for p in pts:
            for m in inv:
                q=m@p
                if abs(q.x)<0.0318 and abs(q.y)<0.0445 and q.z>-0.0015: bad+=1; break
        return bad
    report={}
    def hold(nm, xp, side, ncards, lean, head, turn=0, twist=0, hs=1.0):
        rig=rigs[nm][0]; person.sit(rig,1,lean=lean,neck=6,head=head,twist=twist,head_turn=turn)
        before=set(o.name for o in bpy.data.objects)
        pivot,u,n=fan(xp,side,ncards)
        mine=[o for o in bpy.data.objects if o.name not in before]
        for hand,sg in (('L',side),('R',-side)):
            ex=Vector((sg,0,0)); fd=(-ex*0.85+u*0.45); elbow=(xp+sg*0.36,side*0.66,TOP-0.02)
            for back in (0.030,0.040,0.050,0.060,0.075,0.090):
                reset_arm(rig,hand)
                wrist=pivot+ex*0.125-u*0.035-n*back
                person.arm(rig,hand,loc(rig,wrist),loc(rig,elbow),dr(rig,fd),dr(rig,-n),curl=(5,9,7),thumb=28,hand_scale=hs)
                bad=through(nm,rig,hand,mine)
                if bad==0: break
            report[nm+hand]=(round(back*1000),bad)
    hold('A',-0.39, 1,6,(4,4,3),14,turn=-8,hs=0.95)
    hold('B', 0.60, 1,5,(4,3,3),14,turn=10)
    hold('C',-0.58,-1,7,(4,4,3),13,turn=8,hs=0.95)
    hold('D', 0.42,-1,5,(4,3,3),14,turn=-12)
    print('HANDS behind cards (mm back, skin points through cards):',report)
    # hair bun for B
    rb=rigs['B'][0]; hb=rb.pose.bones['head']; M=rb.matrix_world@hb.matrix
    bun=bpy.data.meshes.new('bun'); bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=24,v_segments=14,radius=0.052); bm.to_mesh(bun); bm.free()
    bo2=link(bpy.data.objects.new('bun',bun)); bo2.parent=T; bo2.matrix_basis=(T.matrix_world.inverted()@M@Matrix.Translation((0,0.165,-0.055)))@Matrix.Diagonal((1,0.85,1,1))
    for p in bun.polygons: p.use_smooth=True
    bun.materials.append(bpy.data.materials['B_hair'])
    T.rotation_euler=(0,0,math.radians(-17)); person.upd()
    # the centre of the view stays on the grain: T rotates about its own origin, which is the grain
    return T

def camera(width):
    for o in [o for o in bpy.data.objects if o.type=='CAMERA']: bpy.data.objects.remove(o)
    cd=bpy.data.cameras.new('C'); c=link(bpy.data.objects.new('C',cd)); c.location=(0,0,TOP+width); c.rotation_euler=(0,0,0)
    cd.sensor_fit='HORIZONTAL'; cd.angle=2*math.atan(0.5); cd.clip_start=0.02; cd.clip_end=500
    if __import__('os').environ.get('ORTHO')=='1':
        cd.type='ORTHO'; cd.ortho_scale=width; c.location=(0,0,TOP+20)
        if width<2.0e-3:
            c.location=(0,0,TOP+0.01); cd.clip_start=1e-4; cd.clip_end=1
            pass
    bpy.context.scene.camera=c

if __name__=='__main__':
    import time
    res=int(sys.argv[1]); spp=int(sys.argv[2]); tag=sys.argv[3]; widths=[float(a) for a in sys.argv[4:]]
    build(); hum.setup_cycles(res,spp); hum.sky(strength=float(__import__('os').environ.get('SKY','0.08')))
    sc=bpy.context.scene
    try: sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'
    except Exception as e: print('vt',e)
    sc.view_settings.exposure=float(__import__('os').environ.get('EXP','0'))
    sc.cycles.max_bounces=6; sc.cycles.caustics_reflective=False; sc.cycles.caustics_refractive=False
    for w in widths:
        camera(w); t=time.time(); hum.render(f'/home/claude/oom/out/{tag}_{w:g}.png'); print('rendered',w,round(time.time()-t,1),'s')
