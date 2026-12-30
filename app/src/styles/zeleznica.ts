import type { ExpressionSpecification, LineLayerSpecification, SymbolLayerSpecification } from "maplibre-gl";

type Paint = NonNullable<LineLayerSpecification["paint"]>;
type Filter = ExpressionSpecification;
type Deck = "teren" | "predor" | "most";

const ink = "#211e19";
const scale = (pixels: number): ExpressionSpecification =>
	["interpolate", ["linear"], ["zoom"], 8, pixels * 0.4, 13, pixels, 17, pixels * 1.65];
const railway = ["all", ["==", ["get", "class"], "rail"],
	["in", ["get", "subclass"], ["literal", ["rail", "narrow_gauge", "preserved"]]],
] satisfies Filter;
const tram = ["all", ["==", ["get", "class"], "transit"], ["==", ["get", "subclass"], "tram"]] satisfies Filter;
const service = ["has", "service"] satisfies Filter;
const deckFilter = {
	teren: ["!", ["in", ["get", "brunnel"], ["literal", ["bridge", "tunnel"]]]],
	predor: ["==", ["get", "brunnel"], "tunnel"],
	most: ["==", ["get", "brunnel"], "bridge"],
} satisfies Record<Deck, Filter>;

function railLine(id: string, deck: Deck, filter: Filter, minzoom: number, paint: Paint): LineLayerSpecification {
	return {
		id: deck === "teren" ? id : `${id}_${deck}`,
		type: "line",
		source: "opendtk",
		"source-layer": "transportation",
		minzoom,
		filter: ["all", ["==", ["geometry-type"], "LineString"], deckFilter[deck], filter],
		layout: { "line-cap": "butt", "line-join": "round" },
		paint: { "line-color": ink, ...paint },
	};
}

const main = ["all", railway, ["!", service]] satisfies Filter;
const side = ["all", railway, service] satisfies Filter;
// A separately mapped OSM track gets the basic tick, even when the tiles do
// not carry a count. Only an explicit count of two enables the paired sign.
const basicTick = ["any", ["!", ["has", "tracks"]], ["==", ["get", "tracks"], 1]] satisfies Filter;
const doubleTick = ["==", ["get", "tracks"], 2] satisfies Filter;

// DTK 25, p. 1: a one-sided zigzag arrow supplements the existing rail ticks.
// Find anchors on the verified surface geometry, not on all rails or sidings.
function elektrifikacija(deck: "teren" | "most"): SymbolLayerSpecification {
	return {
		id: deck === "most" ? "elektrifikacija_most" : "elektrifikacija",
		type: "symbol",
		source: "elektrificirane_proge",
		minzoom: 12,
		filter: ["==", ["get", "deck"], deck === "most" ? "bridge" : "ground"],
		layout: {
			"symbol-placement": "line",
			"symbol-spacing": 90,
			"icon-image": "elektrifikacija",
			"icon-size": scale(1),
			"icon-rotation-alignment": "map",
			"icon-pitch-alignment": "map",
			"icon-keep-upright": true,
			// Neighboring tracks can otherwise put arrows right on top of each other.
			"icon-padding": 7,
		},
	};
}

function surface(deck: "teren" | "most"): Array<LineLayerSpecification | SymbolLayerSpecification> {
	return [
		...(deck === "most" ? [
			railLine("zeleznica_rob", deck, main, 9, { "line-color": "#fffdf5", "line-width": scale(3.2) }),
			railLine("industrijski_tir_rob", deck, side, 14, { "line-color": "#fffdf5", "line-width": scale(2.4) }),
		] : []),
		railLine("industrijski_tir", deck, side, 14, { "line-width": scale(0.85) }),
		railLine("zelezniska_proga", deck, main, 9, { "line-width": scale(1.7) }),
		// The key gives the form of the mark; the Bohinj reference raster gives
		// its cadence (~4 px at map z13). Dash units are multiples of 4.5 px.
		railLine("enotirna_oznaka", deck, ["all", main, basicTick], 12,
			{ "line-width": scale(4.5), "line-dasharray": [0.2, 0.7] }),
		railLine("dvotirna_oznaka", deck, ["all", main, doubleTick], 12,
			{ "line-width": scale(4.5), "line-dasharray": [0.2, 0.25, 0.2, 0.55] }),
		elektrifikacija(deck),
		// Tramway is the one-sided comb from p. 1. Do not mix in subway,
		// light rail or funicular merely because they share a tile class.
		railLine("tramvajska_proga", deck, tram, 13, { "line-width": scale(0.8) }),
		railLine("tramvajska_proga_oznaka", deck, tram, 13,
			{ "line-width": scale(2.6), "line-offset": scale(1.25), "line-dasharray": [0.3, 1.5] }),
	];
}

export const zelezniskiPredori = [
	railLine("zelezniska_proga", "predor", main, 9, { "line-width": scale(0.5), "line-gap-width": scale(1.35) }),
	railLine("industrijski_tir", "predor", side, 14, { "line-width": scale(0.45), "line-gap-width": scale(0.8) }),
];
export const zelezniskeProge = surface("teren");
export const zelezniskiMostovi = surface("most");

// DTK 25, p. 1: a broken rail axis with a transverse tick on the dark dash.
// Specify both patterns in screen pixels at z13, then convert to each line's
// own width units so their periods stay in phase at other zooms too.
const gradnjaDash = [10.2, 3.4];
const gradnjaTick = [0, 4.7, 0.8, 8.1];

export function zelezniskaGradnja(deck: "ground" | "bridge"): LineLayerSpecification[] {
	const suffix = deck === "bridge" ? "_most" : "";
	const line = (id: string, width: number, pattern: number[], color = ink): LineLayerSpecification => ({
		id: `${id}${suffix}`,
		type: "line",
		source: "zelezniska_gradnja",
		minzoom: 12,
		filter: ["==", ["get", "deck"], deck],
		layout: { "line-cap": "butt", "line-join": "round" },
		paint: { "line-color": color, "line-width": scale(width), "line-dasharray": pattern.map((n) => n / width) },
	});
	return [
		...(deck === "bridge" ? [line("proga_v_gradnji_rob", 3.2, gradnjaDash, "#fffdf5")] : []),
		line("proga_v_gradnji", 1.7, gradnjaDash),
		line("proga_v_gradnji_oznaka", 4.5, gradnjaTick),
	];
}
