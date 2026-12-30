import assert from "node:assert/strict";
import test from "node:test";
import { featureFilter } from "@maplibre/maplibre-gl-style-spec";
import { peakHeights, peakNames } from "../src/styles/peakNames.ts";

test("peak name text uses the verified MVT name field", () => {
	assert.equal(peakNames.source, "opendtk");
	assert.equal(peakNames["source-layer"], "mountain_peak");
	assert.equal(peakNames.minzoom, 11);
	assert.deepEqual(peakNames.layout["text-field"], ["get", "name:latin"]);
	assert.equal(peakNames.layout["text-allow-overlap"], false);
	const matches = featureFilter(peakNames.filter);
	assert.ok(matches.filter({ zoom: 11 }, {
		type: 1,
		properties: { class: "peak", "name:latin": "Triglav", ele: 2864 },
	}));
	assert.ok(!matches.filter({ zoom: 11 }, {
		type: 1,
		properties: { class: "peak", "name:latin": "", ele: 2864 },
	}));
	assert.ok(!matches.filter({ zoom: 11 }, {
		type: 1,
		properties: { class: "saddle", "name:latin": "Example" },
	}));
	assert.deepEqual(peakNames.layout["symbol-sort-key"], ["-", 0, ["number", ["get", "ele"], 0]]);
});

test("peak heights use positive numeric OSM ele and both peak labels are black", () => {
	const heights = featureFilter(peakHeights.filter);
	const properties = { class: "peak", "name:latin": "Triglav" };
	const matches = (extra) => heights.filter({ zoom: 13 }, { type: 1, properties: { ...properties, ...extra } });
	assert.ok(matches({ ele: 2864 }));
	assert.ok(!matches({}));
	assert.ok(!matches({ ele: 0 }));
	assert.ok(!matches({ ele: "2864" }));
	assert.ok(!matches({ ele: 2864, "name:latin": "" }));
	assert.deepEqual(peakHeights.layout["text-field"], ["to-string", ["get", "ele"]]);
	for (const label of [peakNames, peakHeights]) {
		assert.equal(label.paint["text-color"], "#000000");
		assert.equal(label.paint["text-halo-color"], undefined);
	}
});

test("peak names are centered above the location; the dot and height are placed together below", () => {
	assert.equal(peakNames.layout["text-anchor"], "bottom");
	assert.equal(peakNames.layout["text-offset"][0], 0);
	assert.ok(peakNames.layout["text-offset"][1] < 0);
	assert.equal(peakHeights.layout["icon-image"], "kota");
	assert.equal(peakHeights.layout["text-anchor"], "top");
	assert.equal(peakHeights.layout["text-offset"][0], 0);
	assert.ok(peakHeights.layout["text-offset"][1] > 0);
	assert.equal(peakHeights.layout["icon-optional"], false);
	assert.equal(peakHeights.layout["text-optional"], false);
});
