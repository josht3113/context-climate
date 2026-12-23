import bpy, bmesh, math, random, sys
from mathutils import Vector, Matrix
import hum
_S={}
def svc():
    if not _S:
        _S['H']=hum.dyn("mpfb.services.humanservice","HumanService")
        _S['T']=hum.dyn("mpfb.services.targetservice","TargetService")
        _S['P']=hum.dyn("mpfb.entities.objectproperties","HumanObjectProperties")
    return _S['H'],_S['T'],_S['P']

def upd(): bpy.context.view_layer.update()
def rot(rig, name, axis, deg):
    pb=rig.pose.bones[name]; M=pb.matrix.copy(); piv=M.to_translation()
    R=Matrix.Rotation(math.radians(deg),4,Vector(axis))
    pb.matrix=Matrix.Translation(piv)@R@Matrix.Translation(-piv)@M; upd()
def aim(rig, name, cur, des):
    """rotate bone about its head by the minimal rotation taking direction cur to des (armature space)"""
    pb=rig.pose.bones[name]; M=pb.matrix.copy(); piv=M.to_translation()
    q=Vector(cur).normalized().rotation_difference(Vector(des).normalized())
    pb.matrix=Matrix.Translation(piv)@q.to_matrix().to_4x4()@Matrix.Translation(-piv)@M; upd()
def frame_align(rig, name, a1,a2,b1,b2):
    """rotate bone so that orthonormal frame built from (a1,a2) maps to frame from (b1,b2)"""
    def fr(u,v):
        u=Vector(u).normalized(); w=u.cross(Vector(v)).normalized(); v2=w.cross(u)
        return Matrix((u,v2,w)).transposed()
    R=(fr(b1,b2)@fr(a1,a2).inverted()).to_4x4()
    pb=rig.pose.bones[name]; M=pb.matrix.copy(); piv=M.to_translation()
    pb.matrix=Matrix.Translation(piv)@R@Matrix.Translation(-piv)@M; upd()
def H(rig,n): return rig.pose.bones[n].head.copy()
def Tl(rig,n): return rig.pose.bones[n].tail.copy()

def dup_part(base, rig, name, keep, fatten=0.0, subsurf=1, mat=None, wrinkle=0.0):
    o=base.copy(); o.data=base.data.copy(); o.name=name
    bpy.context.scene.collection.objects.link(o)
    for m in list(o.modifiers):
        if m.type=='MASK': o.modifiers.remove(m)
    bm=bmesh.new(); bm.from_mesh(o.data)
    dl=bm.verts.layers.deform.verify()
    gi={g.name:g.index for g in o.vertex_groups}
    dead=[v for v in bm.verts if not keep(v, lambda n: gi[n] in v[dl])]
    bmesh.ops.delete(bm, geom=dead, context='VERTS')
    bm.normal_update()
    if fatten:
        for v in bm.verts: v.co+=v.normal*(fatten(v) if callable(fatten) else fatten)
    for f in bm.faces: f.smooth=True
    bm.to_mesh(o.data); bm.free()
    if subsurf:
        s=o.modifiers.new('ss','SUBSURF'); s.levels=subsurf; s.render_levels=subsurf
    if wrinkle:
        tx=bpy.data.textures.new(name+'w','CLOUDS'); tx.noise_scale=0.035; tx.noise_depth=2
        d=o.modifiers.new('wr','DISPLACE'); d.texture=tx; d.strength=wrinkle; d.mid_level=0.5; d.texture_coords='LOCAL'
    o.data.materials.clear()
    if mat: o.data.materials.append(mat)
    return o

