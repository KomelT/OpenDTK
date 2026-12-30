#!/usr/bin/env python3
"""Export road portals and optional overlays from OSM before tile clipping."""

import argparse
from collections import defaultdict
import importlib.util
from itertools import chain
import json
from math import atan2, cos, degrees, radians
from pathlib import Path

import osmium


ROAD_CLASSES = {"motorway", "trunk", "primary", "secondary", "tertiary"}
WAY = osmium.osm.osm_entity_bits.WAY
NODE = osmium.osm.osm_entity_bits.NODE


def road_class(highway):
    return highway.removesuffix("_link")


def below_surface(tags):
    return any(tags.get(k, "no") not in ("", "no") for k in ("tunnel", "covered"))


class TunnelEnds(osmium.SimpleHandler):
    def __init__(self, collectors=()):
        super().__init__()
        self.ends = defaultdict(list)
        self.collectors = collectors

    def way(self, way):
        for collector in self.collectors:
            collector.way(way)
        highway = way.tags.get("highway", "")
        if (way.tags.get("tunnel") != "yes" or road_class(highway) not in ROAD_CLASSES
                or way.tags.get("area") == "yes" or way.tags.get("disused") == "yes"):
            return
        nodes = [node.ref for node in way.nodes]
        if len(nodes) < 2 or nodes[0] == nodes[-1]:
            return
        for refs in (nodes, nodes[::-1]):
            # Skip repeated node references, while retaining the local tangent.
            adjacent = next((ref for ref in refs[1:] if ref != refs[0]), None)
            if adjacent is not None:
                self.ends[refs[0]].append((way.id, highway, adjacent))


class Connections(osmium.SimpleHandler):
    def __init__(self, ends):
        super().__init__()
        self.ends = ends
        self.blocked = set()
        self.surface = set()

    def way(self, way):
        highway = way.tags.get("highway", "")
        if not highway or way.tags.get("area") == "yes" or way.tags.get("disused") == "yes":
            return
        underground = below_surface(way.tags)
        for ref in (node.ref for node in way.nodes if node.ref in self.ends):
            tunnel_id, tunnel_highway, _ = self.ends[ref]
            if way.id == tunnel_id:
                continue
            if underground:
                self.blocked.add(ref)
            elif road_class(highway) == road_class(tunnel_highway):
                self.surface.add(ref)


class NodeLocations(osmium.SimpleHandler):
    def __init__(self, wanted):
        super().__init__()
        self.wanted = wanted
        self.locations = {}

    def node(self, node):
        if node.id in self.wanted and node.location.valid():
            self.locations[node.id] = (node.location.lon, node.location.lat)


def scan(path, entities, handler):
    reader = osmium.io.Reader(str(path), entities)
    try:
        osmium.apply(reader, handler)
    finally:
        reader.close()


def _collector(filename, class_name):
    # Keep direct script execution and path-based imports in tests working.
    module_path = Path(__file__).with_name(filename)
    spec = importlib.util.spec_from_file_location(module_path.stem, module_path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return getattr(module, class_name)()


def extract(path, bridge_output=None, coastline_output=None, rail_stations_output=None,
            rail_construction_output=None, rail_electrification_output=None, runways_output=None):
    osm_path = path
    overlays = {}
    if bridge_output is not None:
        overlays[bridge_output] = _collector("bridge_marks.py", "BridgeWays")
    if coastline_output is not None:
        overlays[coastline_output] = _collector("coastline.py", "CoastlineWays")
    if rail_construction_output is not None:
        overlays[rail_construction_output] = _collector("rail_construction.py", "RailConstructionWays")
    if rail_electrification_output is not None:
        overlays[rail_electrification_output] = _collector("rail_electrification.py", "RailElectrificationWays")
    if runways_output is not None:
        overlays[runways_output] = _collector("runways.py", "Runways")
    tunnels = TunnelEnds(overlays.values())
    scan(path, WAY, tunnels)
    # Two tunnel sections sharing an endpoint do not form a portal.
    ends = {ref: hits[0] for ref, hits in tunnels.ends.items() if len(hits) == 1}
    connections = Connections(ends)
    scan(path, WAY, connections)
    portals = {ref: ends[ref] for ref in connections.surface - connections.blocked}
    wanted = set(chain(portals, (end[2] for end in portals.values())))
    for collector in overlays.values():
        wanted.update(collector.locations_needed)
    positions = NodeLocations(wanted)
    scan(path, NODE, positions)

    features = []
    for ref, (_, highway, adjacent) in sorted(portals.items()):
        point = positions.locations.get(ref)
        inside = positions.locations.get(adjacent)
        if not point or not inside or point == inside:
            continue
        # A horizontal mark is perpendicular to a north-facing road. Its
        # rotation is the road bearing modulo 180 (the mark is symmetric).
        east = (inside[0] - point[0]) * cos(radians(point[1]))
        north = inside[1] - point[1]
        angle = round(degrees(atan2(east, north)) % 180, 2)
        features.append({
            "type": "Feature", "id": ref,
            "geometry": {"type": "Point", "coordinates": point},
            "properties": {"class": road_class(highway), "ramp": int(highway.endswith("_link")), "angle": angle},
        })
    for path, collector in overlays.items():
        with open(path, "w", encoding="utf-8") as output:
            json.dump(collector.features(positions.locations), output, separators=(",", ":"))
            output.write("\n")
    if rail_stations_output is not None:
        module_path = Path(__file__).with_name("rail_stations.py")
        spec = importlib.util.spec_from_file_location("rail_stations", module_path)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        with open(rail_stations_output, "w", encoding="utf-8") as output:
            json.dump(module.extract(osm_path), output, separators=(",", ":"))
            output.write("\n")
    return {"type": "FeatureCollection", "features": features}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("osm_pbf")
    parser.add_argument("output")
    parser.add_argument("--bridge-marks", metavar="OUTPUT")
    parser.add_argument("--coastline", metavar="OUTPUT")
    parser.add_argument("--rail-stations", metavar="OUTPUT")
    parser.add_argument("--rail-construction", metavar="OUTPUT")
    parser.add_argument("--rail-electrification", metavar="OUTPUT")
    parser.add_argument("--runways", metavar="OUTPUT")
    args = parser.parse_args()
    data = extract(args.osm_pbf, args.bridge_marks, args.coastline, args.rail_stations,
                   args.rail_construction, args.rail_electrification, args.runways)
    with open(args.output, "w", encoding="utf-8") as output:
        json.dump(data, output, separators=(",", ":"))
        output.write("\n")
    print(f"Exported {len(data['features'])} verified road tunnel portals.")


if __name__ == "__main__":
    main()
