# Stitches the game's minimap tiles and cuts a small Leaflet pyramid (512px webp tiles).
# Usage: python3 build/make-tiles.py <raw tile dir> <out dir>
#   raw files: <plane>_<row>_<col>.webp (8x8 of 1024px, row 0 = top) or <plane>_m_m.webp (one image)
#   writes <out>/<plane>/<z>/<x>_<y>.webp, z0 = whole map in 512px, up to 4096px wide.
# Needs Pillow (pip install pillow).
import os, re, sys
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
TILE, MAXW = 512, 4096
planes = {}
for f in os.listdir(src):
    m = re.match(r"(\d+)_(\w+)_(\w+)\.webp$", f)
    if m: planes.setdefault(m.group(1), []).append((m.group(2), m.group(3), f))

for plane, files in sorted(planes.items()):
    if files[0][0] == "m":
        full = Image.open(os.path.join(src, files[0][2])).convert("RGB")
    else:
        n = 1 + max(int(r) for r, _, _ in files)
        cell = Image.open(os.path.join(src, files[0][2])).size[0]
        full = Image.new("RGB", (cell * n, cell * n))
        for r, c, f in files:
            full.paste(Image.open(os.path.join(src, f)).convert("RGB"), (int(c) * cell, int(r) * cell))
    w = min(full.size[0], MAXW)
    z = 0
    while TILE * 2 ** z <= w:
        size = TILE * 2 ** z
        img = full.resize((size, size), Image.LANCZOS)
        d = os.path.join(out, plane, str(z))
        os.makedirs(d, exist_ok=True)
        for x in range(2 ** z):
            for y in range(2 ** z):
                img.crop((x * TILE, y * TILE, (x + 1) * TILE, (y + 1) * TILE)).save(os.path.join(d, f"{x}_{y}.webp"), quality=72, method=6)
        z += 1
    print(plane, "zoom 0..%d" % (z - 1))
