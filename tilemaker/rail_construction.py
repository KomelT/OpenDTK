"""Collect surface railway construction from ways in the cached OSM extract."""

RAIL_TYPES = {"rail", "narrow_gauge"}
INACTIVE = {"", "no"}


class RailConstructionWays:
    def __init__(self):
        self.ways = {}
        self.locations_needed = set()

    def way(self, way):
        tags = way.tags
        if (tags.get("railway") != "construction" or tags.get("area") == "yes"
                or tags.get("location") in ("underground", "underwater")
                or any(tags.get(key, "") not in INACTIVE for key in ("tunnel", "covered"))):
            return
        # Require a track, not a tramway, proposed railway or unrelated works.
        types = {tags.get(key, "") for key in ("construction", "construction:railway")} - {""}
        if not types or not types <= RAIL_TYPES:
            return
        refs = [node.ref for node in way.nodes]
        if len(set(refs)) < 2:
            return
        deck = "bridge" if tags.get("bridge", "") not in INACTIVE else "ground"
        self.ways[way.id] = (deck, refs)
        self.locations_needed.update(refs)

    def features(self, locations):
        features = []
        for way_id, (deck, refs) in sorted(self.ways.items()):
            if not all(ref in locations for ref in refs):
                continue
            coords = [locations[ref] for ref in refs]
            if all(coord == coords[0] for coord in coords[1:]):
                continue
            features.append({
                "type": "Feature", "id": way_id, "properties": {"deck": deck},
                "geometry": {"type": "LineString", "coordinates": coords},
            })
        return {"type": "FeatureCollection", "features": features}
