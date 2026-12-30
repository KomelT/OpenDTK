import type { Feature, FeatureCollection, LineString } from "geojson";
import type { LineLayerSpecification } from "maplibre-gl";
import proj4 from "proj4";

// EPSG:3912 (D48/GK), with EPSG operation 8688 (MGI 1901 to WGS 84 (16)).
// EPSG gives the rotations in coordinate-frame convention; +towgs84 uses
// position-vector convention, so all three rotation signs are reversed.
const d48 = "+proj=tmerc +lat_0=0 +lon_0=15 +k=0.9999 +x_0=500000 +y_0=-5000000 +ellps=bessel " +
	"+towgs84=476.08,125.947,417.81,4.610862,2.388137,-11.942335,9.896638 +units=m +no_defs";
const toWgs84 = proj4(d48, "EPSG:4326");

const kilometre = 1_000;
// Slightly beyond the bounds of the Slovenian vector tiles. The raster
// sheet edges are not part of this overlay.
const east = [360_000, 635_000] as const;
const north = [25_000, 200_000] as const;

type GridProperties = { os: "E" | "N"; koordinata: number };

function gridLine(os: GridProperties["os"], koordinata: number, span: readonly [number, number]): Feature<LineString, GridProperties> {
	const coordinates = [];
	// Sample before projection: straight D48 lines curve slightly in Web Mercator.
	const segmentLength = 10 * kilometre;
	for (let pos = span[0]; ; pos = Math.min(pos + segmentLength, span[1])) {
		coordinates.push(toWgs84.forward(os === "E" ? [koordinata, pos] : [pos, koordinata]));
		if (pos === span[1]) break;
	}
	return {
		type: "Feature",
		properties: { os, koordinata },
		geometry: { type: "LineString", coordinates },
	};
}

const features: Feature<LineString, GridProperties>[] = [];
for (let e = east[0]; e <= east[1]; e += kilometre) features.push(gridLine("E", e, north));
for (let n = north[0]; n <= north[1]; n += kilometre) features.push(gridLine("N", n, east));

export const d48Grid: FeatureCollection<LineString, GridProperties> = { type: "FeatureCollection", features };

export const koordinatnaMreza: LineLayerSpecification = {
	id: "koordinatna-mreza",
	type: "line",
	source: "koordinatna_mreza",
	minzoom: 12,
	paint: {
		"line-color": "#29261e",
		"line-opacity": 0.53,
		"line-width": ["interpolate", ["linear"], ["zoom"], 12, 0.65, 13, 1, 16, 1.15],
	},
};
