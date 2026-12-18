"""Build dressed, skinned game avatars from pinned MakeHuman CC0 data.
Python 3.11+, numpy, Pillow. Only the optimized GLBs are needed to play.
"""
import hashlib, io, json, re, struct, urllib.request, zipfile
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/models'
OUT.mkdir(parents=True, exist_ok=True)
CACHE = Path('/tmp/pocket-city-mh')
CACHE.mkdir(exist_ok=True)
CORE = 'https://raw.githubusercontent.com/makehumancommunity/makehuman/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/'
PACK = 'https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip'
LICENSE = 'https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html'


def fetch(url, sha=None):
    p = CACHE/url.split('/')[-1]
    if not p.exists():
        with urllib.request.urlopen(url, timeout=120) as r:
            data = r.read()
        if sha and hashlib.sha256(data).hexdigest() != sha:
            raise ValueError(url)
        p.write_bytes(data)
    data = p.read_bytes()
    if sha and hashlib.sha256(data).hexdigest() != sha:
        raise ValueError(p)
    return data


pack = zipfile.ZipFile(io.BytesIO(fetch(PACK, 'b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107')))
base_url = CORE + '3dobjs/base.obj'


def obj(raw, body=False):
    xyz, uv, triangles, groups = [], [], [], {}
    group = ''
    for line in raw.decode().splitlines():
        f = line.split()
        if not f:
            continue
        if f[0] == 'g':
            group = f[1]
        if f[0] == 'v':
            xyz.append(f[1:4])
        if f[0] == 'vt':
            uv.append(f[1:3])
        if f[0] == 'f':
            ids = [tuple(int(k)-1 for k in pair.split('/')[:2]) for pair in f[1:]]
            if body and group != 'body':
                groups.setdefault(group, set()).update(i[0] for i in ids)
                continue
            for i in range(1, len(ids)-1):
                triangles.append([ids[0], ids[i], ids[i+1]])
    return np.array(xyz, float), np.array(uv, float), np.array(triangles), groups


rest, base_uv, base_faces, groups = obj(fetch(base_url,'8e761e6624b8f54536409135d1636da63b32486a90d4897f84e121d144f6fb4c'), True)


def fit(folder, v, mask):
    # MHCLO stores each garment point as a weighted sum of three body points + offset.
    stem = folder + '/' + folder.split('/')[-1]
    _, uv, faces, _ = obj(pack.read(stem+'.obj'))
    lines = pack.read(stem+'.mhclo').decode().splitlines()
    scale = np.ones(3)
    points = []
    reading = False
    for line in lines:
        f = line.split()
        if not f or f[0].startswith('#'):
            continue
        if f[0].endswith('_scale'):
            axis = 'xyz'.index(f[0][0])
            scale[axis] = abs(v[int(f[1]),axis]-v[int(f[2]),axis])/float(f[3])
        if f[0].isalpha() or not f[0][0].isdigit():
            if f[0] in ('verts','delete_verts'): reading = f[0]=='verts'
        elif reading:
            points.append(f)
    if 'delete_verts' in lines:
        for a,b in re.findall(r'(\d+)(?:\s+-\s+(\d+))?', ' '.join(lines[lines.index('delete_verts')+1:])):
            mask[int(a):int(b or a)+1] = True
    p = np.array(points, float)
    pos = v[p[:,0].astype(int)] if p.shape[1]==1 else (v[p[:,:3].astype(int)]*p[:,3:6,None]).sum(axis=1)+p[:,6:9]*scale
    return pos, uv, faces


# Bind positions in metres, facing -Z. Match the existing hip, shoulder, elbow and knee pivots.
bones = [('hips',None,[0,0,0]), ('chest',0,[0,.9,0]), ('neck',1,[0,1.5,.012])]
for side, sign in [('L',-1),('R',1)]:
    i = len(bones)
    bones.extend([('leg'+side,0,[sign*.1,.84,0]),('knee'+side,i,[sign*.1,.42,0]),
                  ('arm'+side,1,[sign*.205,1.47,0]),('elbow'+side,i+2,[sign*.205,1.17,0])])


