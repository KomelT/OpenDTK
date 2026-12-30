import type { ExpressionSpecification, LayerSpecification, LineLayerSpecification, SymbolLayerSpecification } from "maplibre-gl";

import { zelezniskaGradnja, zelezniskeProge, zelezniskiMostovi, zelezniskiPredori } from "./zeleznica";

type LinePaint = NonNullable<LineLayerSpecification["paint"]>;
type Filter = ExpressionSpecification;

const hasClass = (...classes: string[]): Filter =>
	["in", ["get", "class"], ["literal", classes]];
const isRamp: Filter = ["==", ["get", "ramp"], 1];
const isUnpaved: Filter = ["==", ["get", "surface"], "unpaved"];
const isExpressway: Filter = ["all", hasClass("trunk"), ["!", isRamp]];
const isMotorwayConstruction: Filter = ["all", hasClass("motorway_construction"), ["!", isRamp]];
const isRoadConstruction: Filter = ["all", hasClass("motorway_construction", "trunk_construction", "primary_construction", "secondary_construction", "tertiary_construction", "minor_construction", "service_construction", "track_construction", "road_construction", "construction_construction"), ["!", isMotorwayConstruction]];
const roadInk = "#211e19";
const roadYellow = "#f5cb59";
// DTK 25 raster uses a light fill for ordinary roads, including paved roads.
const roadNeutral = "#fffdf5";
const minorAccess: Filter = ["all", hasClass("service"), ["!", ["in", ["get", "service"], ["literal", ["driveway", "parking_aisle"]]]]];
const isRoughTrack: Filter = ["in", ["get", "tracktype"], ["literal", ["grade3", "grade4", "grade5"]]];

const deck = {
	tunnel: ["==", ["get", "brunnel"], "tunnel"],
	ground: ["!", ["in", ["get", "brunnel"], ["literal", ["bridge", "tunnel"]]]],
	bridge: ["==", ["get", "brunnel"], "bridge"],
} satisfies Record<string, Filter>;
type Deck = keyof typeof deck;

interface Road {
	id: string;
	filter: Filter;
	minzoom: number;
	width: number;
	edge: number;
	fill?: string;
}

// Draw from local access to motorway. Road class gives visual hierarchy, not
// pavement or carriageway width. Widths are CSS pixels at map zoom 13
// (approximately 1:25,000 in Slovenia), not estimates of road width in metres.
const roads: Road[] = [
	{ id: "dostopna_cesta", filter: ["all", minorAccess, ["!", isUnpaved]], minzoom: 14, width: 0.9, edge: 0.4 },
	{ id: "lokalna_cesta", filter: ["all", hasClass("minor"), ["!", isUnpaved]], minzoom: 11, width: 1.3, edge: 0.55 },
	{ id: "regionalna_cesta_nizji_rang", filter: ["all", hasClass("tertiary"), ["!", isRamp]], minzoom: 11, width: 1.65, edge: 0.65 },
	{ id: "prikljucek", filter: ["all", hasClass("motorway", "trunk", "primary", "secondary", "tertiary"), isRamp], minzoom: 10, width: 1.45, edge: 0.65 },
	{ id: "regionalna_cesta", filter: ["all", hasClass("secondary"), ["!", isRamp]], minzoom: 9, width: 2.15, edge: 0.72 },
	{ id: "glavna_cesta", filter: ["all", hasClass("primary"), ["!", isRamp]], minzoom: 8, width: 2.7, edge: 0.8 },
	{ id: "hitra_cesta", filter: isExpressway, minzoom: 7, width: 3.1, edge: 0.85, fill: roadYellow },
	{ id: "avto_cesta", filter: ["all", hasClass("motorway"), ["!", isRamp]], minzoom: 6, width: 3.7, edge: 0.95, fill: roadYellow },
];

interface Trail {
	id: string;
	filter: Filter;
	width: number;
	minzoom?: number;
	dash?: number[];
	cap?: "round" | "butt";
}

const trails: Trail[] = [
	{ id: "pespot", filter: ["all", hasClass("path"), ["!=", ["get", "subclass"], "platform"]], width: 0.88, dash: [0.2, 3.2] },
	{ id: "lokalna_neutrjena", filter: ["all", hasClass("minor"), isUnpaved], width: 1.2 },
	{ id: "dostopna_neutrjena", filter: ["all", minorAccess, isUnpaved], width: 0.9, minzoom: 14 },
	{ id: "slabsi_kolovoz", filter: ["all", hasClass("track"), isRoughTrack], width: 1.1, dash: [20, 3], cap: "butt" },
	{ id: "kolovoz", filter: ["all", hasClass("track"), ["!", isRoughTrack]], width: 1.15 },
];

