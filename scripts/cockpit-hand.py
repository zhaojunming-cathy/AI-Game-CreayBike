"""Bake the sculpted right-hand grip, mirrored at runtime.

Run offline from the project root. Tested with Python 3.9, numpy 2.0.2,
scipy 1.13.1, trimesh 4.12.2, PyMCubes 0.1.6, fast-simplification 0.1.12.
Coordinates are mm relative to the centre of a 32 mm cylindrical grip.
Positive z points towards the rider, negative x towards the brake reservoir.
"""
from pathlib import Path
import numpy as np
from scipy.interpolate import CubicSpline
from scipy.ndimage import map_coordinates, gaussian_filter
import fast_simplification
import mcubes
import trimesh

OUT = Path(__file__).resolve().parents[1]/'src/bike/cockpit-hand.bin'
pitch = 1.25
origin = np.array([-90, -55, -88])
size = np.ceil((np.array([174,142,460]) - origin) / pitch).astype(int)
field = np.full(size, 80, np.float32)

def ease(a, b, x):
    y = np.clip((x-a)/(b-a), 0, 1)
    return y*y*(3.-2.*y)

def blend(a,b,r):
    return np.minimum(a,b) - .25/r * np.maximum(r-np.abs(a-b),0)**2

def capsule(a,b,join):
    lo = np.floor((np.minimum(a[:3]-a[3:], b[:3]-b[3:])-origin-join-2)/pitch).astype(int)
    hi = np.ceil((np.maximum(a[:3]+a[3:], b[:3]+b[3:])-origin+join+2)/pitch).astype(int)
    bounds = tuple(slice(i,j) for i,j in zip(np.maximum(lo,0),np.minimum(size,hi)))
    sub = field[bounds]
    p = [v*pitch+o-t for v,o,t in zip(np.ogrid[bounds],origin,a[:3])]
    v = b[:3]-a[:3]
    metric = 1 / ((a[3:]+b[3:]) * .5)**2
    along = np.clip(sum(i*j*k for i,j,k in zip(p,v,metric))/max(1e-8,np.dot(v,v*metric)),0,1)
    d = sum(((q-dv*along)/(radius+dr*along))**2 for q,dv,radius,dr in zip(p,v,a[3:],b[3:]-a[3:]))
    sub[:] = blend(sub, (np.sqrt(d)-1)*min(a[3:].min(),b[3:].min()), join)

def loft(join,*nodes):
    nodes = [np.array([*p[:3],*(p[3:] if len(p)>4 else p[3:]*3)],np.float32) for p in nodes]
    if len(nodes)==1: nodes+=nodes
    for a,b in zip(nodes,nodes[1:]): capsule(a,b,join)

# Radius and ulna: soft taper, narrow flat wrist. Leave enough length for a rolled handlebar.
loft(3.5,(7,14,67,27,17,19),(10,14,87,28,18,21),(20,18,127,29,20,22),
     (37,24,188,34,26,25),(58,36,247,43,34,32),(75,45,303,43,34,34),(87,54,386,34,31,35))
# Flexors, brachioradialis and the ulnar styloid.
loft(7.,(-11,12,91,8,14,17),(4,19,164,14,20,28),(30,34,254,19,29,34),(58,48,323,21,26,38))
loft(6.,(29,17,86,8,9,13),(43,21,148,11,14,18),(76,27,218,9,15,27))
loft(3.,(26,22,67,8,10,11))
# Palm and the thenar / hypothenar pads sit behind the grip.
loft(5.,(6,15,69,27,17,18),(3,17,44,36,20,20),(0,21,25,39,17,13),(0,27,4,40,11,11))
loft(6.,(-10,12,58,19,16,18),(-23,5,33,17,16,15),(-34,1,28,13,14,13))
loft(4.,(19,10,51,17,13,18),(28,3,26,14,13,12),(31,-4,17,10,12,8))
# Metacarpals: staggered knuckles and a dorsal fan of extensor tendons.
for x,y,z,r in [(-29,29,1,11.6),(-9,31,-1,11.3),(11,29,2,10.9),(30,25,7,9.7)]:
    loft(4., (x*.52+5,23,55,r*.98,10,13),(x,y,z,r,r,r+2.7))
    loft(3.,(x*.37+6,28.7,68,4,4,8),(x*.79+2,y*.35+25,28,4,3.6,7),(x,y+6,z,6.5,5.8,7.4))
