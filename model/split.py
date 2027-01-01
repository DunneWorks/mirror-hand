"""Takes the tongue out of mouth.glb into a small file of its own.
In the room only the lower jaw and the tongue are shown, so a phone does not have to load the upper jaw (2 MB).
Run it after mouth.py, from this folder: python3 model/split.py"""
import json, struct

def split(src, dst, keep):
    b = open(src, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); data = b[20 + n + 8:]
    nodes = [x for x in j['nodes'] if x.get('name') in keep]; out = bytearray(); views, accs, meshes, mats = [], [], [], []; matmap = {}
    def acc(i):
        a = dict(j['accessors'][i]); v = j['bufferViews'][a['bufferView']]; start = v.get('byteOffset', 0); part = data[start:start + v['byteLength']]
        while len(out) % 4: out.append(0)
        nv = {'buffer': 0, 'byteOffset': len(out), 'byteLength': len(part)}
        for k in ('target', 'byteStride'):
            if k in v: nv[k] = v[k]
        out.extend(part); views.append(nv); a['bufferView'] = len(views) - 1; accs.append(a); return len(accs) - 1
    for x in nodes:
        m = j['meshes'][x['mesh']]; prims = []
        for p in m['primitives']:
            if p['material'] not in matmap: matmap[p['material']] = len(mats); mats.append(j['materials'][p['material']])
            prims.append({'attributes': {k: acc(v) for k, v in p['attributes'].items()}, 'indices': acc(p['indices']), 'material': matmap[p['material']]})
        meshes.append({'name': m.get('name', x['name']), 'primitives': prims}); x['mesh'] = len(meshes) - 1
    while len(out) % 4: out.append(0)
    g = {'asset': j['asset'], 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'materials': mats, 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(out)}]}
    for k in ('extensionsUsed', 'extensionsRequired'):
        if k in j: g[k] = j[k]
    t = json.dumps(g, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
    open(dst, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(t) + len(out)) + struct.pack('<I4s', len(t), b'JSON') + t + struct.pack('<I4s', len(out), b'BIN\0') + bytes(out))

split('model/mouth.glb', 'model/tongue.glb', {'tongue'})
