#!/usr/bin/env python3
"""Convert open-source drone meshes (ROS/Gazebo/Webots/NASA) into normalised GLBs.
Output convention: metres, +Y up, nose toward -Z, bounding box centred on the origin.
Usage: python3 tools/convert.py <SRC_DIR> <OUT_DIR>   (SRC_DIR = folder holding the sparse clones, see README)"""
import sys, os, re, warnings, numpy as np, trimesh
from trimesh.visual.material import PBRMaterial
warnings.filterwarnings('ignore')
SRC, OUT = sys.argv[1], sys.argv[2]
ROS2GL = np.array([[0,-1,0,0],[0,0,1,0],[-1,0,0,0],[0,0,0,1]], float)  # x fwd, y left, z up -> -z fwd, -x left, y up
def T(x=0,y=0,z=0):
    m=np.eye(4); m[:3,3]=[x,y,z]; return m
def rpy(x=0,y=0,z=0,r=0,p=0,w=0):
    from trimesh.transformations import euler_matrix
    m=euler_matrix(r,p,w,'sxyz'); m[:3,3]=[x,y,z]; return m
def mat(hexc, metal=.35, rough=.5):
    c=[int(hexc[i:i+2],16) for i in (1,3,5)]+[255]
    return PBRMaterial(baseColorFactor=c, metallicFactor=metal, roughnessFactor=rough)
def mesh_of(path, scale=1.0):
    s=trimesh.load(os.path.join(SRC,path), force='scene')
    parts=[g for g in s.dump() if hasattr(g,'faces')]
    m=trimesh.util.concatenate(parts); m.apply_scale(scale); return m
def paint(m, color, metal=.35, rough=.5):
    m.visual=trimesh.visual.TextureVisuals(material=mat(color,metal,rough)); return m
def decimate(m, n):
    if n and len(m.faces)>n: m=m.simplify_quadric_decimation(face_count=n)
    return m
def finish(name, meshes, ros=True):
    sc=trimesh.Scene()
    allm=[]
    for i,m in enumerate(meshes):
        m=m.copy()
        if ros: m.apply_transform(ROS2GL)
        allm.append(m)
    b=np.array([m.bounds for m in allm]); lo,hi=b[:,0].min(0),b[:,1].max(0); c=(lo+hi)/2
    for i,m in enumerate(allm):
        m.apply_translation(-c); sc.add_geometry(m, node_name=f'{name}_{i}')
    p=os.path.join(OUT,name+'.glb'); sc.export(p)
    ext=(hi-lo); print(f'{name:14} {os.path.getsize(p)/1e3:7.0f} KB  tris={sum(len(m.faces) for m in allm):6}  size(x,y,z)={np.round(ext,3)}')
R='rotors/rotors_description/meshes/'
# single-mesh ROS models (RotorS, Apache-2.0 / PX4 BSD)
for name,path,color,n in [('pelican',R+'pelican.dae','#c9ced4',40000),('firefly',R+'firefly.dae','#e6e8ec',0),('hummingbird',R+'hummingbird.dae','#d2d5da',0),
                          ('neo',R+'neo11.dae','#30353b',40000)]:
    finish(name,[paint(decimate(mesh_of(path),n),color)])
# 3DR Iris: body STL + 4 props at SDF poses
body=paint(decimate(mesh_of('px4/models/iris/meshes/iris.stl'),40000),'#f1f2f4')
cw=lambda:paint(mesh_of('px4/models/iris/meshes/iris_prop_cw.dae'),'#17191c',.1,.6); ccw=lambda:paint(mesh_of('px4/models/iris/meshes/iris_prop_ccw.dae'),'#17191c',.1,.6)
pr=[]
for (x,y,z),f in [((.13,-.22,.023),cw),((-.13,.2,.023),cw),((.13,.22,.023),ccw),((-.13,-.2,.023),ccw)]:
    p=f(); p.apply_transform(T(x,y,z)); pr.append(p)
finish('iris',[body]+pr)
# Crazyflie 2.x (Bitcraze, MIT): multi-material collada, keep its colours
s=trimesh.load(os.path.join(SRC,'cfs/meshes/collada_files/cf2_assembly_with_props.dae'),force='scene')
finish('crazyflie',[g for g in s.dump() if hasattr(g,'faces')])
# DJI Mavic 2 Pro (Webots, Apache-2.0): parts positioned from Mavic2Pro.proto
W='webots/projects/robots/dji/mavic/protos/Mavic2Pro/meshes/'
parts=[paint(mesh_of(W+'body.obj'),'#7c8187',.4,.55),paint(mesh_of(W+'body_metal_parts.obj'),'#2a2d31',.8,.35),paint(mesh_of(W+'body_lenses.obj'),'#7fb5c8',.1,.1)]
cam=T(.0412774,-.00469654,-.00405862)
for f,c in [('camera_yaw','#2a2d31'),('camera_pitch','#2a2d31'),('camera_chassis','#1b1d20'),('camera_lens','#0b0c0e')]:
    m=paint(mesh_of(W+f+'.obj'),c,.5,.3); m.apply_transform(cam); parts.append(m)
