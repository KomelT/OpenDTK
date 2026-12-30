import type { ExpressionSpecification, FillLayerSpecification, LineLayerSpecification, SymbolLayerSpecification } from "maplibre-gl";
import { brnikAip, brnikTaxiwayOutlineLayers } from "../data/brnik-aip.ts";

// DTK 25, p. 2: the upright airplane identifies the mapped aerodrome,
// independently of the direction or number of its runways.
export const letalisce: SymbolLayerSpecification = {
	id: "letalisce",
	type: "symbol",
	source: "opendtk",
	"source-layer": "aerodrome_label",
	minzoom: 12,
	filter: ["==", ["geometry-type"], "Point"],
	layout: {
		"icon-image": "letalisce",
		"icon-size": ["interpolate", ["linear"], ["zoom"], 12, 0.75, 13, 0.88, 17, 1.2],
		"icon-rotation-alignment": "map",
		"icon-allow-overlap": true,
		"text-field": ["coalesce", ["get", "name:latin"], ""],
		"text-font": ["KlokanTech Noto Sans Regular"],
		"text-size": ["interpolate", ["linear"], ["zoom"], 12, 10, 14, 12, 17, 14],
		"text-anchor": "left",
		"text-offset": [0.65, 0],
		"text-optional": true,
	},
	paint: {
		"text-color": "#211e19",
		"text-halo-color": "#fffdf5",
		"text-halo-width": 0.8,
	},
};

// Draw the measured outline, not a centerline with an assumed width. The
// airport glyph is independent; it can sit beside a continuous outline.
export const letaliskaSteza: LineLayerSpecification = {
	id: "letaliska_steza",
	type: "line",
	source: "letaliske_steze",
	minzoom: 12,
	filter: ["==", ["geometry-type"], "Polygon"],
	layout: { "line-join": "miter" },
	paint: {
		"line-color": "#211e19",
		"line-width": ["interpolate", ["linear"], ["zoom"], 12, 0.6, 13, 0.8, 17, 1.15],
	},
};

// AIP widths apply to exact OSM refs at LJLJ only. The box is a scope
// filter, not an airport boundary or a source of cartographic geometry.
const brnikArea = {
	type: "Polygon",
	coordinates: [[[14.43, 46.204], [14.49, 46.204], [14.49, 46.245], [14.43, 46.245], [14.43, 46.204]]],
} as const;
const taxiwayAxis = ["all", ["==", ["get", "class"], "taxiway"], ["==", ["geometry-type"], "LineString"]] satisfies ExpressionSpecification;
const aipRefs = Object.keys(brnikAip.widthsMetres);
const brnikMeasured = ["all", ["in", ["get", "ref"], ["literal", aipRefs]], ["within", brnikArea]] satisfies ExpressionSpecification;
const widthMetres = ["number", ["get", ["to-string", ["get", "ref"]], ["literal", brnikAip.widthsMetres]], 0] satisfies ExpressionSpecification;
const pixelsPerMetre = (zoom: number) => 512 * 2 ** zoom / (2 * Math.PI * 6378137 * Math.cos(46.225 * Math.PI / 180));

// Draw an outlined band to scale from the OSM axis and published width.
// Round joins approximate the edges at bends without asserting surveyed geometry.
function voznaStezaBrnik(border: boolean): LineLayerSpecification {
	const edge = border ? 1.15 : 0;
	return {
		id: brnikTaxiwayOutlineLayers[border ? 0 : 1],
		type: "line",
		source: "opendtk",
		"source-layer": "aeroway",
		minzoom: 12,
		filter: ["all", taxiwayAxis, brnikMeasured],
		layout: { "line-cap": "butt", "line-join": "round" },
		paint: {
			"line-color": border ? "#39352f" : "#ffffff",
			"line-width": ["interpolate", ["exponential", 2], ["zoom"],
				12, ["+", ["*", pixelsPerMetre(12), widthMetres], edge],
				22, ["+", ["*", pixelsPerMetre(22), widthMetres], edge],
			],
		},
	};
}

// Other OSM taxiways are mapped only as axes with no confirmed width.
const voznaSteza: LineLayerSpecification = {
	id: "vozna_steza",
	type: "line",
	source: "opendtk",
	"source-layer": "aeroway",
	minzoom: 12,
	filter: ["all", taxiwayAxis, ["!", brnikMeasured]],
	layout: { "line-cap": "butt", "line-join": "round" },
	paint: {
		"line-color": "#39352f",
		"line-width": ["interpolate", ["linear"], ["zoom"], 12, 0.55, 13, 0.85, 17, 1.25],
	},
};

function letaliskaPloskev(id: string, kind: "taxiway" | "apron"): FillLayerSpecification {
	return {
		id,
		type: "fill",
		source: "opendtk",
		"source-layer": "aeroway",
		minzoom: 12,
		filter: ["all", ["==", ["get", "class"], kind], ["==", ["geometry-type"], "Polygon"]],
		paint: { "fill-color": "#ffffff", "fill-outline-color": "#514a40" },
	};
}

const letaliskaStezaPolnilo: FillLayerSpecification = {
	id: "letaliska_steza_polnilo",
	type: "fill",
	source: letaliskaSteza.source,
	minzoom: letaliskaSteza.minzoom,
	filter: letaliskaSteza.filter,
	// Hide connecting taxiway axes where they extend to the runway centerline.
	paint: { "fill-color": "#ffffff" },
};

export const letaliskePovrsine = [
	voznaSteza,
	voznaStezaBrnik(true),
	voznaStezaBrnik(false),
	letaliskaPloskev("vozna_steza_ploskev", "taxiway"),
	letaliskaPloskev("letaliska_ploscad", "apron"),
	letaliskaStezaPolnilo,
	letaliskaSteza,
];