def make_person(name, gender=0.5, age=0.42, weight=0.5, muscle=0.5, height=0.5, race=(0.33,0.33,0.34),
                skin=(0.6,0.42,0.33), hair_col=(0.05,0.035,0.025), hair_len=1.50, hair_style='short', sleeves='tee',
                top_mat=None, bottom_mat=None, shoe_mat=None, legs='shorts'):
    HS,TS,HP=svc()
    h=HS.create_human()
    for k,v in dict(gender=gender, age=age, weight=weight, muscle=muscle, height=height,
                    african=race[0], asian=race[1], caucasian=race[2]).items():
        HP.set_value(k, v, entity_reference=h)
    TS.reapply_macro_details(h)
    try: TS.bake_targets(h)
    except Exception as e: print('bake', e)
    rig=HS.add_builtin_rig(h,"default")
    h.name=name+'_body'; rig.name=name+'_rig'
    k=h.dimensions.z/1.6594
    # hair helper weights -> head
    gi={g.name:g.index for g in h.vertex_groups}
    hg=h.vertex_groups['head']
    idx=[v.index for v in h.data.vertices if any(g.group==gi['helper-hair'] for g in v.groups)]
    for vg in h.vertex_groups:
        if vg.name in rig.data.bones and vg.name!='head':
            vg.remove(idx)
    hg.add(idx,1.0,'REPLACE')
    armx=0.265*k if sleeves=='tee' else 9
    def in_top(v,has): return has('helper-tights') and v.co.z>0.93*k and abs(v.co.x)<armx and not (abs(v.co.x)>0.40*k)
    legz=0.56*k if legs=='shorts' else 0.10*k
    def in_bot(v,has): return has('helper-tights') and legz<v.co.z<1.0*k and abs(v.co.x)<0.26*k
    def in_shoe(v,has): return has('helper-tights') and v.co.z<0.105*k
    def in_hair(v,has): return has('helper-hair') and v.co.z>hair_len*k
    top=dup_part(h,rig,name+'_top',in_top,fatten=0.011,mat=top_mat,wrinkle=0.012)
    bot=dup_part(h,rig,name+'_bot',in_bot,fatten=0.012,mat=bottom_mat,wrinkle=0.008)
    shoe=dup_part(h,rig,name+'_shoe',in_shoe,fatten=0.012,mat=shoe_mat)
    hair=make_hair(h,rig,name,hair_style,hair_col,k)
    # remove covered body
    bm=bmesh.new(); bm.from_mesh(h.data)
    armx2=(armx-0.03) if sleeves=='tee' else 0.42*k
    dead=[v for v in bm.verts if ((legz+0.04)<v.co.z<1.385*k and abs(v.co.x)<armx2 and not(v.co.z<0.93*k and abs(v.co.x)>0.26*k))]
    dl=bm.verts.layers.deform.verify(); bi=gi['body']
    dead=[v for v in dead if bi in v[dl]]
    bmesh.ops.delete(bm, geom=dead, context='VERTS')
    for f in bm.faces: f.smooth=True
    bm.to_mesh(h.data); bm.free()
    # materials: skin + nails
    sm=skin_material(name,skin); nm=hum.mat(name+'_nail',tuple(min(1,c*1.12+0.05) for c in skin),0.3)
    h.data.materials.clear(); h.data.materials.append(sm); h.data.materials.append(nm)
    ni=gi['fingernails']
    for p in h.data.polygons:
        if all(any(g.group==ni for g in h.data.vertices[i].groups) for i in p.vertices): p.material_index=1
    s=h.modifiers.new('ss','SUBSURF'); s.levels=1; s.render_levels=1
    parts=[h,top,bot,shoe,hair]
    for o in parts[1:]:
        o.parent=rig
    return rig, parts, k

