import type { SymbolLayerSpecification } from "maplibre-gl";

type SymbolLayout = NonNullable<SymbolLayerSpecification["layout"]>;

// A centered line under the map symbol. MapLibre lays out the icon and the
// number as one feature, so a lower-priority spot height can't leave a stray dot.
export const visinskiNapis = {
	"text-font": ["KlokanTech Noto Sans Regular"],
	"text-size": ["interpolate", ["linear"], ["zoom"], 12, 10, 13, 11, 16, 13],
	"text-anchor": "top",
	"text-offset": [0, 0.65],
	"text-padding": 1,
	"text-allow-overlap": false,
	"text-ignore-placement": false,
} satisfies SymbolLayout;

export const velikostKote: SymbolLayout["icon-size"] = ["interpolate", ["linear"], ["zoom"], 12, 0.7, 13, 1, 16, 1.3];

// DTK 25 p. 2: solid dot; p. 4: triangle with a central dot. The GURS marks
// remain visible even if a number collides. Their icons reserve space so that
// they take precedence over a co-located OSM dot.
export const visinskeTocke: SymbolLayerSpecification[] =
	(["kota", "sedlo", "trigonometricna_tocka"] as const).map((kind) => ({
		id: kind,
		type: "symbol",
		source: "visinske_tocke",
		minzoom: 12,
		filter: ["==", "vrsta", kind],
		layout: {
			...visinskiNapis,
			"icon-image": kind,
			"icon-size": kind === "kota" ? velikostKote : kind === "sedlo" ? 0.8 : ["interpolate", ["linear"], ["zoom"], 12, 0.6, 13, 0.75, 16, 1],
			"icon-allow-overlap": true,
			"icon-ignore-placement": false,
			"text-optional": true,
			"text-field": ["get", "napis"],
		},
		paint: { "text-color": "#000000" },
	}));
