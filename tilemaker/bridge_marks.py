"""Extract schematic bridge ticks from eligible OSM road ways."""

from collections import defaultdict
from math import atan2, cos, degrees, radians


ROAD_CLASSES = {"motorway", "trunk", "primary", "secondary", "tertiary"}
MINOR = {"unclassified", "residential", "road", "living_street"}
LINKS = {value + "_link" for value in ROAD_CLASSES}
UNPAVED = {"unpaved", "compacted", "dirt", "earth", "fine_gravel", "grass",
           "grass_paver", "gravel", "gravel_turf", "ground", "ice", "mud",
           "pebblestone", "salt", "sand", "snow", "woodchips"}
EXCLUDED_SERVICE = {"driveway", "parking_aisle"}


def _styled(tags):
    highway = tags.get("highway", "")
    if tags.get("area") == "yes" or tags.get("disused") == "yes":
        return None
    ramp = int(highway in LINKS)
    if highway in ROAD_CLASSES or highway in LINKS:
        road_class = highway.removesuffix("_link")
    elif highway in MINOR:
        road_class = "minor"
    elif highway == "service" and tags.get("service", "") not in EXCLUDED_SERVICE:
        road_class = "service"
    else:
        return None
    surface = tags.get("surface", "")
    if surface in UNPAVED and (road_class in ("minor", "service")):
        return None
    result = {"class": road_class, "ramp": ramp}
    if road_class == "service" and tags.get("service"):
        result["service"] = tags["service"]
    return result


def _bridge_kind(tags):
    bridge = tags.get("bridge", "")
    if bridge in ("", "no", "proposed", "construction"):
        return None
    return "viaduct" if bridge == "viaduct" else "bridge"


def _signature(tags, styled, kind):
    # Keep explicitly supplied structural classification and layer distinct;
    # missing values are compatible only with other missing values.
    return (kind, tags.get("bridge", ""), tags.get("bridge:structure", ""),
            tags.get("layer", ""), styled["class"], styled["ramp"],
            styled.get("service", ""))


class BridgeWays:
    """Collect eligible bridge geometries, join unambiguous endpoint chains."""

    def __init__(self):
        self.ways = {}
        self.locations_needed = set()

    def way(self, way):
        tags = way.tags
        styled = _styled(tags)
        kind = _bridge_kind(tags)
        if styled is None or kind is None:
            return
        refs = [node.ref for node in way.nodes]
        if len(refs) < 2 or len(set(refs)) < 2:
            return
        props = dict(styled, kind=kind)
        signature = _signature(tags, styled, kind)
        self.ways[way.id] = (refs, props, signature)
        self.locations_needed.update(refs)

    def features(self, locations):
        # A node can join ways only when exactly two compatible ways meet.
        endpoints = defaultdict(list)
        for wid, (refs, _, signature) in self.ways.items():
            endpoints[refs[0]].append((wid, signature))
            endpoints[refs[-1]].append((wid, signature))
        adjacency = defaultdict(set)
        for ref, hits in endpoints.items():
            if len(hits) == 2 and hits[0][1] == hits[1][1]:
                a, b = hits[0][0], hits[1][0]
                adjacency[a].add(b)
                adjacency[b].add(a)
        unseen = set(self.ways)
        features = []
        for seed in sorted(self.ways):
            if seed not in unseen:
                continue
            component, stack = set(), [seed]
            while stack:
                wid = stack.pop()
                if wid in component:
                    continue
                component.add(wid)
                stack.extend(adjacency[wid] - component)
            unseen.difference_update(component)
            # Keep ambiguous branches separate; a closed chain has no tips.
            if any(len(adjacency[w]) > 2 for w in component):
                chains = [{w} for w in sorted(component)]
            else:
                chains = [component]
            for chain in chains:
                refs = self._ordered_refs(chain)
                if len(refs) < 2 or any(ref not in locations for ref in refs):
                    continue
                props = self.ways[min(chain)][1]
                coords = [locations[ref] for ref in refs]
                features.extend(_ticks(coords, props, min(chain)))
        return {"type": "FeatureCollection", "features": features}

    def _ordered_refs(self, chain):
        if len(chain) == 1:
            return list(self.ways[next(iter(chain))][0])
        ends = defaultdict(list)
        for wid in chain:
            refs = self.ways[wid][0]
            ends[refs[0]].append(wid)
            ends[refs[-1]].append(wid)
        tips = sorted(ref for ref, hits in ends.items() if len(hits) == 1)
        if len(tips) != 2:
            return []
        current, previous, ordered = tips[0], None, []
        while True:
            candidates = [wid for wid in ends[current] if wid != previous]
            if not candidates:
                break
            wid = min(candidates)
            refs = self.ways[wid][0]
            if refs[0] == current:
                segment = refs
            elif refs[-1] == current:
                segment = refs[::-1]
            else:
                return []
            ordered.extend(segment if not ordered else segment[1:])
            next_ref = segment[-1]
            previous, current = wid, next_ref
            if current == tips[1]:
                break
        return ordered if current == tips[1] else []


def _ticks(coords, props, way_id):
    lengths = []
    for a, b in zip(coords, coords[1:]):
        lengths.append(((b[0] - a[0]) * cos(radians((a[1] + b[1]) / 2))) ** 2
                       + (b[1] - a[1]) ** 2)
    lengths = [value ** 0.5 for value in lengths]
    total = sum(lengths)
    if total == 0:
        return []

    def at(fraction):
        target = total * fraction
        consumed = 0.0
        for index, length in enumerate(lengths):
            if length and target <= consumed + length:
                ratio = (target - consumed) / length
                a, b = coords[index], coords[index + 1]
                point = (a[0] + (b[0] - a[0]) * ratio,
                         a[1] + (b[1] - a[1]) * ratio)
                east = (b[0] - a[0]) * cos(radians(point[1]))
                north = b[1] - a[1]
                angle = round(degrees(atan2(east, north)) % 180, 2)
                return point, angle
            consumed += length
        return coords[-1], 0.0

    fractions = (0.1, 0.5, 0.9) if props["kind"] == "viaduct" else (0.1, 0.9)
    output = []
    for index, fraction in enumerate(fractions):
        point, angle = at(fraction)
        output.append({
            "type": "Feature",
            "id": way_id * 4 + index,
            "geometry": {"type": "Point", "coordinates": point},
            "properties": dict(props, angle=angle),
        })
    return output