# One-finger brake posture. In the game the distal phalanges follow the lever.
loft(2.,(-30,29,1,10.8),(-34,14,-28,10.1),(-36,-4,-44,9.5),(-39,-23,-46,8.8))
# The other fingers wrap around the bar. Keep the grooves between phalanges distinct.
for x,y,z,w in [(-9,30,-1,9.7),(11,28,2,9.4),(30,25,7,8.2)]:
    reach = 1.0 if x<20 else .90
    loft(1.2,(x,y,z,w),(x-2,13,-23*reach,w*.98),(x-2,-10,-24*reach,w*.9),(x-1,-23,-8*reach,w*.87))
    loft(1.,(x-2,12,-23*reach,w*1.03))
    loft(1.,(x-2,-10,-24*reach,w*.94))
# Thumb opposes the rest of the fingers beneath the grip.
loft(3.,(-28,7,31,14),(-43,-5,25,12.4),(-46,-18,12,11.6),(-38,-25,-11,10))
# Smooth small seams, then subtract the hard rubber sleeve so no palm tissue is embedded in it.
field = gaussian_filter(field,sigma=1.08)
_,Y,Z = np.ogrid[tuple(slice(0, i) for i in size)]
dist_grip = np.hypot(Y*pitch+origin[1], Z*pitch+origin[2])
field[:] = -blend(-field, dist_grip-15.85, 1.4)
vertices,faces = mcubes.marching_cubes(field,0.)
mesh = trimesh.Trimesh(vertices*pitch+origin, faces)
if mesh.volume<0: mesh.invert()
trimesh.smoothing.filter_taubin(mesh,lamb=.48,nu=.49,iterations=8)
v,f = fast_simplification.simplify(np.asarray(mesh.vertices).copy(), np.asarray(mesh.faces,dtype=np.int32).copy(),
                                   target_count=11200,agg=6)
mesh = trimesh.Trimesh(v,f)
trimesh.smoothing.filter_taubin(mesh,lamb=.45,nu=.46,iterations=4)
p = np.array(mesh.vertices)
x,y,z = p.T
n = np.array(mesh.vertex_normals)
top = ease(.1,.8,n[:,1])
def ridge(zs,xs,w,strength):
    q = CubicSpline(zs,xs,bc_type='natural')(z)
    return top * ease(zs[0],zs[0]+10,z)*ease(zs[-1],zs[-1]-15,z)*np.exp(-.5*((x-q)/w)**2)*strength
veins=(
   ridge([6,23,53,64,103,133,175,191,230,250],[-23,-11,-9,-11,-5,0,19,22,42,56],1.7,.59)+
   ridge([1,28,41,57,81,121,150,182],[13,23,20,17,20,20,16,19],1.9,.73)+
   ridge([15,33,46,56,79],[30,28,29,24,20],1.48,.4)+
   ridge([18,25,33,45,60],[-15,-8,5,11,17],1.44,.3)+
   ridge([95,129,151,170,205,240],[37,32,35,43,43,51],1.84,.62))
knuckles = np.zeros(len(z))
for xp,zp in [(-30,-3),(-10,-5),(11,-1),(29,6)]:
    knuckles += np.exp(-((x-xp)/10)**2-((z-zp)/12)**2)*top
wrinkles = np.zeros(len(z))
for zp in (61,67,76):
    wrinkles += top * np.exp(-((z-zp+.008*(x-7)**2)/1.4)**2) * np.exp(-((x-7)/19)**2)
# Millimetric asymmetry; tiny pores and freckles are added by the material.
p += n*(veins*1.78 + knuckles*1.27 - wrinkles*.65 + .12*np.sin(x*2.15+z*.46))[:,None]
# Bake local occlusion against adjacent skin and grip, preserving the moving key light.
B = np.cross(n,[0.,.01,1.])
B /= np.maximum(np.linalg.norm(B,axis=1,keepdims=True),1e-8)
T = np.cross(n,B)
cavity = np.zeros(len(x))
for samples,rr,h,w in [(7,5,2.4,.32),(9,11,5.5,.34),(12,26,14,.32)]:
    for theta in np.arange(samples)*(2*np.pi/samples):
        q = p+n*h+(np.cos(theta)*B+np.sin(theta)*T)*rr
        d = map_coordinates(field,((q-origin)/pitch).T,order=1,mode='constant',cval=70.)
        d = np.minimum(d, np.hypot(q[:,1],q[:,2])-16)
        cavity += np.clip((h*.54-d)/(h*1.05),0,1)*w/samples
