"""Bake tintable cylindrical maps for the instanced crowd from the shipped CC0 rigs.
Run from the project root with Python 3, NumPy and Pillow. No source downloads.
"""
import hashlib
import io
import json
import struct
from pathlib import Path

import numpy as np
from PIL import Image


def parts(name):
    data = Path('public/models/'+name+'.glb').read_bytes()
    size, = struct.unpack_from('<I',data,12)
    doc = json.loads(data[20:20+size])
    def view(i):
        v = doc['bufferViews'][i]
        start = 28+size+v.get('byteOffset',0)
        return data[start:start+v['byteLength']]
    def array(i):
        a = doc['accessors'][i]
        x = np.frombuffer(view(a['bufferView']), {5121:'u1',5123:'<u2',5126:'<f4'}[a['componentType']])
        x = x.reshape(a['count'],-1)
        return x/255 if a.get('normalized') else x
    for p in doc['meshes'][0]['primitives']:
        m = doc['materials'][p['material']]
        tex = m['pbrMetallicRoughness']['baseColorTexture']['index']
        source = doc['textures'][tex]['source']
        pic = Image.open(io.BytesIO(view(doc['images'][source]['bufferView'])))
        yield m['name'], {k:array(i) for k,i in p['attributes'].items()},array(p['indices']).reshape(-1,3),np.array(pic)

# Each pixel stores three independent dye weights. At chest height they
# represent shirt, skin and trousers. Above the neck, hair, skin and eye white.
models = [('walker',0x633c2b), ('resident',0xd4a27f), ('elder',0xebbe99),
          ('runner',0x693c2b), ('visitor',0xd0a78d), ('neighbour',0xdcb79e)]
luma = np.array([.299,.587,.114])


