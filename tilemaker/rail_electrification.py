"""Collect explicitly electrified, surface main-track axes for DTK 25 marks."""

from collections import defaultdict, deque


# Match the explicit positive values exported by process.lua, not battery or
# a guessed voltage. Services and non-rail transport have their own signs.
ELECTRIFIED = {"contact_line", "rail", "yes"}
NEGATIVE = {"", "no", "0", "false"}


class RailElectrificationWays:
    def __init__(self):
        self.ways = {}
        self.locations_needed = set()

    def way(self, way):
        tags = way.tags
        if (tags.get("railway") not in ("rail", "narrow_gauge")
                or tags.get("electrified") not in ELECTRIFIED
                or tags.get("service") or tags.get("area") == "yes"
                or tags.get("location") in ("underground", "underwater")
                or any(tags.get(key, "") not in NEGATIVE for key in (
                    "tunnel", "covered", "disused", "abandoned", "construction", "proposed"
                ))):
            return
        refs = [node.ref for node in way.nodes]
        if len(refs) < 2 or refs[0] == refs[-1]:
            # The existing vector-layer export classifies closed ways as areas.
            return
        span = tags.get("bridge", "")
        deck = "bridge" if span not in NEGATIVE | {"proposed", "construction"} or tags.get("man_made") == "bridge" else "ground"
        self.ways[way.id] = (deck, refs)
        self.locations_needed.update(refs)

    def features(self, locations):
        # Merge compatible two-way continuations to avoid rephasing marks at
        # every OSM tag boundary. Never connect gaps, branches or two decks.
        ways = {}
        ends = defaultdict(list)
        interior = set()
        for way_id, (deck, refs) in self.ways.items():
            if not all(ref in locations for ref in refs) or all(locations[ref] == locations[refs[0]] for ref in refs[1:]):
                continue
            ways[way_id] = (deck, refs)
            ends[refs[0]].append(way_id)
            ends[refs[-1]].append(way_id)
            interior.update(refs[1:-1])

        features = []
        for way_id in sorted(ways):
            if way_id not in ways:
                continue
            deck, refs = ways.pop(way_id)
            route = deque(refs)
            for extend_left in (False, True):
                current = way_id
                while True:
                    at = route[0 if extend_left else -1]
                    neighbors = ends[at]
                    if len(neighbors) != 2 or at in interior:
                        break
                    other = neighbors[0] if neighbors[1] == current else neighbors[1]
                    if other not in ways or ways[other][0] != deck:
                        break
                    _, adjacent = ways.pop(other)
                    from_node = adjacent[1:] if adjacent[0] == at else list(reversed(adjacent[:-1]))
                    (route.extendleft if extend_left else route.extend)(from_node)
                    current = other
            features.append({
                "type": "Feature", "id": way_id, "properties": {"deck": deck},
                "geometry": {"type": "LineString", "coordinates": [locations[ref] for ref in route]},
            })
        return {"type": "FeatureCollection", "features": features}
