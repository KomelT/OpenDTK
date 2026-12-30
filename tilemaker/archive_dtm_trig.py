#!/usr/bin/env python3
"""Convert the pinned GURS DTM snapshot from Zenodo 11192340 to source GeoJSON.

This file format is specific to the archived 2024 publication. New official
exports should be converted from SHP using ogr2ogr instead. Never unpickle.
"""

import argparse
from datetime import datetime, timedelta, timezone
import gzip
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import pickletools
import struct
import subprocess

from visinske_tocke import write_geojson


# https://zenodo.org/records/11192340/files/heightpoints.gz
ARCHIVE_SHA256 = '674939cc01b00ded931311b6266c254339bf202f604b4deacb9da20dc0a19ab7'
ARCHIVE_FILE_SIZE = 19_682_413
ROWS = 1_304_764
FIELD_NAMES = ('EL_DTM_ID', 'VRSTA_TOC', 'Z_TOC', 'Z_NAPIS', 'KOT', 'MET_ZAJ', 'DVIR', 'geometry')


def read_trig_points(path):
    if path.stat().st_size != ARCHIVE_FILE_SIZE:
        raise ValueError('unexpected archive size')
    contents = path.read_bytes()
    if sha256(contents).hexdigest() != ARCHIVE_SHA256:
        raise ValueError('archive does not match the pinned Zenodo heightpoints.gz')
    buffers, selected = [], []
    i = 0
    crs_seen = False
    attrs = []
    epoch = datetime(1970, 1, 1, tzinfo=timezone.utc)
    with gzip.GzipFile(fileobj=BytesIO(contents)) as source:
        # Read data arguments from a single known serialization. Nothing is executed.
        for opcode, value, _pos in pickletools.genops(source):
            if opcode.name == 'BINBYTES' and len(value) > 100_000:
                buffers.append(value)
            if opcode.name == 'SHORT_BINUNICODE':
                crs_seen |= value == 'EPSG:3794'
                if value in FIELD_NAMES:
                    attrs.append(value)
            if opcode.name != 'SHORT_BINBYTES' or len(value) != 29:
                continue
            if i == 0 and [len(buf) for buf in buffers] != [ROWS * 16, ROWS * 32, ROWS * 8]:
                raise ValueError('unexpected input column sizes')
            if i >= ROWS or value[:5] != b'\x01\x01\x00\x00\x80':
                raise ValueError('unexpected point data')
            kind = struct.unpack_from('<q', buffers[1], (ROWS + i) * 8)[0]
            if kind in (4, 7):
                e, n, _z = struct.unpack_from('<ddd', value, 5)
                key = struct.unpack_from('<q', buffers[1], i * 8)[0]
                elevation = struct.unpack_from('<d', buffers[0], i * 8)[0]
                milliseconds = struct.unpack_from('<q', buffers[2], i * 8)[0]
                date = (epoch + timedelta(milliseconds=milliseconds)).date().isoformat()
                selected.append((e, n, key, kind, elevation, date))
            i += 1
    counts = {kind: sum(row[3] == kind for row in selected) for kind in (4, 7)}
    if (i != ROWS or not crs_seen or tuple(dict.fromkeys(attrs)) != FIELD_NAMES
            or counts != {4: 222, 7: 8456} or len({row[2] for row in selected}) != len(selected)):
        raise ValueError('unexpected archive schema or point count')
    return selected


def project(points):
    coords = ''.join(f'{e} {n}\n' for e, n, *_ in points)
    lines = subprocess.run(
        ['gdaltransform', '-s_srs', 'EPSG:3794', '-t_srs', 'EPSG:4326'],
        input=coords, text=True, capture_output=True, check=True,
    ).stdout.splitlines()
    if len(points) != len(lines):
        raise ValueError('coordinate transformation returned an unexpected number of lines')
    result = []
    for (_, _, key, kind, elevation, date), line in zip(points, lines):
        lon, lat, _ = map(float, line.split())
        if not (13 < lon < 17 and 45 < lat < 47):
            raise ValueError(f'point {key} has unexpected WGS 84 coordinates')
        result.append({
            'type': 'Feature',
            'geometry': {'type': 'Point', 'coordinates': [round(lon, 8), round(lat, 8)]},
            'properties': {'EL_DTM_ID': key, 'VRSTA_TOC': kind, 'Z_TOC': elevation, 'DVIR': date},
        })
    return {'type': 'FeatureCollection', 'features': result}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    if args.archive.resolve() == args.output.resolve():
        parser.error('output must differ from the input archive')
    data = project(read_trig_points(args.archive))
    write_geojson(args.output, data)
    counts = {kind: sum(feature['properties']['VRSTA_TOC'] == kind for feature in data['features']) for kind in (4, 7)}
    print(f'{args.output}: {counts[4]} prelazov/sedel, {counts[7]} trigonometričnih točk DTM')


if __name__ == '__main__':
    main()
