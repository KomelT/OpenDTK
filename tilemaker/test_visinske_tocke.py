import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from archive_dtm_trig import read_trig_points
from visinske_tocke import build, point, read_dtm, write_geojson


class VisinskeTockeTest(unittest.TestCase):
    def setUp(self):
        self.tmp = TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name)
        self.csv = self.path / 'reviewed.csv'
        self.csv.write_text(
            'id,vrsta,lon,lat,visina,vir,stanje,list_dtk25,stara_visina\n'
            'kota:1,kota,13.85,46.27,629.4375,gurs_dmr1,,112310A,631\n'
            'dtm:42,trigonometricna_tocka,13.85,46.28,532.6,gurs_dtm,2020-12-14,112310A,533\n',
            encoding='utf-8',
        )
        self.dtm = self.path / 'dtm.geojson'

    def write_dtm(self, *features, **top_level):
        self.dtm.write_text(json.dumps({'type': 'FeatureCollection', 'features': features, **top_level}))

    @staticmethod
    def dtm_point(key=42, kind=7, height=531.7):
        return {
            'type': 'Feature',
            'geometry': {'type': 'Point', 'coordinates': [13.8501, 46.28, 0]},
            'properties': {'EL_DTM_ID': key, 'VRSTA_TOC': kind, 'Z_TOC': height, 'DVIR': '2025-01-21'},
        }

    def test_samples_work_without_other_sources(self):
        result = build(self.csv)
        self.assertEqual(len(result['features']), 2)
        kota = result['features'][0]
        self.assertEqual(kota['properties']['visina'], 629.4375)
        self.assertEqual(kota['properties']['napis'], '629')
        self.assertEqual(kota['properties']['stara_visina'], '631')

    def test_keep_only_dtm_trigs_and_use_height_attribute_and_coordinate(self):
        self.write_dtm(self.dtm_point(), self.dtm_point(43), self.dtm_point(44, kind=4), self.dtm_point(45, kind=2))
        actual = build(self.csv, self.dtm)['features']
        self.assertEqual([item['id'] for item in actual], ['kota:1', 'dtm:42', 'dtm:43', 'dtm:44'])
        self.assertEqual(actual[1]['geometry']['coordinates'], [13.8501, 46.28])
        self.assertEqual(actual[1]['properties'], {
            'vrsta': 'trigonometricna_tocka', 'visina': 531.7, 'napis': '532',
            'vir': 'gurs_dtm', 'stanje': '2025-01-21', 'list_dtk25': '112310A', 'stara_visina': '533',
        })
        self.assertEqual(actual[3]['properties']['vrsta'], 'sedlo')
        self.assertEqual(actual[3]['properties']['napis'], '532')

    def test_reject_invalid_or_projected_input(self):
        self.write_dtm(self.dtm_point(), crs={'properties': {'name': 'EPSG:3794'}})
        with self.assertRaisesRegex(ValueError, 'RFC 7946'):
            read_dtm(self.dtm)
        self.write_dtm(self.dtm_point(height=None))
        with self.assertRaises(ValueError):
            read_dtm(self.dtm)
        with self.assertRaisesRegex(ValueError, 'EPSG:4326'):
            point('a', 'kota', 411739, 126859, 631, 'gurs_dmr1')

    def test_reject_duplicate_and_untyped_dtm(self):
        self.write_dtm(self.dtm_point(), self.dtm_point())
        with self.assertRaisesRegex(ValueError, 'duplicate'):
            read_dtm(self.dtm)
        self.write_dtm(self.dtm_point(kind=2))
        with self.assertRaisesRegex(ValueError, 'type 4 or 7'):
            read_dtm(self.dtm)

    def test_generated_geojson_replaces_an_old_file(self):
        dest = self.path / 'visinske-tocke.geojson'
        dest.write_text('old')
        result = build(self.csv)
        write_geojson(dest, result)
        self.assertEqual(json.loads(dest.read_bytes()), result)
        self.assertEqual(len(list(self.path.iterdir())), 2)

    def test_unknown_archive_is_not_read_as_pickle(self):
        unknown = self.path / 'untrusted.gz'
        unknown.write_bytes(b'unknown')
        with self.assertRaisesRegex(ValueError, 'unexpected archive size'):
            read_trig_points(unknown)


if __name__ == '__main__':
    unittest.main()
