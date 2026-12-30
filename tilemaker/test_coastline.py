from pathlib import Path
from types import SimpleNamespace
import sys
import unittest

sys.path.insert(0, str(Path(__file__).parent))
from coastline import CoastlineWays


class CoastlineTest(unittest.TestCase):
    def test_selects_osm_coast_and_keeps_it_open(self):
        ways = CoastlineWays()
        for oid, natural, refs in [(10, "coastline", [1, 2, 3]), (11, "water", [4, 5])]:
            ways.way(SimpleNamespace(id=oid, tags={"natural": natural},
                                     nodes=[SimpleNamespace(ref=n) for n in refs]))
        self.assertEqual(ways.locations_needed, {1, 2, 3})
        self.assertEqual(ways.features({1: [13, 45], 2: [14, 45]})["features"], [])
        features = ways.features({1: [13, 45], 2: [14, 45], 3: [14, 46]})["features"]
        self.assertEqual(len(features), 1)
        self.assertEqual(features[0]["geometry"], {"type": "LineString", "coordinates": [[13, 45], [14, 45], [14, 46]]})
