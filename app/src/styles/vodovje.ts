import type { ExpressionSpecification, LayerSpecification, LineLayerSpecification, SymbolLayerSpecification } from "maplibre-gl";

// DTK 25, p. 3: blue-violet water and a darker bank/line. Keep the
// palette from the key rather than the lighter blue of the reference raster.
const waterFill = "#aab6d7";
const waterInk = "#2d2a74";

// River/stream/canal describe function, not width. Use the single-line
// fallback when no polygon is present; never infer a 5 m or 10 m class.
const surfaceWaterway = [
	"all",
	["==", ["geometry-type"], "LineString"],
	["in", ["get", "class"], ["literal", ["river", "stream", "canal"]]],
	["!=", ["get", "brunnel"], "tunnel"],
] satisfies ExpressionSpecification;
const intermittent = ["==", ["get", "intermittent"], 1] satisfies ExpressionSpecification;
const hasName = ["!=", ["coalesce", ["get", "name:latin"], ""], ""] satisfies ExpressionSpecification;

function waterway(intermittentFlow: boolean): LineLayerSpecification {
	return {
		id: intermittentFlow ? "vodotok_obcasni" : "vodotok",
		type: "line",
		source: "opendtk",
		"source-layer": "waterway",
		filter: ["all", surfaceWaterway, intermittentFlow ? intermittent : ["!", intermittent]],
		layout: { "line-cap": intermittentFlow ? "butt" : "round", "line-join": "round" },
		paint: {
			"line-color": waterInk,
			"line-width": ["interpolate", ["linear"], ["zoom"], 8, 0.45, 13, 1, 16, 1.45],
			...(intermittentFlow ? { "line-dasharray": [8, 2] } : {}),
		},
	};
}

export const vodovje: LayerSpecification[] = [
	waterway(false),
	waterway(true),
	// Prepared from OSM natural=coastline ways outside MBTiles. This is a
	// generic coastline line only; it does not guess which side is sea.
	{
		id: "obala",
		type: "line",
		source: "coastline",
		minzoom: 7,
		layout: { "line-cap": "round", "line-join": "round" },
		paint: {
			"line-color": waterInk,
			"line-width": ["interpolate", ["linear"], ["zoom"], 7, 0.55, 13, 1, 16, 1.4],
		},
	},
	// Opaque polygons cover centerlines wherever banks were mapped in OSM.
	{
		id: "vodovje",
		type: "fill",
		source: "opendtk",
		"source-layer": "water",
		filter: ["==", ["geometry-type"], "Polygon"],
		paint: { "fill-color": waterFill, "fill-outline-color": waterInk },
	},
];

// Name mapped water surfaces at the exported label point. River centerlines
// can cross lakes; use them for names only once we can exclude those sections.
export const imenaVodovja: SymbolLayerSpecification[] = [
	{
		id: "imena_vodnih_povrsin",
		type: "symbol",
		source: "opendtk",
		"source-layer": "water_name",
		minzoom: 14,
		filter: ["all", ["==", ["geometry-type"], "Point"], ["==", ["get", "class"], "lake"], hasName],
		layout: {
			"text-field": ["get", "name:latin"],
			"text-font": ["KlokanTech Noto Sans Italic"],
			"text-size": ["interpolate", ["linear"], ["zoom"], 14, 13, 17, 16],
		},
		paint: {
			"text-color": waterInk,
			"text-halo-color": "#ffffff",
			"text-halo-width": 0.8,
		},
	},
];
