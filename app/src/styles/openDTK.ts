import type {
	LayerSpecification,
	StyleSpecification,
} from "react-map-gl/maplibre";

import { brnikAip } from "../data/brnik-aip";
import { d48Grid, koordinatnaMreza } from "./koordinatnaMreza";
import { letalisce, letaliskePovrsine } from "./letalstvo";
import { placeLabels } from "./placeLabels";
import { transportation } from "./transportation";
import { imenaVodovja, vodovje } from "./vodovje";
import { visinskeTocke } from "./visinskeTocke";
import { peakHeights, peakNames } from "./peakNames";

// Documentation: https://maplibre.org/maplibre-style-spec/

export const openDTK: StyleSpecification = {
	version: 8,
	name: "OpenDTK",
	sources: {
		opendtk: {
			type: "vector",
			url: `${import.meta.env.VITE_TILEMAKER_SERVER_URL}/spec.json`,
			attribution: `© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> · Plastnice: <a href="https://www.e-prostor.gov.si/">GURS</a> · Širine voznih stez Brnik: <a href="${brnikAip.url}">AIP Slovenija</a>`,
		},
		cestni_portali: {
			type: "geojson",
			data: `${import.meta.env.VITE_TILEMAKER_SERVER_URL}/cestni-portali.geojson`,
		},
		cestni_mostovi: {
			type: "geojson",
			data: `${import.meta.env.VITE_TILEMAKER_SERVER_URL}/cestni-mostovi.geojson`,
		},
		koordinatna_mreza: {
			type: "geojson",
			data: d48Grid,
			tolerance: 0.1,
		},
		coastline: {
			type: "geojson",
			data: `${import.meta.env.VITE_TILEMAKER_SERVER_URL}/coastline.geojson`,
		},
		elektrificirane_proge: {
			type: "geojson",
			data: `${import.meta.env.VITE_TILEMAKER_SERVER_URL}/elektrificirane-proge.geojson`,
			tolerance: 0.1,
		},
		letaliske_steze: {
			type: "geojson",
			data: `${import.meta.env.VITE_TILEMAKER_SERVER_URL}/letaliske-steze.geojson`,
			tolerance: 0.1,
		},
		zelezniska_gradnja: {
			type: "geojson",
			data: `${import.meta.env.VITE_TILEMAKER_SERVER_URL}/zelezniske-proge-v-gradnji.geojson`,
		},
		zelezniske_postaje: {
			type: "geojson",
			data: `${import.meta.env.VITE_TILEMAKER_SERVER_URL}/zelezniske-postaje.geojson`,
		},
		visinske_tocke: {
			type: "geojson",
			data: `${import.meta.env.VITE_TILEMAKER_SERVER_URL}/visinske-tocke.geojson`,
			attribution: '<a href="https://www.e-prostor.gov.si/dostopi/javni-dostop/">GURS – DTK 25, DMR 1 m, DTM (DVIR pri točki)</a>',
		},
	},
	sprite: `${window.location.origin}${import.meta.env.BASE_URL}sprites/dtk25`,
	glyphs: `${import.meta.env.VITE_TILEMAKER_SERVER_URL}/fonts/{fontstack}/{range}.pbf`,
	layers: [
		{
			id: "ozadje",
			type: "background",
			paint: {
				"background-color": "#fff",
			},
		},
	],
};

// Terrain types
openDTK.layers.push(
	...([
		{
			id: "gozd",
			type: "fill",
			source: "opendtk",
			"source-layer": "landcover",
			filter: ["==", "class", "wood"],
			paint: {
				"fill-color": "#d7e7c1",
				"fill-outline-color": "#d7e9ca",
			},
		},
	] as LayerSpecification[]),
);

// DTK 25: solid contours every 10 m, with a heavier line every 50 m.
// Suppress the 10 m lines in overview zooms to keep steep slopes legible.
openDTK.layers.push(
	...([
		{
			id: "plastnica",
			minzoom: 12,
			type: "line",
			source: "opendtk",
			"source-layer": "contour",
			filter: ["all", ["==", "equidistance", 10]],
			paint: {
				"line-color": "#bda754",
				"line-width": ["interpolate", ["linear"], ["zoom"], 12, 0.4, 16, 1],
			},
		},
		{
			id: "glavna-plastnica",
			minzoom: 10,
			type: "line",
			source: "opendtk",
			"source-layer": "contour",
			filter: ["all", ["==", "equidistance", 50]],
			paint: {
				"line-color": "#bda754",
				"line-width": ["interpolate", ["linear"], ["zoom"], 10, 0.6, 16, 1.5],
			},
		},
		{
			id: "glavna-plastnica-text",
			minzoom: 13,
			type: "symbol",
			source: "opendtk",
			"source-layer": "contour",
			filter: ["all", ["==", "equidistance", 50]],
			layout: {
				"text-field": "{z}",
				"symbol-placement": "line",
				"text-size": 12,
				"text-font": ["KlokanTech Noto Sans Regular"],
				"text-allow-overlap": false,
			},
			paint: {
				"text-color": "#8d7434",
				"text-halo-color": "#ffffff",
				"text-halo-width": 1,
			},
		},
	] as LayerSpecification[]),
);

openDTK.layers.push(...vodovje, ...letaliskePovrsine);

// Buildings
openDTK.layers.push(
	...([
		{
			id: "zgradba",
			type: "fill",
			source: "opendtk",
			"source-layer": "building",
			paint: {
				"fill-color": "#000",
			},
		},
	] as LayerSpecification[]),
);

openDTK.layers.push(...transportation, koordinatnaMreza, ...imenaVodovja, ...placeLabels, letalisce);
openDTK.layers.push(peakHeights, ...visinskeTocke, peakNames);

openDTK.layers.push(
	...(["station", "halt"] as const).map((kind) => ({
		id: kind === "station" ? "zelezniska_postaja" : "zelezniska_postajalisce",
		type: "symbol" as const,
		source: "zelezniske_postaje",
		minzoom: 12,
		filter: ["==", ["get", "kind"], kind],
		layout: {
			"icon-image": kind === "station" ? "zelezniska_postaja" : "zelezniska_postajalisce",
			"icon-size": ["interpolate", ["linear"], ["zoom"], 12, 0.55, 13, 0.7, 17, 1],
			"icon-rotate": ["number", ["get", "angle"], 0],
			"icon-rotation-alignment": "map",
			"icon-pitch-alignment": "map",
			"icon-allow-overlap": true,
			"icon-ignore-placement": true,
		},
	})) as LayerSpecification[],
);