const width = (pixels: number): LinePaint["line-width"] =>
	["interpolate", ["linear"], ["zoom"], 8, pixels * 0.4, 13, pixels, 17, pixels * 1.65];

const lineFilter = (level: Deck, filter: Filter): Filter =>
	["all", ["==", ["geometry-type"], "LineString"], deck[level], filter];

function line(
	id: string, level: Deck, filter: Filter, minzoom: number,
	paint: LinePaint, cap: "round" | "butt" = "round",
): LineLayerSpecification {
	return {
		id: level === "ground" ? id : `${id}_${level === "bridge" ? "most" : "predor"}`,
		type: "line",
		source: "opendtk",
		"source-layer": "transportation",
		minzoom,
		filter: lineFilter(level, filter),
		layout: { "line-cap": cap, "line-join": "round" },
		paint,
	};
}

// DTK 25, p. 1: the black disc sits behind the yellow expressway stroke.
function expresswayMark(level: "ground" | "bridge"): LineLayerSpecification {
	return line("hitra_cesta_znak", level, isExpressway, 11, {
		"line-color": roadInk,
		"line-width": width(7.5),
		"line-dasharray": [0.05, 22],
	});
}

// DTK 25, p. 2: two dashed edges; a motorway in construction also has a solid centre.
function constructionLayers(level: Deck): LineLayerSpecification[] {
	const paint: LinePaint = {
		"line-color": roadInk,
		"line-width": width(0.65),
		"line-dasharray": [6, 2.8],
	};
	return [
		line("cesta_v_gradnji", level, isRoadConstruction, 11, { ...paint, "line-gap-width": width(1.7) }, "butt"),
		line("avto_cesta_v_gradnji_rob", level, isMotorwayConstruction, 9, { ...paint, "line-gap-width": width(3.1) }, "butt"),
		line("avto_cesta_v_gradnji_os", level, isMotorwayConstruction, 9, { "line-color": roadInk, "line-width": width(0.55) }, "butt"),
	];
}

function roadLayers(level: "ground" | "bridge"): LineLayerSpecification[] {
	const bridge = level === "bridge";
	const cap = bridge ? "butt" : "round";
	// Put all surface fills above all surface edges so connected roads share a
	// clean junction. For bridges, casing and fill are above the ground deck.
	return [
		...roads.map((road) => line(`${road.id}_rob`, level, road.filter, road.minzoom, {
			"line-color": roadInk,
			"line-width": width(road.width + 2 * road.edge + (bridge ? 0.8 : 0)),
		}, cap)),
		expresswayMark(level),
		...roads.map((road) => line(road.id, level, road.filter, road.minzoom, {
			"line-color": road.fill ?? roadNeutral,
			"line-width": width(road.width),
		}, cap)),
	];
}

function trailLayers(level: "ground" | "bridge"): LineLayerSpecification[] {
	return trails.flatMap(({ id, filter, width: pixels, minzoom = 12, dash, cap }) => {
		const mark = line(id, level, filter, minzoom, {
			"line-color": roadInk,
			"line-width": width(pixels),
			...(dash ? { "line-dasharray": dash } : {}),
		}, cap);
		return level === "bridge" ? [
			line(`${id}_rob`, level, filter, minzoom, {
				"line-color": "#fffdf4",
				"line-width": width(pixels + 1.6),
			}, "butt"),
			mark,
		] : [mark];
	});
}

function transverseMark(
	road: Road, id: string, source: "cestni_portali" | "cestni_mostovi", minzoom: number, length: number,
): SymbolLayerSpecification {
	// The horizontal glyph is about 17 px wide at text size 24.
	const size = length * (24 / 17);
	return {
		id,
		type: "symbol",
		source,
		minzoom,
		filter: road.filter,
		layout: {
			"text-field": "─",
			"text-font": ["KlokanTech Noto Sans Regular"],
			"text-size": ["interpolate", ["linear"], ["zoom"], 8, size * 0.4, 13, size, 17, size * 1.65],
			"text-rotate": ["number", ["get", "angle"], 0],
			"text-rotation-alignment": "map",
			"text-pitch-alignment": "map",
			"text-allow-overlap": true,
			"text-ignore-placement": true,
		},
		paint: { "text-color": roadInk },
	};
}

// DTK 25, p. 2: thin crossbars mark the real transition into a tunnel.
// The overlay contains source OSM nodes, not endpoints introduced by MVT clipping.
function tunnelPortal(road: Road): SymbolLayerSpecification {
	return transverseMark(road, `${road.id}_portal`, "cestni_portali", 12, road.width + 2.8);
}

