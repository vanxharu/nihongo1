#!/usr/bin/env python3
"""Shrink VRM (glTF binary) avatars for the web: every embedded texture is resized to at most MAX px
and re-encoded as WebP (keeps alpha); everything else — meshes, skins, VRM extensions — is copied as is.

usage: python3 scripts/compress-vrm.py in.vrm out.vrm [max_px=512]
"""
import io, json, struct, sys
from PIL import Image

def main(src, dst, max_px=512):
    data = open(src, 'rb').read()
    magic, version, _ = struct.unpack_from('<4sII', data, 0)
    assert magic == b'glTF' and version == 2, 'not a glTF 2 binary'
    jlen, jtype = struct.unpack_from('<I4s', data, 12); assert jtype == b'JSON'
    gltf = json.loads(data[20:20 + jlen])
    blen, btype = struct.unpack_from('<I4s', data, 20 + jlen); assert btype == b'BIN\x00'
    binary = data[28 + jlen:28 + jlen + blen]

    image_views = {img['bufferView']: i for i, img in enumerate(gltf.get('images', [])) if 'bufferView' in img}
    out, views = bytearray(), []
    for vi, view in enumerate(gltf['bufferViews']):
        chunk = binary[view.get('byteOffset', 0):view.get('byteOffset', 0) + view['byteLength']]
        if vi in image_views:
            im = Image.open(io.BytesIO(chunk))
            im.thumbnail((max_px, max_px), Image.LANCZOS)
            buf = io.BytesIO()
            im.save(buf, 'WEBP', quality=82, method=6)
            if buf.tell() < len(chunk):
                chunk = buf.getvalue()
                gltf['images'][image_views[vi]]['mimeType'] = 'image/webp'
        while len(out) % 4: out.append(0)  # bufferViews stay 4-byte aligned
        view = dict(view, byteOffset=len(out), byteLength=len(chunk))
        out += chunk
        views.append(view)
    gltf['bufferViews'] = views
    gltf['buffers'][0]['byteLength'] = len(out)
    while len(out) % 4: out.append(0)
    js = json.dumps(gltf, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    total = 12 + 8 + len(js) + 8 + len(out)
    with open(dst, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, total))
        f.write(struct.pack('<I4s', len(js), b'JSON')); f.write(js)
        f.write(struct.pack('<I4s', len(out), b'BIN\x00')); f.write(out)
    print(f'{src} → {dst}: {len(data) / 1e6:.1f} MB → {total / 1e6:.1f} MB')

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 512)
