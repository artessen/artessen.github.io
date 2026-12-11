"""Build data/drought2022.json for the 'Europe 2022 drought' educational tool.

Input: GDO SPI-3 (ERA5, ver2-0-0, dekadal, CC BY 4.0) GeoTIFFs for 2022, plus Natural Earth
coastline and river centrelines (public domain). Output: a compact JSON with the Europe crop
at 0.5 degree, SPI-3 x10 as int8 (base64), a land mask, a simplified coastline and the Po and Rhine.
Run in the `gdo` environment:  python scripts/build_drought2022.py <spa03_2022_dir> <naturalearth_10m_physical_dir> <out.json>
"""
import base64
import json
import sys
from pathlib import Path

import geopandas as gpd
import numpy as np
import rioxarray  # noqa: F401  (registers .rio)
import xarray as xr
from shapely.geometry import box

LON0, LON1, LAT0, LAT1, STEP = -11.0, 35.0, 35.0, 71.0, 0.5


def main(spa_dir, ne_dir, out):
    # Reading...
    files = sorted(Path(spa_dir).glob('spa03_m_gdo_2022*_t_*.tif'))
    assert len(files) == 36, len(files)
    frames, dates = [], []
    for f in files:
        da = xr.open_dataarray(f, engine='rasterio').squeeze('band', drop=True)
        da = da.sel(x=slice(LON0, LON1), y=slice(LAT1, LAT0))
        # Processing... 0.25 -> 0.5 degree, mean of the valid cells
        c = da.coarsen(x=2, y=2, boundary='trim').mean(skipna=True)
        frames.append(c.values[::-1, :])          # south-to-north rows
        dates.append(f.name.split('_')[3])
    cube = np.stack(frames)                       # (36, ny, nx)
    ny, nx = cube.shape[1:]
    # Land mask from Natural Earth land polygons (ERA5 SPI is defined over the sea too)
    from rasterio import features
    from rasterio.transform import from_origin
    landpoly = gpd.read_file(Path(ne_dir) / 'ne_10m_land.shp').clip(box(LON0, LAT0, LON1, LAT1))
    tr = from_origin(LON0, LAT1, STEP, STEP)
    land = features.rasterize(((g, 1) for g in landpoly.geometry), out_shape=(ny, nx), transform=tr,
                              all_touched=False)[::-1, :].astype(bool)
    cube = np.where(land[None], cube, np.nan)
    q = np.where(np.isfinite(cube), np.clip(np.round(cube * 10), -40, 40), -128).astype(np.int8)
    print('grid', nx, ny, 'land cells', int(land.sum()), 'SPI range', np.nanmin(cube), np.nanmax(cube))

    # Coastline and the two rivers, simplified, clipped to the domain
    clip = box(LON0, LAT0, LON1, LAT1)
    coast = gpd.read_file(Path(ne_dir) / 'ne_10m_coastline.shp').clip(clip).simplify(0.08)
    rivers = gpd.read_file(Path(ne_dir) / 'ne_10m_rivers_lake_centerlines.shp')
    rivers = rivers[rivers['name'].isin(['Po', 'Rhine', 'Rhein'])].clip(clip).simplify(0.03)

    def lines(geoms):
        out = []
        for g in geoms:
            for part in getattr(g, 'geoms', [g]):
                xy = np.round(np.asarray(part.coords), 2)
                if len(xy) > 1:
                    out.append(xy.ravel().tolist())
        return out

    # Writing...
    doc = {
        'source': 'GDO SPI-3 (ERA5, ver2-0-0), Copernicus Emergency Management Service, CC BY 4.0; coastline and rivers: Natural Earth',
        'lon0': LON0, 'lat0': LAT0, 'step': STEP, 'nx': int(nx), 'ny': int(ny),
        'dates': dates,
        'spi10': base64.b64encode(q.tobytes()).decode(),
        'coast': lines(coast.geometry),
        'rivers': lines(rivers.geometry),
    }
    Path(out).write_text(json.dumps(doc, separators=(',', ':')))
    print('wrote', out, round(Path(out).stat().st_size / 1024), 'KB')


if __name__ == '__main__':
    main(*sys.argv[1:4])