// DTK 25, p. 2: two ticks for a road bridge, three for a viaduct.
// Draw below the road band so the ticks extend beyond it without cutting across the fill.
function bridgeMark(road: Road): SymbolLayerSpecification {
	const casing = road.width + 2 * road.edge + 0.8;
	return transverseMark(road, `${road.id}_oznaka_most`, "cestni_mostovi", Math.max(12, road.minzoom), casing + 3.2);
}

// DTK 25, p. 1: the key gives lifts and funiculars a shared sign.
// Keep one axis per feature, with a lighter stroke and smaller marks on minor lifts.
const nadzemna = ["!=", ["get", "brunnel"], "tunnel"] satisfies Filter;
const jeMost = ["==", ["get", "brunnel"], "bridge"] satisfies Filter;
const vzpenjacaFilter = ["all", hasClass("rail"), ["==", ["get", "subclass"], "funicular"]] satisfies Filter;

function aerialway(...subclasses: string[]): Filter {
	return ["all", hasClass("aerialway"), nadzemna,
		["in", ["get", "subclass"], ["literal", subclasses]]];
}

function lift(
	id: string, markId: string | null, filter: Filter, minzoom: number, stroke: number, markSize = 1,
): Array<LineLayerSpecification | SymbolLayerSpecification> {
	const source = {
		source: "opendtk",
		"source-layer": "transportation",
		minzoom,
		filter: ["all", ["==", ["geometry-type"], "LineString"], filter] satisfies Filter,
	};
	const route: LineLayerSpecification = {
		...source,
		id,
		type: "line",
		layout: { "line-cap": "butt", "line-join": "round" },
		paint: { "line-color": roadInk, "line-width": width(stroke) },
	};
	if (markId === null) return [route];
	return [route, {
		...source,
		id: markId,
		type: "symbol",
		layout: {
			"symbol-placement": "line",
			"symbol-spacing": 55,
			"icon-image": "kabina_zicnice",
			"icon-size": ["interpolate", ["linear"], ["zoom"], 12, 0.85 * markSize, 13, markSize, 17, 1.4 * markSize],
			"icon-rotation-alignment": "map",
			"icon-pitch-alignment": "map",
			"icon-keep-upright": true,
			"icon-allow-overlap": true,
			"icon-ignore-placement": true,
		},
	}];
}

const zicnice = [
	...lift("smucarski_trak", null, aerialway("magic_carpet"), 14, 0.65),
	...lift("tovorna_zicnica", "oznake_tovorne_zicnice", aerialway("goods"), 14, 0.65, 0.75),
	...lift("vlecnica", "oznake_vlecnice", aerialway("drag_lift", "t-bar", "j-bar", "platter", "rope_tow"), 13, 0.65, 0.75),
	...lift("sedeznica", "oznake_sedeznice", aerialway("chair_lift"), 12, 0.75, 0.85),
	...lift("kabinska_zicnica", "kabine_zicnice", aerialway("cable_car", "gondola", "mixed_lift"), 12, 0.85),
];

export const transportation: LayerSpecification[] = [
	// All road tunnels, including motorways, have two edges and no fill.
	// Neither the yellow surface fill nor expressway discs run into the tunnel.
	...constructionLayers("tunnel"),
	...roads.map((road) => line(road.id, "tunnel", road.filter, road.minzoom, {
		"line-color": roadInk,
		"line-width": width(0.6),
		"line-gap-width": width(road.width),
	}, "butt")),
	...trails.map((trail) => line(trail.id, "tunnel", trail.filter, trail.minzoom ?? 12, {
		"line-color": "#797164",
		"line-width": width(trail.width),
		"line-dasharray": [2.4, 2.2],
	}, "butt")),
	...zelezniskiPredori,
	line("vzpenjaca", "tunnel", vzpenjacaFilter, 12, {
		"line-color": roadInk, "line-width": width(0.5), "line-gap-width": width(0.85),
	}, "butt"),
	...zelezniskaGradnja("ground"),
	...zelezniskeProge,
	...lift("vzpenjaca", "oznake_vzpenjace", ["all", vzpenjacaFilter, nadzemna, ["!", jeMost]], 12, 0.85),
	...trailLayers("ground"),
	...constructionLayers("ground"),
	...roadLayers("ground"),
	...roads.filter((road) => road.id !== "dostopna_cesta" && road.id !== "lokalna_cesta").map(tunnelPortal),
	...zelezniskaGradnja("bridge"),
	...zelezniskiMostovi,
	...lift("vzpenjaca_most", "oznake_vzpenjace_most", ["all", vzpenjacaFilter, jeMost], 12, 0.85),
	...constructionLayers("bridge"),
	...trailLayers("bridge"),
	...roads.map(bridgeMark),
	...roadLayers("bridge"),
	...zicnice,
];
