"""Export explicit active rail station/halt nodes aligned to nearby mainline."""

from collections import defaultdict
from math import atan2, cos, degrees, floor, hypot, radians

import osmium


MAX_DISTANCE = 60.0
CELL_DEGREES = 0.0005
RAILWAYS = {"rail", "narrow_gauge"}
EXCLUDED = {"funicular", "subway", "tram", "light_rail", "monorail"}
WAY = osmium.osm.osm_entity_bits.WAY
NODE = osmium.osm.osm_entity_bits.NODE


def scan(path, entities, handler):
    reader = osmium.io.Reader(str(path), entities)
    try:
        osmium.apply(reader, handler)
    finally:
        reader.close()


def _active(tags):
    return not any(tags.get(key, "no") not in ("", "no", "0", "false")
                   for key in ("disused", "abandoned", "construction", "proposed"))


class RailWays(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.refs = set()
        self.ways = []

    def way(self, way):
        tags = way.tags
        if tags.get("railway") not in RAILWAYS or not _active(tags):
            return
        if tags.get("service") in ("siding", "spur", "yard", "crossover", "slipway"):
            return
        if any(tags.get(key, "no") not in ("", "no", "0", "false") for key in ("tunnel", "covered")):
            return
        refs = [node.ref for node in way.nodes]
        self.refs.update(refs)
        if len(refs) >= 2:
            self.ways.append((way.id, refs))


def _station_kind(tags):
    if tags.get("railway") not in ("station", "halt") or not _active(tags):
        return None
    if tags.get("station") in EXCLUDED or tags.get("subway") == "yes":
        return None
    if tags.get("funicular") == "yes":
        return None
    return tags.get("railway")


class RelevantNodes(osmium.SimpleHandler):
    def __init__(self, wanted):
        super().__init__()
        self.wanted = wanted
        self.locations = {}
        self.stations = {}

    def node(self, node):
        if (node.id not in self.wanted and _station_kind(node.tags) is None) or not node.location.valid():
            return
        point = (node.location.lon, node.location.lat)
        self.locations[node.id] = point
        kind = _station_kind(node.tags)
        if kind:
            self.stations[node.id] = (point, kind, node.tags.get("name"))


def _project(point, start, end):
    """Return distance, horizontal-icon rotation and nearest point on the track."""
    lon, lat = point
    scale = cos(radians(lat))
    bx, by = lon * scale * 111320.0, lat * 110574.0
    ax, ay = start[0] * scale * 111320.0, start[1] * 110574.0
    cx, cy = end[0] * scale * 111320.0, end[1] * 110574.0
    dx, dy = cx - ax, cy - ay
    length2 = dx * dx + dy * dy
    if not length2:
        return float("inf"), 0.0, start
    t = max(0.0, min(1.0, ((bx - ax) * dx + (by - ay) * dy) / length2))
    distance = hypot(bx - ax - t * dx, by - ay - t * dy)
    angle = degrees(atan2(-dy, dx))
    angle = (angle + 90.0) % 180.0 - 90.0
    anchor = (start[0] + t * (end[0] - start[0]), start[1] + t * (end[1] - start[1]))
    return distance, angle, anchor


def _angle_difference(a, b):
    return abs((a - b + 90.0) % 180.0 - 90.0)


def extract(path):
    ways = RailWays()
    scan(path, WAY, ways)
    wanted = set(ways.refs)
    # Stations may not be on a rail way; nodes are cheap to scan, and identify
    # explicit station tags without relying on MVT POI classification.
    positions = RelevantNodes(wanted)
    scan(path, NODE, positions)
    segments = []
    exact = defaultdict(list)
    for way_id, refs in ways.ways:
        for left, right in zip(refs, refs[1:]):
            a, b = positions.locations.get(left), positions.locations.get(right)
            if a is not None and b is not None and a != b:
                segment = (way_id, left, right, a, b)
                segments.append(segment)
                exact[left].append(segment)
                exact[right].append(segment)

    # Sparse geographic grid bounds candidate segments; no station x all-track
    # Cartesian search. Segments are inserted into every cell their bbox spans.
    grid = defaultdict(list)
    for segment in segments:
        _, _, _, a, b = segment
        x0, x1 = sorted((floor(a[0] / CELL_DEGREES), floor(b[0] / CELL_DEGREES)))
        y0, y1 = sorted((floor(a[1] / CELL_DEGREES), floor(b[1] / CELL_DEGREES)))
        for x in range(x0, x1 + 1):
            for y in range(y0, y1 + 1):
                grid[(x, y)].append(segment)

    features = []
    for node_id, (point, kind, name) in sorted(positions.stations.items()):
        candidates = [(*_project(point, a, b), way_id) for way_id, _, _, a, b in exact[node_id]]
        if not candidates:
            lat_radius = int(MAX_DISTANCE / 110574.0 / CELL_DEGREES) + 1
            lon_radius = int(MAX_DISTANCE / max(1.0, 111320.0 * cos(radians(point[1])))
                             / CELL_DEGREES) + 1
            cell = (floor(point[0] / CELL_DEGREES), floor(point[1] / CELL_DEGREES))
            seen = set()
            for x in range(cell[0] - lon_radius, cell[0] + lon_radius + 1):
                for y in range(cell[1] - lat_radius, cell[1] + lat_radius + 1):
                    for segment in grid.get((x, y), ()):
                        key = segment[:3]
                        if key not in seen:
                            seen.add(key)
                            distance, angle, anchor = _project(point, segment[3], segment[4])
                            if distance <= MAX_DISTANCE:
                                candidates.append((distance, angle, anchor, segment[0]))
        if not candidates:
            continue
        # Closely spaced parallel tracks are common at stations; they give the
        # same orientation. Skip similarly close divergent tracks instead.
        distance, angle, anchor, way_id = min(candidates)
        if any(d - distance < 5 and _angle_difference(angle, other_angle) > 20
               for d, other_angle, _, other_way in candidates if other_way != way_id):
            continue
        props = {"kind": kind, "angle": round(angle, 2)}
        if name:
            props["name"] = name
        features.append({"type": "Feature", "id": node_id,
                         "geometry": {"type": "Point", "coordinates": anchor},
                         "properties": props})
    return {"type": "FeatureCollection", "features": features}