def make_hair(h,rig,name,style,col,k):
    o=h.copy(); o.data=h.data.copy(); o.name=name+'_hair'
    bpy.context.scene.collection.objects.link(o)
    for m in list(o.modifiers):
        if m.type=='MASK': o.modifiers.remove(m)
    gi={g.name:g.index for g in o.vertex_groups}
    bm=bmesh.new(); bm.from_mesh(o.data); dl=bm.verts.layers.deform.verify(); si=gi['scalp']
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if si not in v[dl]],context='VERTS')
    bm.normal_update()
    t={'short':0.016,'bun':0.011,'long':0.022}[style]
    cz=max(v.co.z for v in bm.verts)
    for v in bm.verts:
        f=1.0 if style!='short' else (0.55+0.45*min(1,max(0,(v.co.z-(cz-0.10*k))/(0.07*k))))
        v.co+=v.normal*t*f
    if style in('long','bun'):
        steps=4 if style=='long' else 1
        drop=0.062*k if style=='long' else 0.02*k
        edges=[e for e in bm.edges if e.is_boundary and (e.verts[0].co.y+e.verts[1].co.y)/2>-0.075*k]
        for i in range(steps):
            ret=bmesh.ops.extrude_edge_only(bm,edges=edges)
            nv=[g for g in ret['geom'] if isinstance(g,bmesh.types.BMVert)]
            for v in nv:
                r=Vector((v.co.x,v.co.y+0.045*k,0)); r=r.normalized() if r.length>1e-6 else r
                v.co.z-=drop; v.co+=r*(0.007 if i<2 else -0.004)
            edges=[g for g in ret['geom'] if isinstance(g,bmesh.types.BMEdge)]
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    for f in bm.faces: f.smooth=True
    bm.to_mesh(o.data); bm.free()
    idx=[v.index for v in o.data.vertices]
    for vg in o.vertex_groups:
        if vg.name in rig.data.bones and vg.name!='head': vg.remove(idx)
    o.vertex_groups['head'].add(idx,1.0,'REPLACE')
    s=o.modifiers.new('ss','SUBSURF'); s.levels=2; s.render_levels=2
    if style=='long':
        so=o.modifiers.new('sol','SOLIDIFY'); so.thickness=0.014; so.offset=1
    tx=bpy.data.textures.new(name+'hw','CLOUDS'); tx.noise_scale=0.02; tx.noise_depth=1
    d=o.modifiers.new('wr','DISPLACE'); d.texture=tx; d.strength=0.006; d.mid_level=0.5; d.texture_coords='LOCAL'
    o.data.materials.clear(); o.data.materials.append(hair_material(name,col,(0.0,-0.035*k,cz)))
    return o

def skin_material(name,col):
    m=bpy.data.materials.new(name+'_skin'); m.use_nodes=True; nt=m.node_tree
    b=nt.nodes['Principled BSDF']
    n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=60; n.inputs['Detail'].default_value=4
    mix=nt.nodes.new('ShaderNodeMix'); mix.data_type='RGBA'
    mix.inputs[6].default_value=(*col,1); mix.inputs[7].default_value=(col[0]*0.88,col[1]*0.80,col[2]*0.78,1)
    nt.links.new(n.outputs['Fac'],mix.inputs[0]); nt.links.new(mix.outputs[2],b.inputs['Base Color'])
    b.inputs['Roughness'].default_value=0.5
    b.inputs['Subsurface Weight'].default_value=0.25
    b.inputs['Subsurface Radius'].default_value=(1.0,0.35,0.2)
    b.inputs['Subsurface Scale'].default_value=0.006
    n2=nt.nodes.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value=900; n2.inputs['Detail'].default_value=2
    bp=nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=0.08; bp.inputs['Distance'].default_value=0.001
    nt.links.new(n2.outputs['Fac'],bp.inputs['Height']); nt.links.new(bp.outputs[0],b.inputs['Normal'])
    return m
