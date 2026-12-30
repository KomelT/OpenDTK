import importlib.util
import json
import tempfile
import unittest
from pathlib import Path


MODULE = Path(__file__).with_name("rail_stations.py")
spec = importlib.util.spec_from_file_location("rail_stations", MODULE)
stations = importlib.util.module_from_spec(spec)
spec.loader.exec_module(stations)
PORTALS_MODULE = Path(__file__).with_name("tunnel-portals.py")
spec = importlib.util.spec_from_file_location("tunnel_portals", PORTALS_MODULE)
portals = importlib.util.module_from_spec(spec)
spec.loader.exec_module(portals)


class RailStationsTest(unittest.TestCase):
    def test_exact_and_projected_stations_and_filtering(self):
        xml = """<?xml version="1.0" encoding="UTF-8"?>
<osm version="0.6">
  <node id="1" lat="46.0" lon="14.0"><tag k="railway" v="station"/><tag k="name" v="Exact"/></node>
  <node id="2" lat="46.001" lon="14.001"/>
  <node id="3" lat="46.002" lon="14.002"/>
  <node id="4" lat="46.0002" lon="14.0002"><tag k="railway" v="halt"/><tag k="name" v="Near"/></node>
  <node id="5" lat="46.0" lon="14.0001"><tag k="railway" v="station"/><tag k="station" v="funicular"/></node>
  <node id="6" lat="46.0" lon="14.0002"><tag k="railway" v="halt"/><tag k="disused" v="yes"/></node>
  <way id="10"><nd ref="1"/><nd ref="2"/><nd ref="3"/><tag k="railway" v="rail"/></way>
  <way id="11"><nd ref="1"/><nd ref="2"/><tag k="railway" v="tram"/></way>
</osm>"""
        with tempfile.TemporaryDirectory() as tmp:
            pbf = Path(tmp) / "fixture.osm"
            out = Path(tmp) / "stations.json"
            pbf.write_text(xml, encoding="utf-8")
            data = stations.extract(pbf)
            self.assertEqual([f["id"] for f in data["features"]], [1, 4])
            self.assertEqual(data["features"][0]["properties"]["kind"], "station")
            self.assertEqual(data["features"][0]["properties"]["name"], "Exact")
            self.assertTrue(-90 <= data["features"][0]["properties"]["angle"] <= 90)
            self.assertEqual(portals.extract(pbf, rail_stations_output=out),
                             {"type": "FeatureCollection", "features": []})
            self.assertEqual(json.loads(out.read_text(encoding="utf-8"))["features"],
                             json.loads(json.dumps(data))["features"])


    def test_horizontal_icon_uses_screen_angle_and_projects_onto_track(self):
        _, east_west, projected = stations._project((14.0005, 46.0001), (14, 46), (14.001, 46))
        self.assertAlmostEqual(east_west, 0)
        self.assertAlmostEqual(projected[0], 14.0005)
        self.assertAlmostEqual(projected[1], 46)
        _, north_south, _ = stations._project((14, 46.0005), (14, 46), (14, 46.001))
        self.assertAlmostEqual(abs(north_south), 90)

    def test_parallel_tracks_align_but_ambiguous_crossing_is_skipped(self):
        xml = """<osm version="0.6">
  <node id="1" lat="46.0" lon="14.0"/><node id="2" lat="46.0" lon="14.01"/>
  <node id="3" lat="46.00006" lon="14.0"/><node id="4" lat="46.00006" lon="14.01"/>
  <node id="5" lat="45.999" lon="14.008"/><node id="6" lat="46.001" lon="14.008"/>
  <node id="7" lat="46.00003" lon="14.002"><tag k="railway" v="station"/></node>
  <node id="8" lat="46.00003" lon="14.008"><tag k="railway" v="halt"/></node>
  <way id="11"><nd ref="1"/><nd ref="2"/><tag k="railway" v="rail"/></way>
  <way id="12"><nd ref="3"/><nd ref="4"/><tag k="railway" v="rail"/></way>
  <way id="13"><nd ref="5"/><nd ref="6"/><tag k="railway" v="rail"/></way>
</osm>"""
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "fixture.osm"
            path.write_text(xml, encoding="utf-8")
            features = stations.extract(path)["features"]
        self.assertEqual([feature["id"] for feature in features], [7])
        anchor = features[0]["geometry"]["coordinates"]
        self.assertAlmostEqual(anchor[0], 14.002)
        self.assertIn(anchor[1], (46.0, 46.00006))


if __name__ == "__main__":
    unittest.main()