def ramp(a,b,x):
    k = np.clip((x-a)/(b-a),0,1)
    return k*k*(3-2*k)


def rig(pos, v, floor):
    def joint(name):
        return v[list(groups['joint-l-'+name])].mean(axis=0)
    hip,knee,ankle,shoulder,elbow,wrist = map(joint,['upper-leg','knee','ankle','shoulder','elbow','hand'])
    x,y,z = pos.T
    a = np.abs(x)
    sign = np.where(x>0,-1,1)
    # Straighten the A-pose, preserving cross-sections in the plane normal to each limb.
    heights = [floor,ankle[1],knee[1],hip[1],shoulder[1],joint('eye')[1],v[:13380,1].max()+.6]
    h = np.interp(y,heights,[0,.079,.42,.84,1.438,1.705,1.88])
    lx = a*.104 - np.interp(y,heights,[(ankle[0]*.104-.1)]*2+[knee[0]*.104-.1,hip[0]*.104-.1,0,0,0])
    out = np.column_stack((lx,h,(-z+np.interp(y,heights,[.2,.2,.28,0,.24,.23,.23]))*.104))
    leg = ramp(hip[1]+.23,hip[1]-1.42,y)
    shin = ramp(knee[1]+.7,knee[1]-.7,y)
    head = ramp(shoulder[1]+.48,shoulder[1]+1.42,y)
    chest = ramp(hip[1]-.24,hip[1]+1.6,y)
    p = np.column_stack((a,y,z))
    def straighten(start,end,origin,length):
        d = (end-start)/np.linalg.norm(end-start)
        right = np.cross([0,0,1],d)
        right /= np.linalg.norm(right)
        u = (p-start)@d / np.linalg.norm(end-start)
        return origin+np.column_stack(((p-start)@right*.10,-length*u,-(p-start)@np.cross(d,right)*.10)),u
    upper,u = straighten(shoulder,elbow,[.205,1.47,0],.30)
    lower,t = straighten(elbow,wrist,[.205,1.17,0],.28)
    fore = ramp(-.24,.24,t)
    arm = np.maximum(ramp(shoulder[0]-.43,shoulder[0]+.62,a)*ramp(hip[1]+.12,hip[1]+1.15,y),ramp(elbow[0]-.68,elbow[0]+.14,a))
    arm_pos = upper+(lower-upper)*fore[:,None]
    arm_pos[:,0] += .048*np.clip(u,0,1)
    out += (arm_pos-out)*arm[:,None]
    out[:,0] *= sign
    weights = np.zeros((len(pos),len(bones)))
    weights[:,0] = (1-chest)*(1-leg)
    weights[:,1] = chest*(1-head)
    weights[:,2] = head
    weights[:,:3] *= (1-arm[:,None])
    for s,i in [(-1,3),(1,7)]:
        weights[:,i:i+4] = np.column_stack([leg*(1-shin)*(1-arm),leg*shin*(1-arm),arm*(1-fore),arm*fore])*(sign==s)[:,None]
    joints = np.argsort(-weights,axis=1)[:,:4]
    w = np.take_along_axis(weights,joints,axis=1)
    return out,joints,w/w.sum(axis=1,keepdims=True)


