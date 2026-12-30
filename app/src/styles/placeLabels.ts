import type { SymbolLayerSpecification } from "maplibre-gl";

function placeLabel(
	id: string,
	classes: string[],
	minzoom: number,
	sizeAt13: number,
	prominent = false,
): SymbolLayerSpecification {
	return {
		id,
		type: "symbol",
		source: "opendtk",
		"source-layer": "place",
		minzoom,
		filter: [
			"all",
			["in", ["get", "class"], ["literal", classes]],
			["!=", ["coalesce", ["get", "name:latin"], ""], ""],
		],
		layout: {
			"text-field": ["get", "name:latin"],
			"text-font": [prominent ? "KlokanTech Noto Sans Bold" : "KlokanTech Noto Sans Regular"],
			"text-transform": prominent ? "uppercase" : "none",
			"text-size": ["interpolate", ["linear"], ["zoom"], minzoom, sizeAt13 - 2, 13, sizeAt13, 16, sizeAt13 + 2],
			"text-variable-anchor": ["center", "top", "bottom", "left", "right"],
			"text-radial-offset": 0.4,
			"text-justify": "auto",
			"text-max-width": 12,
			"text-padding": 3,
			// Lower numeric ranks (when exported) get first choice of space.
			...(prominent ? { "symbol-sort-key": ["number", ["get", "rank"], 11] } : {}),
		},
		paint: {
			"text-color": "#171717",
			"text-halo-color": "#fff",
			"text-halo-width": 1,
		},
	};
}

// Draw large settlements last so MapLibre places them before smaller labels.
export const placeLabels = [
	placeLabel("imena-zaselkov-in-delov-naselij", ["hamlet", "suburb", "quarter", "neighbourhood"], 12, 11),
	placeLabel("imena-vasi", ["village"], 9, 13),
	placeLabel("imena-manjsih-mest", ["town"], 7, 16, true),
	placeLabel("imena-mest", ["city"], 5, 19, true),
];