for (x,y,z),h in [((-.177179,.127453,-.0320282),'a'),((-.177179,-.127453,-.0320282),'b'),((.0548537,-.151294,-.00280468),'a'),((.0548537,.151294,-.00280468),'b')]:
    for part,c in [('helix_%s'%h,'#3a3d41'),('helix_%s_joint'%h,'#16181a'),('helix_%s_plates'%h,'#16181a')]:
        m=paint(mesh_of(W+part+'.obj'),c,.2,.5); m.apply_transform(T(x,y,z)); parts.append(m)
finish('mavic2pro',parts)
# NASA (Draco-compressed GLBs: decode and re-export uncompressed, Y-up already)
for name,path in [('ingenuity','nasa/3D Models/Ingenuity Mars Helicopter/Ingenuity Mars Helicopter.glb'),('globalhawk','nasa/3D Models/Global Hawk/Global Hawk.glb')]:
    s=trimesh.load(os.path.join(SRC,path),force='scene'); ms=[g for g in s.dump() if hasattr(g,'faces')]
    if name=='globalhawk':  # source nose points +Z; flip so the nose faces -Z like every other model
        flip=trimesh.transformations.rotation_matrix(np.pi,[0,1,0])
        for m in ms: m.apply_transform(flip)
    finish(name,ms,ros=False)

# Yuneec Typhoon H480 (PX4 Gazebo, BSD): STL parts in mm, poses from typhoon_h480.sdf.jinja
TY='px4/models/typhoon_h480/meshes/'
def ty(f,color,pose,metal=.3,rough=.55):
    m=paint(mesh_of(TY+f,0.001),color,metal,rough); m.apply_transform(pose); return m
parts=[ty('main_body_remeshed_v3.stl','#eceef1',rpy(w=3.141592)),ty('leg1_remeshed_v3.stl','#1d2024',np.eye(4)),ty('leg2_remeshed_v3.stl','#1d2024',np.eye(4))]
for yaw in (3.14159265359,-1.0471975512,-2.09439510239,2.09439510239,1.0471975512,0): parts.append(ty('prop_guard_jybhz.stl','#2b2f34',rpy(w=yaw)))
ROT=[('ccw',(.211396,.119762,.082219),0),('ccw',(-.209396,.122762,.082219),2.0943951),('cw',(-.00187896,.242705,.0822169),0),
     ('cw',(.211396,-.119762,.082219),-2.0943951),('ccw',(-.00187896,-.242705,.0822169),-2.094),('cw',(-.209396,-.122762,.082219),2.0943951)]
VP={'ccw':(-.211396,-.119762,-.082219),'cw':(.00187896,-.242705,-.0822169)}
for kind,(lx,ly,lz),yaw in ROT:
    parts.append(ty(f'prop_{kind}_assembly_remeshed_v3.stl','#15171a',rpy(lx,ly,lz,w=yaw)@rpy(*VP[kind]),.1,.6))
finish('typhoon',parts)
# PX4 standard VTOL quadplane (x8 wing, BSD): rotors/props from standard_vtol.sdf.jinja
VT='px4/models/standard_vtol/meshes/'
def vt(f,color,pose,scale,metal=.25,rough=.55):
    m=paint(mesh_of(VT+f,scale),color,metal,rough); m.apply_transform(pose); return m
wing=rpy(.53,-1.072,-.1,1.5707963268,0,3.141592)
parts=[vt('x8_wing.dae','#f4f5f7',wing,.001),vt('x8_elevon_left.dae','#e04b2f',rpy(-.105,.004,-.034,1.5707963268,0,3.141),.001),vt('x8_elevon_right.dae','#e04b2f',rpy(.281,-1.032,-.034,1.5707963268,0,3.141),.001)]
IP='px4/models/iris/meshes/iris_prop_ccw.dae'
for x,y,z in [(.35,-.35,.07),(-.35,.35,.07),(.35,.35,.07),(-.35,-.35,.07)]:
    m=paint(mesh_of(IP),'#17191c',.1,.6); m.apply_transform(rpy(x,y,z)); parts.append(m)
m=paint(mesh_of(IP,.8),'#17191c',.1,.6); m.apply_transform(rpy(-.22,0,0,0,1.57,0)@rpy(0,0,-.04)); parts.append(m)
finish('vtol',parts)
