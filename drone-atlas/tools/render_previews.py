#!/usr/bin/env python3
"""Headless preview renders (OSMesa) of every GLB in public/models -> public/images/<id>-render.png.
The red marker sits at the nose (-Z) so orientation mistakes are obvious. Usage: PYOPENGL_PLATFORM=osmesa python3 tools/render_previews.py [--marker]"""
import os, sys, glob, numpy as np, trimesh, pyrender
from PIL import Image
marker='--marker' in sys.argv
os.makedirs('public/images',exist_ok=True)
r=pyrender.OffscreenRenderer(640,420)
for p in sorted(glob.glob('public/models/*.glb')):
    name=os.path.basename(p)[:-4]
    sc=trimesh.load(p,force='scene')
    for k,g in list(sc.geometry.items()):  # pyrender's texture upload breaks on some PyOpenGL builds -> flatten to average colour
        v=g.visual
        if getattr(v,'kind',None)=='texture':
            m=v.material; col=np.array(getattr(m,'baseColorFactor',None) if getattr(m,'baseColorFactor',None) is not None else [200,200,200,255],float)
            im=getattr(m,'baseColorTexture',None) or getattr(m,'image',None)
            if im is not None: col=np.array(list(np.asarray(im.convert('RGB')).reshape(-1,3).mean(0))+[255.0])
            g.visual=trimesh.visual.ColorVisuals(g,vertex_colors=np.tile(col.astype(np.uint8),(len(g.vertices),1)))
    lo,hi=sc.bounds; ext=hi-lo; rad=np.linalg.norm(ext)/2
    ps=pyrender.Scene.from_trimesh_scene(sc,ambient_light=[.35,.35,.4],bg_color=[.93,.95,.97,1])
    if marker:
        m=trimesh.creation.icosphere(radius=rad*.05); m.apply_translation([0,0,lo[2]-rad*.1]); m.visual.face_colors=[255,0,0,255]
        ps.add(pyrender.Mesh.from_trimesh(m,smooth=False))
    d=np.array([.8,.6,-1.0]); d/=np.linalg.norm(d); eye=d*rad*2.5
    z=eye/np.linalg.norm(eye); x=np.cross([0,1,0],z); x/=np.linalg.norm(x); y=np.cross(z,x)
    pose=np.eye(4); pose[:3,0],pose[:3,1],pose[:3,2],pose[:3,3]=x,y,z,eye
    ps.add(pyrender.PerspectiveCamera(yfov=np.pi/4.5),pose=pose)
    for dd in ([1,1,1],[-1,.6,-.4],[.2,1,-1]):
        l=pyrender.DirectionalLight(color=[1,1,1],intensity=3.2); lp=np.eye(4); zz=np.array(dd,float); zz/=np.linalg.norm(zz)
        xx=np.cross([0,1,0],zz); xx/=np.linalg.norm(xx); lp[:3,0],lp[:3,1],lp[:3,2]=xx,np.cross(zz,xx),zz; ps.add(l,pose=lp)
    img,_=r.render(ps); Image.fromarray(img).save(f'public/images/{name}-render.png'); print('rendered',name)
