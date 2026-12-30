#!/usr/bin/env python3
"""Publish the reviewed DTK 25 spot heights and optional GURS DTM trigonometric points."""

import argparse
import csv
from decimal import Decimal, ROUND_HALF_UP
import json
from math import isfinite
from pathlib import Path
from tempfile import NamedTemporaryFile


CURATED = Path(__file__).with_name('visinske-tocke.csv')
SOURCES = {'gurs_dmr1', 'gurs_dtm', 'gurs_geodetske_tocke'}


def as_number(value):
    if value is None or isinstance(value, bool):
        raise ValueError(f'not a number: {value!r}')
    number = float(value)
    if not isfinite(number):
        raise ValueError(f'not a finite number: {value!r}')
    return number


def point(feature_id, kind, lon, lat, elevation, source, date='', **extra):
    if not feature_id or kind not in {'kota', 'sedlo', 'trigonometricna_tocka'} or source not in SOURCES:
        raise ValueError(f'invalid identity or source for {feature_id!r}')
    lon, lat, elevation = map(as_number, (lon, lat, elevation))
    if not (-180 <= lon <= 180 and -90 <= lat <= 90):
        raise ValueError(f'{feature_id}: expected EPSG:4326 longitude and latitude')
    if not -100 <= elevation <= 4000:
        raise ValueError(f'{feature_id}: elevation outside the expected range, in metres')
    label = str(int(Decimal(str(elevation)).quantize(Decimal(1), rounding=ROUND_HALF_UP)))
    return {
        'type': 'Feature',
        'id': feature_id,
        'geometry': {'type': 'Point', 'coordinates': [lon, lat]},
        'properties': {
            'vrsta': kind, 'visina': elevation, 'napis': label,
            'vir': source, 'stanje': date, **extra,
        },
    }


def read_reviewed(path):
    data = {}
    with path.open(encoding='utf-8', newline='') as source:
        for row in csv.DictReader(source):
            feature_id = row['id']
            if feature_id in data:
                raise ValueError(f'duplicate reviewed ID: {feature_id}')
            data[feature_id] = point(
                feature_id, row['vrsta'], row['lon'], row['lat'], row['visina'],
                row['vir'], row['stanje'], list_dtk25=row['list_dtk25'],
                stara_visina=row['stara_visina'],
            )
    return data


def read_dtm(path):
    data = {}
    collection = json.loads(path.read_text(encoding='utf-8'))
    if collection.get('type') != 'FeatureCollection' or 'crs' in collection:
        raise ValueError('DTM input must be an RFC 7946 FeatureCollection (WGS 84)')
    for feature in collection['features']:
        attrs = feature.get('properties') or {}
        source_kind = attrs.get('VRSTA_TOC')
        if source_kind not in (4, '4', 7, '7'):
            continue
        geometry = feature.get('geometry') or {}
        raw_id = attrs.get('EL_DTM_ID')
        if geometry.get('type') != 'Point' or not str(raw_id).isdigit():
            raise ValueError(f'invalid DTM type 7 feature: {raw_id!r}')
        feature_id = f'dtm:{int(raw_id)}'
        if feature_id in data:
            raise ValueError(f'duplicate DTM ID: {feature_id}')
        lon, lat, *_ = geometry['coordinates']
        data[feature_id] = point(
            feature_id, 'sedlo' if source_kind in (4, '4') else 'trigonometricna_tocka', lon, lat, attrs['Z_TOC'],
            'gurs_dtm', str(attrs.get('DVIR') or ''),
        )
    if not data:
        raise ValueError('no DTM points of type 4 or 7 in the specified input')
    return data


def build(reviewed_path, dtm_path=None):
    data = read_reviewed(reviewed_path)
    if dtm_path is not None:
        extra = read_dtm(dtm_path)
        for feature_id, feature in extra.items():
            # Keep review annotations but use the supplied DTM location and height.
            if feature_id in data:
                for key in ('list_dtk25', 'stara_visina'):
                    feature['properties'][key] = data[feature_id]['properties'][key]
            data[feature_id] = feature
    return {'type': 'FeatureCollection', 'features': list(data.values())}


def write_geojson(path, collection):
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(mode='w', encoding='utf-8', dir=path.parent, delete=False) as out:
        staged = Path(out.name)
        try:
            json.dump(collection, out, ensure_ascii=False, separators=(',', ':'), allow_nan=False)
            out.write('\n')
            out.close()
            staged.chmod(0o644)
            staged.replace(path)
        finally:
            staged.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--reviewed', type=Path, default=CURATED)
    parser.add_argument('--dtm', type=Path, help='optional RFC 7946 export of source DTM attributes')
    args = parser.parse_args()
    result = build(args.reviewed, args.dtm)
    write_geojson(args.output, result)
    print(f'{args.output}: {len(result["features"])} višinskih točk')


if __name__ == '__main__':
    main()
