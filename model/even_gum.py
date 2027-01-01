# Evens out the soft shadow along the foot of the gum. build.py works that shadow out point by point, and where the gum meets the plaster it
# came out as a little staircase, which you see now that the lip is held away. The edge at the teeth is left as it is.
#
# Run it from the game folder after build.py or chair.py:   blender -b --python model/even_gum.py -- chair   (or -- jaw)
import json, os, struct, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))


def even(path, name, low=1.2, high=3.4, turns=40):
    raw = bytearray(open(path, 'rb').read()); n = struct.unpack('<I', raw[12:16])[0]; doc = json.loads(raw[20:20 + n]); start = 28 + n
    prim = next(m for m in doc['meshes'] if m['name'] == name)['primitives'][0]
    def read(i, kind):
        a = doc['accessors'][i]; v = doc['bufferViews'][a['bufferView']]; w = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]; at = start + v.get('byteOffset', 0) + a.get('byteOffset', 0); assert 'byteStride' not in v
        return np.frombuffer(raw, kind, a['count'] * w, at).reshape(-1, w), at
    pos = read(prim['attributes']['POSITION'], '<f4')[0]; col, at = read(prim['attributes']['COLOR_0'], '<u2'); k = doc['accessors'][prim['indices']]; tri = read(prim['indices'], {5123: '<u2', 5125: '<u4'}[k['componentType']])[0].reshape(-1, 3).astype(int)
    same = np.unique(np.round(pos, 4), axis=0, return_inverse=True)[1].ravel(); size = same.max() + 1; c = np.zeros((size, 4)); c[same] = col.astype(float); y = np.zeros(size); y[same] = pos[:, 1]
    e = np.vstack([same[tri[:, [0, 1]]], same[tri[:, [1, 2]]], same[tri[:, [2, 0]]]]); e = np.vstack([e, e[:, ::-1]]); many = np.maximum(1, np.bincount(e[:, 0], minlength=size))[:, None]
    q = np.clip((high - y) / (high - low), 0, 1); q = (q * q * (3 - 2 * q))[:, None]
    for _ in range(turns):
        near = np.stack([np.bincount(e[:, 0], c[e[:, 1], i], size) for i in range(4)], 1) / many; c = c + q * .7 * (near - c)
    out = np.clip(np.round(c[same]), 0, 65535).astype('<u2').tobytes(); raw[at:at + len(out)] = out; open(path, 'wb').write(raw); print(name, 'evened,', size, 'points')


# only the model that was just built: a second time over the same one would blur it more
if 'jaw' in sys.argv: even(os.path.join(HERE, 'jaw.glb'), 'gum')
if 'chair' in sys.argv: even(os.path.join(HERE, 'chair.glb'), 'up_gum')
