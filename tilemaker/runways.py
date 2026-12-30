"""Export runway outlines from mapped OSM areas or a measured runway width."""

from math import cos, hypot, pi, radians
import re

METRES_PER_DEGREE = pi * 6378137 / 180
WIDTH = re.compile(r"([0-9]+(?:\.[0-9]+)?)(?:\s*(m|ft))?")
NO = {"", "no", "0", "false"}


def measured_width(value):
    match = WIDTH.fullmatch(value.strip())
    if not match:
        return None
    metres = float(match[1]) * (0.3048 if match[2] == "ft" else 1)
    return metres if 0 < metres <= 250 else None


def rectangle(coords, width):
    """Use a square-ended band only for an axis that is effectively straight."""
    lon, lat = coords[0]
    sx = METRES_PER_DEGREE * cos(radians((lat + coords[-1][1]) / 2))
    sy = METRES_PER_DEGREE
    if sx <= 1:
        return None
    east, north = (coords[-1][0] - lon) * sx, (coords[-1][1] - lat) * sy
    length = hypot(east, north)
    if length <= width:
        return None
    ux, uy = east / length, north / length
    for x, y in coords[1:-1]:
        a, b = (x - lon) * sx, (y - lat) * sy
        along = a * ux + b * uy
        if abs(a * uy - b * ux) > min(3, width / 10) or not 0 <= along <= length:
            return None
    dx, dy = uy * width / (2 * sx), -ux * width / (2 * sy)
    end_lon, end_lat = coords[-1]
    ring = [(lon + dx, lat + dy), (end_lon + dx, end_lat + dy),
            (end_lon - dx, end_lat - dy), (lon - dx, lat - dy)]
    return ring + ring[:1]


def contains(ring, point):
    """Point-in-polygon for comparing a mapped runway area to its centerline."""
    x, y = point
    inside = False
    for (ax, ay), (bx, by) in zip(ring, ring[1:]):
        if (ay > y) != (by > y) and x < ax + (bx - ax) * (y - ay) / (by - ay):
            inside = not inside
    return inside


def covers_axis(ring, start, end):
    """Require one mapped area to cover the full axis, not several samples."""
    x, y = start
    dx, dy = end[0] - x, end[1] - y
    denominator = dx * dx + dy * dy
    if not denominator or not contains(ring, (x + dx / 2, y + dy / 2)):
        return False
    length = hypot(dx * cos(radians(y + dy / 2)), dy) * METRES_PER_DEGREE
    if length <= 2:
        return False
    tolerance = 1 / length  # Allow up to one metre of endpoint digitization error.

    def projected(point):
        px, py = point[0] - x, point[1] - y
        return (px * dx + py * dy) / denominator, dx * py - dy * px

    for a, b in zip(ring, ring[1:]):
        u, v = projected(a)
        w, z = projected(b)
        if abs(v) < 1e-14 and abs(z) < 1e-14 and min(u, w) < 0.5 < max(u, w):
            return False  # A boundary shared by an adjacent area is not coverage.
        if (v > 0) != (z > 0):
            crossing = u + (w - u) * v / (v - z)
            if tolerance < crossing < 1 - tolerance:
                return False
    return True


def area_ring(coords):
    lon, lat = coords[0]
    area = sum((x - lon) * (b - lat) - (a - lon) * (y - lat)
               for (x, y), (a, b) in zip(coords, coords[1:]))
    return (coords if area > 0 else coords[::-1]) if area else None


class Runways:
    def __init__(self):
        self.ways = {}
        self.locations_needed = set()

    def way(self, way):
        tags = way.tags
        if (tags.get("aeroway") != "runway" and tags.get("area:aeroway") != "runway") or any(
                tags.get(key, "") not in NO for key in ("disused", "abandoned", "construction", "proposed")):
            return
        refs = [node.ref for node in way.nodes]
        if len(set(refs)) < 2:
            return
        closed = refs[0] == refs[-1]
        area = closed and len(set(refs)) >= 3 and tags.get("area") != "no"
        width = measured_width(tags.get("width", ""))
        if not area and (closed or not width or tags.get("area") == "yes" or tags.get("area:aeroway") == "runway"):
            return
        props = {key: tags.get(key) for key in ("ref", "surface") if tags.get(key)}
        if width is not None:
            props["width"] = width
        self.ways[way.id] = (refs, area, props)
        self.locations_needed.update(refs)

    def features(self, locations):
        areas, axes = [], []
        for way_id, (refs, area, props) in sorted(self.ways.items()):
            if not all(ref in locations for ref in refs):
                continue
            coords = [locations[ref] for ref in refs]
            if area:
                ring = area_ring(coords)
                if ring:
                    areas.append((way_id, ring, {**props, "outline": "area"}))
            else:
                axes.append((way_id, coords, props))
        features = list(areas)
        for way_id, coords, props in axes:
            if any(covers_axis(ring, coords[0], coords[-1]) for _, ring, _ in areas):
                continue
            ring = rectangle(coords, props["width"])
            if ring:
                features.append((way_id, ring, {**props, "outline": "width"}))
        return {"type": "FeatureCollection", "features": [
            {"type": "Feature", "id": way_id, "properties": props,
             "geometry": {"type": "Polygon", "coordinates": [ring]}}
            for way_id, ring, props in features
        ]}