def jacket(y, faces):
    # Same connected garment panels as markPanels in js/wardrobe.js.
    parent = list(range(len(y)))
    def root(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for a,b,c in faces:
        parent[root(b)] = parent[root(c)] = root(a)
    groups = np.array([root(i) for i in range(len(y))])
    return np.isin(groups,groups[y>1.06])


def bake(name, tone):
    # Intersect horizontal slices with the original triangles. Sort the
    # resulting segments radially so brows, collars and hair cover the skin.
    width = 256
    heights = np.r_[.72+(np.arange(288)+.5)*.82/288, 1.54+(np.arange(192)+.5)*.32/192]
    angles = ((np.arange(width)+.5)/width-.5)*2*np.pi
    rays = np.stack([np.sin(angles),-np.cos(angles)])
    pixels = np.zeros((len(heights),width,3))
    depth = np.zeros(pixels.shape[:2])
    skin = np.array(list(tone.to_bytes(3,'big')))@luma
    for part, a, faces, pic in parts(name):
        if part=='shoes':
            continue
        x,y,z = a['POSITION'].T
        # Omit sleeves, hands and the free end of the ponytail.
        joints = a['JOINTS_0'][np.arange(len(y)),a['WEIGHTS_0'].argmax(axis=1)]
        keep = ~np.isin(joints,[5,6,9,10,11,12,13,14])
        if part=='hair' and name=='runner':
            keep &= z<.08
        if part=='outfit':
            upper = jacket(y,faces)
        faces = faces[keep[faces].any(axis=1)]
        low,high = y[faces].min(axis=1),y[faces].max(axis=1)
        shade = a.get('COLOR_0',np.ones((len(x),1)))[:,0]
        vertices = np.column_stack((x,z,a['TEXCOORD_0'],shade))
        for row,h in enumerate(heights):
            f = faces[(low<=h)&(high>h)]
            if not len(f):
                continue
            start = f.reshape(-1)
            end = f[:,[1,2,0]].reshape(-1)
            crossing = (y[start]<=h)!=(y[end]<=h)
            start,end = start[crossing],end[crossing]
            t = (h-y[start])/(y[end]-y[start])
            lines = (vertices[start]+t[:,None]*(vertices[end]-vertices[start])).reshape(-1,2,5)
            # Centre the head on the skull, including the neighbour's forward tilt.
            lines[:,:,1] += np.clip((h-1.51)*10,0,1)*(.066 if name=='neighbour' else .021)
            p,q = lines[:,0],lines[:,1]
            cross = lines[:,:,0,None]*rays[1]-lines[:,:,1,None]*rays[0]
            i,j = np.nonzero(cross[:,0]*cross[:,1]<=0)
            u = cross[i,0,j]/(cross[i,0,j]-cross[i,1,j]+1e-12)
            hits = p[i]+u[:,None]*(q[i]-p[i])
            r = (hits[:,:2]*rays[:,j].T).sum(axis=1)
            tex = pic[(hits[:,3]*len(pic)).astype(int)%len(pic),
                      (hits[:,2]*pic.shape[1]).astype(int)%pic.shape[1]]
            valid = r>depth[row,j]
            if pic.shape[2]==4:
                valid &= tex[:,3]>=(20 if part=='brows' else 97)
            light = (tex[:,:3]@luma)*np.sqrt(hits[:,4])
            weights = np.zeros((len(j),3))
            if part=='outfit':
                weights[:,0] = np.clip(.44+1.28*light/255,.55,1.32)
                pants = ~upper[f[i,0]]
                weights[pants,2] = weights[pants,0]
                weights[pants,0] = 0
            elif part=='hair':
                weights[:,0] = .8+.78*light/255
            elif part=='eyes':
                weights[:,2] = light/310
            else:
                weights[:,1] = light/skin if part!='brows' else .34
            order = np.flatnonzero(valid)
            order = order[np.argsort(r[order])]
            depth[row,j[order]] = r[order]
            pixels[row,j[order]] = weights[order]
    # Avoid losing the eyelids, nose and mouth in the first mip levels.
    front = (np.abs(angles)<.85)[None,:] & (heights[:,None]>1.59) & (heights[:,None]<1.73)
    skin_map = pixels[:,:,1]
    skin_map[front] = np.maximum(0,1.65*skin_map[front]-.58)
    # Fill tiny holes at open seams from the nearest covered texels.
    for _ in range(50):
        empty = depth==0
        if not empty.any():
            break
        for offset,axis in [(1,1),(-1,1),(1,0),(-1,0)]:
            fill = empty & (np.roll(depth,offset,axis)>0)
            if axis==0:
                fill[0 if offset==1 else -1] = False
            pixels[fill] = np.roll(pixels,offset,axis)[fill]
            depth[fill] = 1
    assert depth.min()>0
    tile = Image.fromarray(np.clip(pixels*128,0,255).astype('uint8'))
    return np.pad(np.asarray(tile.resize((120,240),Image.Resampling.LANCZOS)),((8,8),(4,4),(0,0)),mode='edge')


if __name__=='__main__':
    atlas = np.zeros((512,512,3),dtype='uint8')
    for index,(name,tone) in enumerate(models):
        x,y = index%4*128,index//4*256
        atlas[y:y+256,x:x+128] = bake(name,tone)
    output = Path('art/crowd.png')
    Image.fromarray(atlas).save(output,optimize=True)
    inventory = json.loads(Path('docs/character-assets.json').read_text())
    source = {model['id']:model for model in inventory}
    originals = [source[name]['local'] for name,_ in models]
    manifest = dict(id='street-crowd', category='texture', author='MakeHuman Team',
                    license='CC0-1.0', attribution='None required',
                    source='docs/character-assets.json', licenseURL=source['walker']['licenseURL'],
                    originals=originals, local=str(output),
                    modifications='Project faces, hair and outfits onto horizontal rings. Pack dye weights into RGB.',
                    bytes=output.stat().st_size, sha256=hashlib.sha256(output.read_bytes()).hexdigest())
    Path('docs/crowd-asset.json').write_text(json.dumps(manifest,indent=2)+'\n')
