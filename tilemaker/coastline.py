"""Collect authoritative OSM coastline lines without guessing sea boundaries."""


class CoastlineWays:
    def __init__(self):
        self.ways = {}
        self.locations_needed = set()

    def way(self, way):
        if way.tags.get("natural") != "coastline":
            return
        refs = [node.ref for node in way.nodes]
        if len(set(refs)) < 2:
            return
        self.ways[way.id] = refs
        self.locations_needed.update(refs)

    def features(self, locations):
        # Do not close an open or incomplete shoreline along the extract edge.
        features = [
            {"type": "Feature", "id": way_id, "properties": {},
             "geometry": {"type": "LineString", "coordinates": [locations[ref] for ref in refs]}}
            for way_id, refs in sorted(self.ways.items())
            if all(ref in locations for ref in refs)
        ]
        return {"type": "FeatureCollection", "features": features}
