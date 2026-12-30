import type { ExpressionSpecification, SymbolLayerSpecification } from "maplibre-gl";
import { velikostKote, visinskiNapis } from "./visinskeTocke.ts";

const namedPeak = [
	"all",
	["==", ["get", "class"], "peak"],
	["!=", ["coalesce", ["get", "name:latin"], ""], ""],
] satisfies ExpressionSpecification;

export const peakNames: SymbolLayerSpecification = {
	id: "imena_vrhov",
	type: "symbol",
	source: "opendtk",
	"source-layer": "mountain_peak",
	minzoom: 11,
	filter: namedPeak,
	layout: {
		"text-field": ["get", "name:latin"],
		"text-font": ["KlokanTech Noto Sans Regular"],
		"text-size": ["interpolate", ["linear"], ["zoom"], 11, 10, 13, 12, 16, 14],
		"text-anchor": "bottom",
		"text-offset": [0, -0.75],
		"text-justify": "center",
		"text-max-width": 10,
		"text-padding": 1,
		"symbol-sort-key": ["-", 0, ["number", ["get", "ele"], 0]],
		"text-allow-overlap": false,
		"text-ignore-placement": false,
	},
	paint: { "text-color": "#000000" },
};

// The name above the point is independent. A nearby GURS mark can replace
// both the OSM dot and its height without hiding the summit name.
export const peakHeights: SymbolLayerSpecification = {
	id: "visine_vrhov",
	type: "symbol",
	source: "opendtk",
	"source-layer": "mountain_peak",
	minzoom: 12,
	filter: ["all", namedPeak, [">", ["number", ["get", "ele"], 0], 0]],
	layout: {
		...visinskiNapis,
		"icon-image": "kota",
		"icon-size": velikostKote,
		"icon-allow-overlap": false,
		"icon-optional": false,
		"text-optional": false,
		"text-field": ["to-string", ["get", "ele"]],
	},
	paint: { "text-color": "#000000" },
};
