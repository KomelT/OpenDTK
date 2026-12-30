import sys
import unittest
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).parent))
from runways import METRES_PER_DEGREE, Runways, covers_axis, measured_width, rectangle


def way(oid, refs, **tags):
    return SimpleNamespace(id=oid, nodes=[SimpleNamespace(ref=ref) for ref in refs], tags=tags)


class RunwaysTest(unittest.TestCase):
    def test_explicit_metre_and_feet_widths(self):
        self.assertEqual(measured_width("45 m"), 45)
        self.assertEqual(measured_width("18.5"), 18.5)
        self.assertAlmostEqual(measured_width("100 ft"), 30.48)
        for value in ("", "yes", "22–35", "120;150", "0", "300", "20 cm"):
            self.assertIsNone(measured_width(value), value)

    def test_square_caps_and_no_arbitrary_width_for_a_curved_axis(self):
        ring = rectangle([(14, 46), (14.01, 46), (14.02, 46)], 45)
        self.assertEqual(len(ring), 5)
        self.assertEqual(ring[0], ring[-1])
        self.assertAlmostEqual((ring[3][1] - ring[0][1]) * METRES_PER_DEGREE, 45, places=5)
        self.assertEqual((ring[0][0], ring[1][0]), (14, 14.02))
        self.assertIsNone(rectangle([(14, 46), (14.01, 46.002), (14.02, 46)], 45))
        self.assertIsNone(rectangle([(14, 46), (14, 46)], 45))

    def test_prefers_area_without_hiding_an_adjacent_runway(self):
        scan = Runways()
        for w in [
            way(1, [1, 2, 3, 4, 1], **{"area:aeroway": "runway"}),
            way(2, [5, 6], aeroway="runway", width="45"),
            way(3, [7, 8], aeroway="runway", width="20", ref="03/21"),
            way(4, [9, 10], aeroway="runway"),
            way(5, [9, 10], aeroway="taxiway", width="44"),
            way(6, [9, 10], aeroway="runway", width="40", disused="yes"),
            way(7, [9, 10], **{"area:aeroway": "runway", "width": "20"}),
            way(8, [11, 12], aeroway="runway", width="30"),
        ]:
            scan.way(w)
        self.assertEqual(scan.locations_needed, {1, 2, 3, 4, 5, 6, 7, 8, 11, 12})
        coords = {1:(14,46), 2:(14.02,46), 3:(14.02,46.001), 4:(14,46.001),
                  5:(14,46.0005), 6:(14.02,46.0005), 7:(14,46.002), 8:(14.02,46.002), 11:(14,46.005)}
        features = scan.features(coords)["features"]
        self.assertEqual([(f["id"], f["properties"]["outline"]) for f in features], [(1, "area"), (3, "width")])
        self.assertEqual(features[0]["geometry"]["coordinates"][0], [coords[n] for n in (1, 2, 3, 4, 1)])
        self.assertEqual(features[1]["properties"]["ref"], "03/21")

    def test_partial_centerline_overlap_does_not_replace_an_outline(self):
        ring = [(14.003, 46), (14.017, 46), (14.017, 46.001), (14.003, 46.001), (14.003, 46)]
        self.assertFalse(covers_axis(ring, (14, 46.0005), (14.02, 46.0005)))
        self.assertTrue(covers_axis(ring, (14.003, 46.0005), (14.017, 46.0005)))
        self.assertFalse(covers_axis(ring, (14.003, 46), (14.017, 46)))