ao = np.clip(1.-1.08*cavity-.11*wrinkles-.27*ease(31,16,np.hypot(y,z)),.33,1.)
# Broad local visibility. The shader retains normal-dependent direct illumination,
# while these weights deepen the shadow of a neighbouring finger or forearm.
visibility=[]
for side in (1,-1):
    shadow=np.zeros(len(x))
    for rx,ry in [(0,0),(-.16,-.08),(.08,.16),(-.04,.14),(.13,-.03)]:
        sun=np.array([.82*side-.084+rx,.39+ry,-.55-.115*side])
        sun/=np.linalg.norm(sun)
        occ=np.zeros(len(x))
        for h in (3.,6.,9.,13.,18.,25.,34.,45.,57.,72.,96.,124.):
            q=p+n*1.55+h*sun
            d=map_coordinates(field,((q-origin)/pitch).T,order=1,mode='constant',cval=70.)
            d=np.minimum(d,np.hypot(q[:,1],q[:,2])-16.)
            occ=np.maximum(occ,ease(.7,-.75,d))
        shadow+=occ/5
    visibility.append(1.-shadow)

blush = knuckles + .52*ease(-16,-38,z) + .41*ease(5,-13,y)
color = np.tile([166.,96.,73.],(len(x),1)) + blush[:,None]*[17,-6,-6] + veins[:,None]*[-23,-5,2]
color += ease(35,5,y)[:,None]*[9,10,9]
color += (2.*np.sin(x*.28+z*.15)+3.*np.cos(x*.17-z*.11))[:,None]
color *= ao[:,None]
# Little-endian compact binary: vertex count, index count, xyz at 1/64 mm, sRGB, right/left visibility, index array.
with OUT.open('wb') as out:
    out.write(np.array([len(p),len(mesh.faces)*3],dtype='<u4').tobytes())
    out.write(np.round(p*64).astype('<i2').tobytes())
    out.write(np.clip(color,0,255).astype('u1').tobytes())
    for v in visibility: out.write(np.round(v*255).astype('u1').tobytes())
    if out.tell()%2: out.write(b'\0')
    out.write(np.array(mesh.faces,dtype='<u2').tobytes())
print('Mesh',mesh,'watertight',mesh.is_watertight,'volume mm^3',int(mesh.volume),'hand asset bytes',OUT.stat().st_size)
# Projection atlas for detail too fine to retain in a lightweight first-person mesh.
# Surface derivatives in red/green, irregular pigmentation and vascular tint in blue/alpha.
zz,xx = np.mgrid[-40:216,-56:72] + .5
def profile(zs,xs,w):
    q = CubicSpline(zs,xs,bc_type='natural')(zz)
    return ease(zs[0],zs[0]+10,zz)*ease(zs[-1],zs[-1]-13,zz)*np.exp(-.5*((xx-q)/w)**2)

# Small venous branches join near the wrist, with long raised extensor lines to the knuckles.
network=(
    profile([6,23,53,64,103,133,175,191,230],[-23,-11,-9,-11,-5,0,19,22,42],1.3)+
    profile([1,28,41,57,81,121,150,182],[13,23,20,17,20,20,16,19],1.45)+
    profile([15,33,46,56,79],[30,28,29,24,20],1.07)*.7+
    profile([18,25,33,45,60],[-15,-8,5,11,17],.95)*.62+
    profile([78,98,129,151,170,205,240],[30,37,32,35,43,43,51],1.55)*.82+
    profile([100,114,125,136,156],[-15,-12,-3,0,9],1.02)*.69)
tendons=np.zeros_like(xx)
fine=np.zeros_like(xx)
for tx,tz in [(-29,0),(-9,-3),(11,1),(30,6)]:
    tendons += profile([tz,23,50,100],[tx,.62*tx+3,.41*tx+7,.32*tx+11],3.1)
    for i in range(3):
        q = zz-tz-1.4*i-.028*(xx-tx)**2
        fine += np.exp(-.5*((xx-tx)/5.6)**2 - .5*(q/.54)**2)*.32
    for i in range(2):
        q = zz-tz+20-2.1*i+.034*(xx-tx)**2
        fine += np.exp(-.5*((xx-tx)/6.8)**2 - .5*(q/.67)**2)*.46
for i in range(4):
    q = zz-65-3.7*i+.008*(xx-8)**2+np.sin(xx*.29+i)*.56
    fine += np.exp(-.5*((xx-8)/19)**2-.5*(q/.6)**2)*.32
rng=np.random.default_rng(3711)
frost=rng.normal(0.,1.,xx.shape)
height = .48*network + .64*tendons - .19*fine + .08*gaussian_filter(frost,.56)
h_z,h_x = np.gradient(height)
pigment = 5*frost + 25*gaussian_filter(frost,2.) - fine*41
fade = ease(-53,-45,xx)*ease(69,58,xx)*ease(-38,-30,zz)*ease(213,190,zz)
atlas=np.stack([127.5-h_x*240.*fade,127.5-h_z*240.*fade,127.5+pigment*fade,191*network*fade],axis=-1)
with OUT.open('ab') as out: out.write(np.round(np.clip(atlas,0,255)).astype('u1').tobytes())
print('With detail map:',OUT.stat().st_size,'bytes')
