from pathlib import Path
from types import SimpleNamespace
import sys
import unittest

sys.path.insert(0, str(Path(__file__).parent))
from rail_construction import RailConstructionWays


def way(oid, refs, **tags):
    return SimpleNamespace(id=oid, nodes=[SimpleNamespace(ref=ref) for ref in refs], tags=tags)


class RailConstructionTest(unittest.TestCase):
    def test_selects_explicit_surface_and_bridge_railway(self):
        scan = RailConstructionWays()
        for item in [
            way(1, [1, 2], railway="construction", construction="rail"),
            way(2, [2, 3], railway="construction", bridge="viaduct", **{"construction:railway": "rail"}),
            way(3, [4, 5], railway="construction", construction="tram"),
            way(4, [4, 5], railway="construction", construction="rail", tunnel="yes"),
            way(5, [4, 5], railway="construction", construction="rail", covered="yes"),
            way(6, [4, 5], railway="proposed", proposed="rail"),
            way(7, [4, 5], railway="construction"),
            way(8, [4, 5], railway="rail", construction="rail"),
            way(9, [4, 5, 4], railway="construction", construction="rail", area="yes"),
            way(10, [4, 5], railway="construction", construction="rail", location="underground"),
        ]:
            scan.way(item)
        self.assertEqual(scan.locations_needed, {1, 2, 3})
        locations = {1: [14, 46], 2: [14.1, 46], 3: [14.2, 46]}
        features = scan.features(locations)["features"]
        self.assertEqual([(f["id"], f["properties"]["deck"]) for f in features], [(1, "ground"), (2, "bridge")])
        self.assertEqual(features[1]["geometry"]["coordinates"], [[14.1, 46], [14.2, 46]])

    def test_incomplete_or_degenerate_geometry_is_not_drawn(self):
        scan = RailConstructionWays()
        scan.way(way(1, [1, 2, 3], railway="construction", construction="narrow_gauge"))
        scan.way(way(2, [4, 5], railway="construction", construction="rail"))
        locations = {1: [14, 46], 3: [14.2, 46], 4: [14.1, 46], 5: [14.1, 46]}
        self.assertEqual(scan.features(locations)["features"], [])
