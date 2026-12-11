"""Build data/xai_aoc.json for the 'Explainable AI (SHAP)' educational tool.

Source: github.com/artessen/AOC_detection (pre-trained XGBoost ensembles and dfDatabaseProd_sample.csv).
Steps used for the published file:
  1. Download members 0001-0025 of Drought/ and HotDry/ (.rds) and dfDatabaseProd_sample.csv.
  2. In base R (no xgboost package needed), dump each booster's raw bytes and metadata:
       x <- readRDS(f); writeBin(x$raw, sub("rds$","ubj",f))
       writeLines(c(as.character(x$best_iteration), x$feature_names), sub("rds$","txt",f))
  3. Run this script in the `gdo` environment: python build_xai_aoc.py <workdir> <out.json>
The R raw blob is UBJSON {"Config","Model"}; the "Model" part loads in Python xgboost.
SHAP: exact TreeSHAP (pred_contribs) per member over trees 1..best_iteration, averaged on the log-odds scale.
"""
import glob
import json
import sys

import numpy as np
import pandas as pd
import xgboost as xgb

import struct
FM={'i':'>b','U':'>B','I':'>h','l':'>i','L':'>q','d':'>f','D':'>d'}
def _num(b,i): return _val(b,i,None)
def _key(b,i):
    n,i=_num(b,i); return b[i:i+n].decode(),i+n
def _val(b,i,typ):
    if typ is None: typ=chr(b[i]); i+=1
    if typ in '{[': return _cont(b,i-1)
    if typ in FM: return struct.unpack_from(FM[typ],b,i)[0], i+struct.calcsize(FM[typ])
    if typ=='S': n,i=_num(b,i); return b[i:i+n].decode(),i+n
    if typ=='T': return True,i
    if typ=='F': return False,i
    if typ=='Z': return None,i
    raise ValueError(typ)
def _cont(b,i):
    t=chr(b[i]); i+=1; typ=cnt=None
    if chr(b[i])=='$': typ=chr(b[i+1]); i+=2
    if chr(b[i])=='#': i+=1; cnt,i=_num(b,i)
    if t=='{':
        o={}
        if cnt is not None:
            for _ in range(cnt): k,i=_key(b,i); v,i=_val(b,i,typ); o[k]=v
            return o,i
        while chr(b[i])!='}': k,i=_key(b,i); v,i=_val(b,i,None); o[k]=v
        return o,i+1
    a=[]
    if cnt is not None:
        if typ in FM:
            sz=struct.calcsize(FM[typ]); return [struct.unpack_from(FM[typ],b,i+k*sz)[0] for k in range(cnt)], i+cnt*sz
        for _ in range(cnt): v,i=_val(b,i,typ); a.append(v)
        return a,i
    while chr(b[i])!=']': v,i=_val(b,i,None); a.append(v)
    return a,i+1
def load(path): return _cont(open(path,'rb').read(),0)[0]


LAB = {'msl_mean': ('Mean sea-level pressure', 'hPa', .01, 0), 'sp_mean': ('Surface pressure', 'hPa', .01, 0), 't2m_mean': ('Mean temperature', '°C', 1, -273.15),
       'tmax_mean': ('Mean daily max temperature', '°C', 1, -273.15), 'tmin_mean': ('Mean daily min temperature', '°C', 1, -273.15), 'tp_mean': ('Precipitation', 'mm/day', 1, 0),
       'z500_mean': ('500 hPa geopotential height', 'm', 1 / 9.80665, 0), 'msl_anom': ('Sea-level pressure anomaly', 'hPa', .01, 0), 'sp_anom': ('Surface pressure anomaly', 'hPa', .01, 0),
       't2m_anom': ('Temperature anomaly', '°C', 1, 0), 'tmax_anom': ('Max temperature anomaly', '°C', 1, 0), 'tmin_anom': ('Min temperature anomaly', '°C', 1, 0), 'tp_anom': ('Precipitation anomaly', 'mm/day', 1, 0),
       'z500_anom': ('500 hPa height anomaly', 'm', 1 / 9.80665, 0), 'daystp01mm': ('Days with rain >1 mm', '% of days', 100, 0), 'daystp30mm': ('Days with rain >30 mm', '% of days', 100, 0),
       'daystmax25a30C': ('Days with Tmax 25-30 °C', '% of days', 100, 0), 'daystmax30C': ('Days with Tmax >30 °C', '% of days', 100, 0), 'daystmin0C': ('Days with Tmin <0 °C', '% of days', 100, 0),
       'daystminm10C': ('Days with Tmin <-10 °C', '% of days', 100, 0), 'daystminm18C': ('Days with Tmin <-18 °C', '% of days', 100, 0),
       'spi01': ('SPI-1', '', 1, 0), 'spi03': ('SPI-3', '', 1, 0), 'spi06': ('SPI-6', '', 1, 0), 'spi09': ('SPI-9', '', 1, 0), 'spi12': ('SPI-12', '', 1, 0), 'smant': ('Soil moisture anomaly', 'σ', 1, 0), 'fpanv': ('fAPAR anomaly (vegetation)', 'σ', 1, 0)}