def hair_material(name,col,crown=(0,0,1.6)):
    m=bpy.data.materials.new(name+'_hair'); m.use_nodes=True; nt=m.node_tree; N=nt.nodes; L=nt.links
    b=N['Principled BSDF']
    tc=N.new('ShaderNodeTexCoord')
    sub=N.new('ShaderNodeVectorMath'); sub.operation='SUBTRACT'; sub.inputs[1].default_value=crown
    L.new(tc.outputs['Object'],sub.inputs[0])
    flat=N.new('ShaderNodeVectorMath'); flat.operation='MULTIPLY'; flat.inputs[1].default_value=(1,1,0); L.new(sub.outputs[0],flat.inputs[0])
    nrm=N.new('ShaderNodeVectorMath'); nrm.operation='NORMALIZE'; L.new(flat.outputs[0],nrm.inputs[0])
    sc=N.new('ShaderNodeVectorMath'); sc.operation='SCALE'; sc.inputs['Scale'].default_value=55.0; L.new(nrm.outputs[0],sc.inputs[0])
    zz=N.new('ShaderNodeVectorMath'); zz.operation='MULTIPLY'; zz.inputs[1].default_value=(2.5,2.5,5); L.new(sub.outputs[0],zz.inputs[0])
    ad=N.new('ShaderNodeVectorMath'); ad.operation='ADD'; L.new(sc.outputs[0],ad.inputs[0]); L.new(zz.outputs[0],ad.inputs[1])
    n=N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=1.0; n.inputs['Detail'].default_value=4; n.inputs['Roughness'].default_value=0.65
    L.new(ad.outputs[0],n.inputs['Vector'])
    mix=N.new('ShaderNodeMix'); mix.data_type='RGBA'
    mix.inputs[6].default_value=(col[0]*0.45,col[1]*0.45,col[2]*0.45,1); mix.inputs[7].default_value=(min(1,col[0]*1.9+0.008),min(1,col[1]*1.9+0.008),min(1,col[2]*1.9+0.008),1)
    cr=N.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].position=0.3; cr.color_ramp.elements[1].position=0.7
    L.new(n.outputs['Fac'],cr.inputs[0]); L.new(cr.outputs['Color'],mix.inputs[0]); L.new(mix.outputs[2],b.inputs['Base Color'])
    b.inputs['Roughness'].default_value=0.42
    bp=N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=0.7; bp.inputs['Distance'].default_value=0.003
    L.new(n.outputs['Fac'],bp.inputs['Height']); L.new(bp.outputs[0],b.inputs['Normal'])
    return m
def cloth_material(name,col,scale=900,rough=0.85):
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree
    b=nt.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*col,1); b.inputs['Roughness'].default_value=rough
    try: b.inputs['Sheen Weight'].default_value=0.3
    except Exception: pass
    n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=scale; n.inputs['Detail'].default_value=2
    bp=nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=0.25; bp.inputs['Distance'].default_value=0.0006
    nt.links.new(n.outputs['Fac'],bp.inputs['Height']); nt.links.new(bp.outputs[0],b.inputs['Normal'])
    return m

def sit(rig, k, lean=(9,9,7), neck=8, head=14, knee_spread=7, shin=95, twist=0, head_turn=0, head_tilt=0):
    X=(1,0,0)
    for s,sg in (('L',1),('R',-1)):
        rot(rig,'upperleg01.'+s,X,-86)
        rot(rig,'upperleg01.'+s,(0,0,1),sg*knee_spread)
        rot(rig,'lowerleg01.'+s,X,shin)
    rot(rig,'spine05',X,lean[0]); rot(rig,'spine03',X,lean[1]); rot(rig,'spine01',X,lean[2])
    if twist: rot(rig,'spine03',(0,0,1),twist*0.5); rot(rig,'spine01',(0,0,1),twist*0.5)
    rot(rig,'neck01',X,neck); rot(rig,'head',X,head)
    if head_turn: rot(rig,'head',(0,0,1),head_turn)
    if head_tilt: rot(rig,'head',(0,1,0),head_tilt)

