"""Cut Web Mercator XYZ tiles for the hero globe from NASA Blue Marble Next Generation (August 2004).

Source (public domain, credit: NASA Earth Observatory):
  world.topo.bathy.200408.3x21600x10800.jpg            global, ~1.85 km
  world.topo.bathy.200408.3x21600x21600.{B1,C1,B2}.jpg 500 m quadrants (B1: 90W-0 N, C1: 0-90E N, B2: 90W-0 S)
Output: <out>/{z}/{x}/{y}.jpg. Levels 0-5 worldwide at 256 px; levels 6-7 only inside REGIONS at 512 px
(globe.gl requests level 6 at altitude ~0.16 and level 7 at ~0.08, so 512 px tiles show the 500 m data at native detail).
Run in the `gdo` environment under a memory cap, e.g.
  systemd-run --user --scope -p MemoryMax=12G -p MemorySwapMax=0 python scripts/build_globe_tiles.py <src_dir> img/globe/tiles
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
TILE = 256
GLOBAL_MAX = 5
REGIONAL_MAX = 7
RTILE = 512
# lon0, lon1, lat0, lat1 (degrees). Must lie inside the 500 m quadrants that are loaded.
REGIONS = {
    'europe': (-25.0, 45.0, 25.0, 70.0),
    'caribbean': (-90.0, -60.0, 5.0, 28.0),
    'south_brazil': (-65.0, -35.0, -40.0, -12.0),
}
QUAD = {'B1': (-90, 0, 0, 90), 'C1': (0, 90, 0, 90), 'B2': (-90, 0, -90, 0)}


def tile_lonlat(z, x, y, size=TILE):
    n = 2 ** z
    px = (np.arange(size) + 0.5) / size
    lon = (x + px) / n * 360.0 - 180.0
    my = math.pi * (1 - 2 * (y + px) / n)
    lat = np.degrees(np.arctan(np.sinh(my)))
    return lon, lat


def tile_range(z, lon0, lon1, lat0, lat1):
    n = 2 ** z
    fx = lambda lon: int(np.floor((lon + 180) / 360 * n))
    fy = lambda lat: int(np.floor((1 - math.log(math.tan(math.radians(lat)) + 1 / math.cos(math.radians(lat))) / math.pi) / 2 * n))
    return range(max(0, fx(lon0)), min(n - 1, fx(lon1)) + 1), range(max(0, fy(lat1)), min(n - 1, fy(lat0)) + 1)


def save(arr, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(arr).save(path, quality=82, optimize=True, progressive=True)


def main(src, out):
    src, out = Path(src), Path(out)
    # Global levels: resample the 21600 x 10800 image to the world width of each level (equirectangular)
    glob = Image.open(src / 'world.topo.bathy.200408.3x21600x10800.jpg').convert('RGB')
    count = 0
    for z in range(GLOBAL_MAX + 1):
        W = TILE * 2 ** z
        g = np.asarray(glob.resize((W, W // 2), Image.LANCZOS))
        for x in range(2 ** z):
            for y in range(2 ** z):
                lon, lat = tile_lonlat(z, x, y)
                ci = np.clip(((lon + 180) / 360 * W).astype(int), 0, W - 1)
                ri = np.clip(((90 - lat) / 180 * (W // 2)).astype(int), 0, W // 2 - 1)
                save(g[ri[:, None], ci[None, :]], out / str(z) / str(x) / f'{y}.jpg'); count += 1
        print('level', z, 'done', count, flush=True)
    del glob, g

    # Regional levels from the 500 m quadrants (a region may straddle quadrants: stitch the pieces)
    for name, (lon0, lon1, lat0, lat1) in REGIONS.items():
        pad = 1.0
        clon0, clon1 = lon0 - pad, lon1 + pad
        clat0, clat1 = lat0 - pad, lat1 + pad
        crop = Image.new('RGB', (int((clon1 - clon0) * 240), int((clat1 - clat0) * 240)))
        for k, (qa, qb, qc, qd) in QUAD.items():
            a, b, c, d = max(qa, clon0), min(qb, clon1), max(qc, clat0), min(qd, clat1)
            if a >= b or c >= d:
                continue
            with Image.open(src / f'world.topo.bathy.200408.3x21600x21600.{k}.jpg') as q:
                piece = q.convert('RGB').crop((int((a - qa) * 240), int((qd - d) * 240), int((b - qa) * 240), int((qd - c) * 240)))
            crop.paste(piece, (int((a - clon0) * 240), int((clat1 - d) * 240)))
            del piece
        for z in range(GLOBAL_MAX + 1, REGIONAL_MAX + 1):
            ppd = RTILE * 2 ** z / 360                     # pixels per degree at this level (equator)
            scale = min(1.0, ppd / 240)
            r = np.asarray(crop.resize((max(1, int(crop.width * scale)), max(1, int(crop.height * scale))), Image.LANCZOS))
            rppd = 240 * scale
            xs, ys = tile_range(z, lon0, lon1, lat0, lat1)
            for x in xs:
                for y in ys:
                    lon, lat = tile_lonlat(z, x, y, RTILE)
                    ci = np.clip(((lon - clon0) * rppd).astype(int), 0, r.shape[1] - 1)
                    ri = np.clip(((clat1 - lat) * rppd).astype(int), 0, r.shape[0] - 1)
                    save(r[ri[:, None], ci[None, :]], out / str(z) / str(x) / f'{y}.jpg'); count += 1
            print(name, 'level', z, 'done', count, flush=True)
            del r
    (out / 'regions.json').write_text(json.dumps({'globalMax': GLOBAL_MAX, 'regionalMax': REGIONAL_MAX, 'regions': REGIONS}))
    print('tiles', count)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
