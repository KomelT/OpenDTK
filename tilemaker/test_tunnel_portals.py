import importlib.util
import json
import tempfile
import unittest
from pathlib import Path


MODULE = Path(__file__).with_name("tunnel-portals.py")
spec = importlib.util.spec_from_file_location("tunnel_portals", MODULE)
portals = importlib.util.module_from_spec(spec)
spec.loader.exec_module(portals)


class TunnelPortalsTest(unittest.TestCase):
    def test_extracts_surface_transition_from_osm_xml(self):
        xml = """<?xml version="1.0" encoding="UTF-8"?>
<osm version="0.6">
  <node id="1" lat="46.0" lon="14.0"/>
  <node id="2" lat="46.001" lon="14.001"/>
  <node id="3" lat="46.002" lon="14.002"/>
  <way id="10">
    <nd ref="1"/><nd ref="2"/>
    <tag k="highway" v="motorway"/><tag k="tunnel" v="yes"/>
  </way>
  <way id="11">
    <nd ref="2"/><nd ref="3"/>
    <tag k="highway" v="motorway"/>
  </way>
  <way id="12">
    <nd ref="1"/><nd ref="3"/>
    <tag k="natural" v="coastline"/>
  </way>
  <way id="13">
    <nd ref="1"/><nd ref="3"/>
    <tag k="railway" v="construction"/>
    <tag k="construction" v="rail"/>
  </way>
  <way id="14">
    <nd ref="2"/><nd ref="3"/>
    <tag k="railway" v="rail"/>
    <tag k="electrified" v="contact_line"/>
  </way>
  <way id="15">
    <nd ref="2"/><nd ref="3"/>
    <tag k="aeroway" v="runway"/>
    <tag k="width" v="45"/>
  </way>
</osm>
"""
        with tempfile.TemporaryDirectory() as tmp:
            fixture = Path(tmp) / "fixture.osm"
            fixture.write_text(xml, encoding="utf-8")
            result = portals.extract(fixture)
            coast = Path(tmp) / "coastline.geojson"
            build = Path(tmp) / "build.geojson"
            electric = Path(tmp) / "electric.geojson"
            runways = Path(tmp) / "runways.geojson"
            self.assertEqual(portals.extract(fixture, coastline_output=coast, rail_construction_output=build,
                                             rail_electrification_output=electric, runways_output=runways), result)
            self.assertEqual(json.loads(runways.read_text(encoding="utf-8"))["features"][0]["id"], 15)
            self.assertEqual(json.loads(electric.read_text(encoding="utf-8"))["features"][0]["id"], 14)
            self.assertEqual(json.loads(build.read_text(encoding="utf-8"))["features"][0]["id"], 13)
            coast_features = json.loads(coast.read_text(encoding="utf-8"))["features"]
            self.assertEqual([feature["id"] for feature in coast_features], [12])
            self.assertEqual(coast_features[0]["geometry"]["coordinates"], [[14.0, 46.0], [14.002, 46.002]])

        self.assertEqual(len(result["features"]), 1)
        feature = result["features"][0]
        self.assertEqual(feature["id"], 2)
        self.assertEqual(feature["properties"]["class"], "motorway")
        self.assertEqual(list(feature["geometry"]["coordinates"]), [14.001, 46.001])


if __name__ == "__main__":
    unittest.main()