class GLB:
    def __init__(self):
        self.bin = bytearray()
        self.doc = dict(asset=dict(version='2.0',generator='Pocket City wardrobe'),scene=0,
                        scenes=[dict(nodes=[0,len(bones)])],accessors=[],bufferViews=[],
                        nodes=[],images=[],textures=[],materials=[],meshes=[dict(primitives=[])])
        self.tris = 0
        binds = []
        for i,(name,parent,origin) in enumerate(bones):
            offset = np.array(origin)
            if parent is not None:
                offset -= bones[parent][2]
                self.doc['nodes'][parent].setdefault('children',[]).append(i)
            self.add('nodes',dict(name=name,translation=offset.tolist()))
            m = np.eye(4)
            m[3,:3] = -np.array(origin)
            binds.append(m.flatten())
        self.add('nodes',dict(name='wardrobe',mesh=0,skin=0))
        self.doc['skins'] = [dict(joints=list(range(len(bones))),inverseBindMatrices=self.array(binds,'f'),skeleton=0)]

    def add(self,key,val):
        self.doc[key].append(val)
        return len(self.doc[key])-1

    def view(self,data):
        i = self.add('bufferViews',dict(buffer=0,byteOffset=len(self.bin),byteLength=len(data)))
        self.bin.extend(data)
        self.bin.extend(bytes(-len(self.bin)%4))
        return i

    def array(self,a,dtype,bounds=False):
        a = np.array(a,dtype=dtype)
        acc = dict(bufferView=self.view(a.tobytes()),componentType={'f':5126,'B':5121,'H':5123}[dtype],
                   count=len(a),type={1:'SCALAR',2:'VEC2',3:'VEC3',4:'VEC4',16:'MAT4'}[1 if a.ndim==1 else a.shape[1]])
        if bounds:
            acc.update(min=a.min(axis=0).tolist(),max=a.max(axis=0).tolist())
        return self.add('accessors',acc)

    def texture(self,path,size,alpha):
        im = Image.open(io.BytesIO(pack.read(path))).convert('RGBA' if alpha else 'RGB')
        im.thumbnail((size,size),Image.Resampling.LANCZOS)
        stream = io.BytesIO()
        fmt = 'png' if alpha else 'jpeg'
        im.save(stream,format=fmt,quality=90,optimize=True)
        img = self.add('images',dict(bufferView=self.view(stream.getvalue()),mimeType='image/'+fmt))
        return dict(index=self.add('textures',dict(source=img)))

    def piece(self,part,data,v,floor,path,size,tint=None):
        pos,uv,faces = data
        xyz,j,w = rig(pos,v,floor)
        # Smooth normals across UV seams before splitting face corners for glTF.
        norm = np.zeros_like(xyz)
        p = xyz[faces[:,:,0]]
        edges = np.linalg.norm(p-np.roll(p,1,axis=1),axis=2)
        if edges.max()>.17 or not np.isfinite(xyz).all():
            raise ValueError(f'{part} invalid bind pose, longest edge {edges.max()}')
        n = np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
        for k in range(3):
            np.add.at(norm,faces[:,k,0],n)
        norm /= np.maximum(np.linalg.norm(norm,axis=1,keepdims=True),1e-10)
        pairs,idx = np.unique(faces.reshape(-1,2),axis=0,return_inverse=True)
        vi,ti = pairs.T
        attrs = dict(POSITION=self.array(xyz[vi],'f',True),NORMAL=self.array(norm[vi],'f'),
                     TEXCOORD_0=self.array(uv[ti]*[1,-1]+[0,1],'f'),JOINTS_0=self.array(j[vi],'B'),
                     WEIGHTS_0=self.array(w[vi],'f'))
        if tint:
            # Canvas shirt above the waistband, denim below. Tint in linear light.
            colors = np.ones((len(vi),3))
            colors[pos[vi,1]>1.84] = tint
            attrs['COLOR_0'] = self.array(colors,'f')
        alpha = part in ['hair','brows']
        pbr = dict(baseColorTexture=self.texture(path,size,alpha),roughnessFactor=.34 if part=='eyes' else .82,metallicFactor=0)
        mat = dict(name=part,pbrMetallicRoughness=pbr,doubleSided=alpha)
        if alpha:
            mat.update(alphaMode='MASK',alphaCutoff=.38)
        normal = path.replace('_diffuse.png','_normal.png')
        if normal!=path and normal in pack.namelist() and part=='outfit':
            mat['normalTexture'] = dict(**self.texture(normal,size//2,False),scale=.55)
        prim = dict(attributes=attrs,indices=self.array(idx.flatten(),'H'),material=self.add('materials',mat))
        self.doc['meshes'][0]['primitives'].append(prim)
        self.tris += len(faces)

    def write(self,path):
        self.doc['buffers'] = [dict(byteLength=len(self.bin))]
        meta = json.dumps(self.doc,separators=(',',':')).encode()
        meta += b' '*(-len(meta)%4)
        path.write_bytes(struct.pack('<4sIII4s',b'glTF',2,len(meta)+len(self.bin)+28,len(meta),b'JSON')+
                         meta+struct.pack('<I4s',len(self.bin),b'BIN\0')+self.bin)


def avatar(name,shape,skin,outfit,hair,shoes,tint=None):
    url = CORE+'targets/macrodetails/'+shape+'.target'
    delta = np.loadtxt(io.BytesIO(fetch(url)))
    v = rest.copy()
    v[delta[:,0].astype(int)] += delta[:,1:]
    mask = np.zeros(len(v),bool)
    parts = {'outfit':'clothes/'+outfit,'shoes':'clothes/'+shoes,'hair':'hair/'+hair,
             'eyes':'eyes/low-poly','brows':'eyebrows/eyebrow003'}
    meshes = {key:fit(folder,v,mask) for key,folder in parts.items()}
    floor = meshes['shoes'][0][:,1].min()
    shoe, uv, sf = meshes['shoes']
    meshes['shoes'] = shoe, uv, sf[shoe[sf[:,:,0],1].min(axis=1)<floor+1.12]
    faces = base_faces[~mask[base_faces[:,:,0]].all(axis=1)]
    # Only covered characters are exported. Discard hidden skin under clothes and shoes.
    centers = v[faces[:,:,0]].mean(axis=1)
    def joint(key):
        return v[list(groups['joint-l-'+key])].mean(axis=0)
    shoulder, hip = joint('shoulder'), joint('upper-leg')
    faces = faces[(centers[:,1]>shoulder[1]-.9)|((abs(centers[:,0])>shoulder[0]+.12)&(centers[:,1]>hip[1]-1.1))]
    head = v[faces[:,:,0],1].mean(axis=1)>shoulder[1]+.96
    meshes['face'] = v,base_uv,faces[head]
    meshes['skin'] = v,base_uv,faces[~head]
    model = GLB()
    sources = [base_url,url]
    for part,data in meshes.items():
        if part in ['skin','face']:
            folder = 'skins/'+skin
        else:
            folder = parts[part]
        path = 'eyes/materials/brown_eye.png' if part=='eyes' else next(n for n in pack.namelist()
                if n.startswith(folder+'/') and ('_diffuse' in n and n.endswith('.png') or part=='brows' and n.endswith('.png')))
        size = dict(face=2048,skin=512,hair=512,eyes=256,brows=256,shoes=512,outfit=1024)[part]
        if name!='traveller':
            size = min(size, 1024 if part=='face' else 512)
        if part=='outfit' and path.replace('_diffuse.png','_normal.png') in pack.namelist():
            sources.append(path.replace('_diffuse.png','_normal.png'))
        model.piece(part,data,v,floor,path,size,tint if part=='outfit' else None)
        sources.extend([folder,path])
    dest = OUT/(name+'.glb')
    model.write(dest)
    print(name,model.tris,dest.stat().st_size)
    return dict(id=name,category='character',author='MakeHuman Team',license='CC0-1.0',attribution='None required',
                source=PACK,licenseURL=LICENSE,originals=sorted(set(sources)),local=str(dest.relative_to(ROOT)),
                modifications='Fit clothing, remove covered faces, straighten and skin to game skeleton, resize maps and export GLB.',
                triangles=model.tris,bytes=dest.stat().st_size,sha256=hashlib.sha256(dest.read_bytes()).hexdigest())


models = [avatar('traveller','caucasian-male-young','young_caucasian_male','male_casualsuit01','short02','shoes02',[8.8,1.74,.31])]
models.extend([
    avatar('walker','african-male-young','young_african_male','male_casualsuit03','afro01','shoes01'),
    avatar('resident','asian-female-young','young_asian_female','female_casualsuit01','short03','shoes02'),
    avatar('elder','caucasian-male-old','old_caucasian_male','male_casualsuit05','short04','shoes03'),
])
(ROOT/'docs/character-assets.json').write_text(json.dumps(models,indent=2)+'\n')
