from pathlib import Path
from types import SimpleNamespace
import sys
import unittest

sys.path.insert(0, str(Path(__file__).parent))
from rail_electrification import RailElectrificationWays


def way(oid, refs, **tags):
    props = {"railway": "rail", "electrified": "contact_line", **tags}
    return SimpleNamespace(id=oid, nodes=[SimpleNamespace(ref=ref) for ref in refs], tags=props)


def positions(*refs):
    return {ref: (14 + ref / 1000, 46) for ref in refs}


class RailElectrificationTest(unittest.TestCase):
    def test_selects_positive_evidence_and_excludes_non_surface_or_service(self):
        scan = RailElectrificationWays()
        for item in [
            way(1, [1, 2]),
            way(2, [2, 3], electrified="rail", bridge="viaduct"),
            way(3, [3, 4], railway="narrow_gauge", electrified="yes", covered="no"),
            way(4, [4, 5], tunnel="yes"),
            way(5, [4, 5], service="siding"),
            way(6, [4, 5], electrified="no"),
            way(7, [4, 5], electrified=""),
            way(8, [4, 5], electrified="battery"),
            way(9, [4, 5], railway="construction"),
            way(10, [4, 5], railway="tram"),
            way(11, [4, 5], location="underground"),
            way(12, [4, 5], covered="yes"),
            way(13, [4, 5], disused="yes"),
            way(14, [4, 5, 4], area="yes"),
        ]:
            scan.way(item)
        self.assertEqual(scan.locations_needed, {1, 2, 3, 4})
        features = scan.features(positions(1, 2, 3, 4))["features"]
        self.assertEqual([(f["id"], f["properties"]["deck"]) for f in features], [(1, "ground"), (2, "bridge"), (3, "ground")])

    def test_joins_reversed_ends_on_both_sides_but_stops_at_branch(self):
        scan = RailElectrificationWays()
        for item in [way(10, [3, 4]), way(20, [3, 2, 1]), way(30, [6, 5, 4]),
                     way(40, [6, 7]), way(50, [6, 8]), way(60, [8, 9], bridge="yes"),
                     way(70, [10, 11])]:
            scan.way(item)
        coords = positions(*range(1, 11))  # Node 11 is missing at the extract edge.
        features = scan.features(coords)["features"]
        self.assertEqual([f["id"] for f in features], [10, 40, 50, 60])
        self.assertEqual(features[0]["geometry"]["coordinates"], [coords[ref] for ref in range(1, 7)])

    def test_no_join_at_an_interior_junction(self):
        scan = RailElectrificationWays()
        for item in [way(1, [1, 2, 3]), way(2, [4, 2]), way(3, [2, 5])]:
            scan.way(item)
        self.assertEqual([f["id"] for f in scan.features(positions(1, 2, 3, 4, 5))["features"]], [1, 2, 3])
