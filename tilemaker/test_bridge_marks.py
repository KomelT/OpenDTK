import unittest
from types import SimpleNamespace

from bridge_marks import BridgeWays


def way(wid, refs, **tags):
    return SimpleNamespace(id=wid, nodes=[SimpleNamespace(ref=ref) for ref in refs],
                           tags=tags)


def locations(refs):
    return {ref: (lon, lat) for ref, lon, lat in refs}


class BridgeMarkTests(unittest.TestCase):
    def extract(self, ways, coords):
        collector = BridgeWays()
        for item in ways:
            collector.way(item)
        return collector.features(locations(coords))["features"]

    def test_ordinary_and_viaduct_tick_counts(self):
        coords = [(1, 0, 0), (2, .01, 0)]
        normal = self.extract([way(10, [1, 2], highway="motorway", bridge="yes")], coords)
        viaduct = self.extract([way(11, [1, 2], highway="motorway",
                                   bridge="viaduct")], coords)
        self.assertEqual(len(normal), 2)
        self.assertEqual(len(viaduct), 3)
        self.assertEqual([f["properties"]["kind"] for f in viaduct],
                         ["viaduct"] * 3)
        self.assertAlmostEqual(normal[0]["geometry"]["coordinates"][0], .001)
        self.assertAlmostEqual(normal[1]["geometry"]["coordinates"][0], .009)

    def test_joins_split_two_way_chain(self):
        items = [way(9, [2, 3], highway="primary", bridge="viaduct"),
                 way(8, [1, 2], highway="primary", bridge="viaduct")]
        coords = [(1, 0, 0), (2, .01, 0), (3, .02, 0)]
        features = self.extract(items, coords)
        self.assertEqual(len(features), 3)
        self.assertAlmostEqual(features[0]["geometry"]["coordinates"][0], .002)
        self.assertAlmostEqual(features[-1]["geometry"]["coordinates"][0], .018)

    def test_ignores_rail_and_ineligible_or_unpaved_roads(self):
        items = [
            way(1, [1, 2], railway="rail", bridge="yes"),
            way(2, [1, 2], highway="path", bridge="yes"),
            way(3, [1, 2], highway="construction", bridge="yes"),
            way(4, [1, 2], highway="residential", surface="gravel", bridge="yes"),
            way(5, [1, 2], highway="service", service="driveway", bridge="yes"),
            way(6, [1, 2], highway="service", service="parking_aisle", bridge="yes"),
        ]
        self.assertEqual(self.extract(items, [(1, 0, 0), (2, .01, 0)]), [])

    def test_angle_and_partial_geometry(self):
        features = self.extract(
            [way(7, [1, 2], highway="trunk_link", bridge="yes")],
            [(1, 0, 0), (2, 0, .01)])
        self.assertEqual(len(features), 2)
        self.assertTrue(all(f["properties"]["angle"] == 0 for f in features))
        self.assertTrue(all(f["properties"]["class"] == "trunk" for f in features))
        self.assertTrue(all(f["properties"]["ramp"] == 1 for f in features))
        self.assertEqual(self.extract(
            [way(8, [1, 2], highway="primary", bridge="yes")], [(1, 0, 0)]), [])

    def test_split_categories_do_not_join_and_service_property_retained(self):
        items = [way(1, [1, 2], highway="residential", bridge="yes"),
                 way(2, [2, 3], highway="service", service="alley", bridge="yes")]
        coords = [(1, 0, 0), (2, .01, 0), (3, .02, 0)]
        features = self.extract(items, coords)
        self.assertEqual(len(features), 4)
        service = [f for f in features if f["properties"]["class"] == "service"]
        self.assertEqual(service[0]["properties"]["service"], "alley")


if __name__ == "__main__":
    unittest.main()
