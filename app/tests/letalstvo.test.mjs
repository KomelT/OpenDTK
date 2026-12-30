import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createPropertyExpression, featureFilter, latest } from "@maplibre/maplibre-gl-style-spec";
import { letalisce, letaliskaSteza, letaliskePovrsine } from "../src/styles/letalstvo.ts";

const matches = (layer, type, properties = {}) => featureFilter(layer.filter).filter({ zoom: 13 }, { type, properties });

test("aerodromes are symbols from the existing MVT points; runways are measured outlines", () => {
	assert.equal(letalisce["source-layer"], "aerodrome_label");
	assert.equal(letalisce.source, "opendtk");
	assert.ok(matches(letalisce, 1));
	assert.ok(!matches(letalisce, 3));
	assert.equal(letaliskaSteza.source, "letaliske_steze");
	assert.ok(matches(letaliskaSteza, 3));
	assert.ok(!matches(letaliskaSteza, 2));
});

test("both atlas resolutions serve the airport pictogram", () => {
	for (const [file, ratio] of [["dtk25", 1], ["dtk25@2x", 2]]) {
		const atlas = JSON.parse(readFileSync(new URL(`../public/sprites/${file}.json`, import.meta.url), "utf8"));
		const icon = atlas[letalisce.layout["icon-image"]];
		assert.equal(icon.pixelRatio, ratio);
		assert.equal(icon.width / ratio, 12);
		assert.equal(icon.height / ratio, 12);
		const png = readFileSync(new URL(`../public/sprites/${file}.png`, import.meta.url));
		assert.ok(icon.x + icon.width <= png.readUInt32BE(16));
		assert.ok(icon.y + icon.height <= png.readUInt32BE(20));
	}
});


test("airport surfaces distinguish taxiway axes, mapped areas and aprons, in drawing order", () => {
	const [axis, brnikBorder, brnikFill, taxiway, apron, runwayFill, runwayOutline] = letaliskePovrsine;
	for (const layer of [axis, brnikBorder, brnikFill, taxiway, apron]) {
		assert.equal(layer.source, "opendtk");
		assert.equal(layer["source-layer"], "aeroway");
		assert.equal(layer.minzoom, 12);
		assert.ok(!matches(layer, 2, { class: "parking_position" }));
		assert.ok(!matches(layer, 3, { class: "aerodrome" }));
		assert.ok(!matches(layer, 3, { class: "runway" }));
	}
	assert.ok(matches(axis, 2, { class: "taxiway" }));
	assert.ok(!matches(axis, 3, { class: "taxiway" }));
	assert.ok(matches(taxiway, 3, { class: "taxiway" }));
	assert.ok(!matches(taxiway, 3, { class: "apron" }));
	assert.ok(matches(apron, 3, { class: "apron" }));
	assert.ok(!matches(apron, 2, { class: "apron" }));
	assert.equal(runwayFill.source, runwayOutline.source);
	assert.equal(runwayOutline, letaliskaSteza);
});


test("AIP widths apply only to matching taxiway references at Brnik", () => {
	const [axis, border, fill] = letaliskePovrsine;
	const mercator = ([lon, lat]) => [(lon + 180) / 360, (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2];
	function matchesAt(layer, ref, lon, lat) {
		const size = 2 ** 13;
		const [x, y] = mercator([lon, lat]).map((v) => Math.floor(v * size));
		const geometry = [[[lon, lat], [lon + 0.0001, lat + 0.0001]].map((coord) => {
			const [u, v] = mercator(coord);
			return { x: Math.round((u * size - x) * 8192), y: Math.round((v * size - y) * 8192) };
		})];
		return featureFilter(layer.filter).filter({ zoom: 13 }, { type: 2, geometry, properties: { class: "taxiway", ref } }, { x, y, z: 13 });
	}
	assert.ok(matchesAt(border, "G", 14.457, 46.225));
	assert.ok(matchesAt(fill, "P", 14.454, 46.228));
	assert.ok(!matchesAt(axis, "G", 14.457, 46.225));
	assert.ok(matchesAt(axis, "E3", 14.457, 46.225));
	assert.ok(!matchesAt(fill, "E3", 14.457, 46.225));
	assert.ok(matchesAt(axis, "A", 13.616, 45.4735));
	assert.ok(!matchesAt(fill, "A", 13.616, 45.4735));

	const result = createPropertyExpression(fill.paint["line-width"], latest.paint_line["line-width"]);
	assert.equal(result.result, "success");
	const at = (ref, zoom) => result.value.evaluate({ zoom }, { type: 2, properties: { ref } });
	assert.ok(Math.abs(at("G", 13) - 3.48) < 0.02);
	assert.ok(Math.abs(at("P", 13) / at("G", 13) - 35 / 23) < 1e-8);
	assert.ok(Math.abs(at("G", 14) / at("G", 13) - 2) < 1e-8);
});