FINGER_SCALE={2:1.035,4:1.035,5:1.15}
def arm(rig, side, wrist, elbow_hint, finger_dir, palm_up=(0,0,1), curl=(20,25,20), spread=0, thumb=0, hand_scale=1.0):
    """place wrist at 'wrist' (armature space) with elbow toward elbow_hint; hand: fingers along finger_dir, back of hand toward palm_up"""
    s=side
    for f,sc in FINGER_SCALE.items():
        rig.pose.bones['finger%d-1.%s'%(f,s)].scale=(1,sc,1)
    if hand_scale!=1: rig.pose.bones['wrist.'+s].scale=(hand_scale,)*3
    upd()
    S=H(rig,'upperarm01.'+s); E0=H(rig,'lowerarm01.'+s); W0=H(rig,'wrist.'+s)
    L1=(E0-S).length; L2=(W0-E0).length
    W=Vector(wrist); d=W-S; D=d.length
    if D>L1+L2-1e-3: W=S+d.normalized()*(L1+L2-1e-3); d=W-S; D=d.length
    a=(L1*L1-L2*L2+D*D)/(2*D); hgt=math.sqrt(max(L1*L1-a*a,0))
    n=d.normalized(); hint=Vector(elbow_hint)-S; perp=(hint-n*hint.dot(n)).normalized()
    E=S+n*a+perp*hgt
    aim(rig,'upperarm01.'+s, E0-S, E-S)
    E1=H(rig,'lowerarm01.'+s); W1=H(rig,'wrist.'+s)
    aim(rig,'lowerarm01.'+s, W1-E1, W-E1)
    # hand frame
    Wp=H(rig,'wrist.'+s); i=H(rig,'finger2-1.'+s); p=H(rig,'finger5-1.'+s); mid=H(rig,'finger3-1.'+s)
    fd=(mid-Wp); nrm=(i-Wp).cross(p-Wp)
    if s=='R': nrm=-nrm
    # determine which way is back of hand: compare with nail side later; assume nrm = back
    frame_align(rig,'wrist.'+s, fd, nrm, finger_dir, palm_up)
    # finger curl about lateral axis
    i=H(rig,'finger2-1.'+s); p=H(rig,'finger5-1.'+s); lat=(p-i).normalized()
    Wp=H(rig,'wrist.'+s); mid=H(rig,'finger3-1.'+s); fd=(mid-Wp).normalized()
    back=fd.cross(lat) if s=='L' else lat.cross(fd)
    def fdir(f):
        return (Tl(rig,'finger%d-3.%s'%(f,s))-H(rig,'finger%d-1.%s'%(f,s))).normalized()
    for f in (2,3,4,5):
        for j,c in zip((1,2,3),curl):
            bn='finger%d-%d.%s'%(f,j,s)
            pb=rig.pose.bones[bn]; dirn=(pb.tail-pb.head).normalized()
            R=Matrix.Rotation(math.radians(1),3,lat)
            sg=1 if (R@dirn).dot(back)<dirn.dot(back) else -1
            rot(rig,bn,lat,sg*(c+(f-3)*1.5))
    if spread:
        # fan the fingers about the palm normal: index and pinky move away from the middle finger
        for f,w in ((2,-1.0),(3,-0.25),(4,0.5),(5,1.25)):
            bn='finger%d-1.%s'%(f,s); ref=fdir(3) if f!=3 else fdir(4)
            a0=fdir(f).angle(ref); rot(rig,bn,back,abs(w)*spread)
            if fdir(f).angle(ref)<a0 and f!=3: rot(rig,bn,back,-2*abs(w)*spread)
            if f==3 and fdir(3).angle(fdir(4))<a0: rot(rig,bn,back,-2*abs(w)*spread)
    if thumb:
        # bring the thumb up into the plane of the palm, on the index side, then open it to 'thumb' degrees from the fingers
        bn='finger1-1.'+s; pbn=rig.pose.bones[bn]
        td=lambda: (Tl(rig,'finger1-3.'+s)-H(rig,'finger1-2.'+s)).normalized()
        rad=-lat
        base=pbn.matrix_basis.copy(); best=None
        for a in range(-100,101,5):
            pbn.matrix_basis=base.copy(); upd(); rot(rig,bn,fd,a)
            t=td(); sc=-2.0*abs(t.dot(back)-0.05)+0.5*t.dot(rad)+0.3*t.dot(fd)
            if best is None or sc>best[0]: best=(sc,a)
        pbn.matrix_basis=base.copy(); upd(); rot(rig,bn,fd,best[1])
        ang=lambda: math.degrees(math.atan2(td().dot(rad),td().dot(fd)))
        a0=ang(); need=thumb-a0
        rot(rig,bn,back,need)
        if abs(ang()-thumb)>abs(a0-thumb): rot(rig,bn,back,-2*need)
    return back