CASES = {'Drought': [('Po valley, Italy', 10.62, 44.37, '2017-07'), ('Central Germany', 9.87, 49.87, '2018-08'), ('Burgundy, France', 4.37, 46.87, '2019-09'), ('Andalusia, Spain', -5.37, 38.62, '2017-10'), ('Northern Tunisia (missed)', 8.62, 36.87, '2020-04'), ('Ireland (normal summer)', -7.37, 55.12, '2019-07')],
         'HotDry': [('Po valley, Italy', 8.37, 44.87, '2017-06'), ('Eastern Poland', 22.37, 52.12, '2015-09'), ('Rhineland, Germany', 7.12, 51.12, '2018-07'), ('Southern Alps (missed)', 11.87, 46.37, '2015-09'), ('Western Russia (normal)', 30.37, 60.62, '2012-07')]}


def main(wd, out_path):
    # Reading...
    df = pd.read_csv(f'{wd}/prod.csv')
    df['Time'] = pd.to_datetime(df.Time)
    out = {'note': '25 of the 1,000 ensemble members per hazard; real ERA5/CEMS sample rows from the AOC_detection repository', 'models': {}}
    rng = np.random.default_rng(1)
    for a in CASES:
        fs = sorted(glob.glob(f'{wd}/{a}/*.ubj'))
        feats = [l for l in open(fs[0][:-3] + 'txt').read().split('\n')[1:] if l]
        d = df.dropna(subset=feats).reset_index(drop=True)
        X = xgb.DMatrix(d[feats].values)
        # Processing... ensemble TreeSHAP
        P, S = [], []
        for f in fs:
            m = load(f)
            json.dump(m['Model'], open(f'{wd}/tmp.json', 'w'))
            b = xgb.Booster()
            b.load_model(f'{wd}/tmp.json')
            r = (0, int(open(f[:-3] + 'txt').readline()))
            P.append(b.predict(X, iteration_range=r))
            S.append(b.predict(X, pred_contribs=True, iteration_range=r))
        P, S = np.mean(P, 0), np.mean(S, 0)
        d['p'] = P
        conv = lambda f, v: round(float(v * LAB[f][2] + LAB[f][3]), 2)
        cases = []
        for lab, x, y, t in CASES[a]:
            k = d.index[(abs(d.X - x) < .01) & (abs(d.Y - y) < .01) & (d.Time.dt.strftime('%Y-%m') == t)][0]
            cases.append({'label': lab, 'lat': round(y, 2), 'lon': round(x, 2), 'month': t, 'observed': int(d.loc[k, a]), 'p': round(float(d.loc[k, 'p']), 3),
                          'base': round(float(S[k, -1]), 3), 'shap': [round(float(v), 3) for v in S[k, :-1]], 'values': [conv(f, d.loc[k, f]) for f in feats]})
        idx = rng.choice(len(d), 500, replace=False)
        imp = np.abs(S[:, :-1]).mean(0)
        order = np.argsort(-imp)[:10]
        ranks = d[feats].rank(pct=True).values
        out['models'][a] = {'features': [{'id': f, 'label': LAB[f][0], 'unit': LAB[f][1]} for f in feats], 'meanAbs': [round(float(v), 3) for v in imp],
                            'swarm': {'features': [int(i) for i in order], 'shap': [[round(float(S[j, i]), 2) for j in idx] for i in order], 'rank': [[round(float(ranks[j, i]), 2) for j in idx] for i in order]},
                            'cases': cases}
    # Writing...
    json.dump(out, open(out_path, 'w'), separators=(',', ':'), ensure_ascii=False)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
