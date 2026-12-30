import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { featureFilter } from "@maplibre/maplibre-gl-style-spec";
import { visinskeTocke } from "../src/styles/visinskeTocke.ts";

test("DTK 25 uses a dot for kote and a triangle with a dot for trigonometric points", () => {
	const dot = visinskeTocke.find(({ id }) => id === "kota");
	const triangle = visinskeTocke.find(({ id }) => id === "trigonometricna_tocka");
	assert.equal(dot.source, "visinske_tocke");
	assert.equal(triangle.source, "visinske_tocke");
	const matches = (layer, vrsta) => featureFilter(layer.filter).filter(
		{ zoom: 13 },
		{ type: 1, properties: { vrsta } },
	);
	assert.ok(matches(dot, "kota"));
	assert.ok(!matches(dot, "trigonometricna_tocka"));
	assert.ok(matches(triangle, "trigonometricna_tocka"));
	assert.ok(!matches(triangle, "kota"));
});

test("both point types center the black height under the icon and reserve icon space", () => {
	for (const layer of visinskeTocke) {
		assert.deepEqual(layer.layout["text-field"], ["get", "napis"]);
		assert.equal(layer.layout["text-anchor"], "top");
		assert.equal(layer.layout["text-offset"][0], 0);
		assert.ok(layer.layout["text-offset"][1] > 0);
		assert.equal(layer.layout["text-allow-overlap"], false);
		assert.equal(layer.layout["icon-ignore-placement"], false);
		assert.equal(layer.paint["text-color"], "#000000");
		assert.equal(layer.paint["text-halo-color"], undefined);
		assert.equal(layer.minzoom, 12);
	}
});

test("both elevation icons are served by both sprite atlases", () => {
	for (const [file, ratio] of [["dtk25", 1], ["dtk25@2x", 2]]) {
		const atlas = JSON.parse(readFileSync(new URL(`../public/sprites/${file}.json`, import.meta.url), "utf8"));
		const png = readFileSync(new URL(`../public/sprites/${file}.png`, import.meta.url));
		for (const layer of visinskeTocke) {
			const icon = atlas[layer.layout["icon-image"]];
			assert.equal(icon.pixelRatio, ratio);
			assert.ok(icon.x + icon.width <= png.readUInt32BE(16));
			assert.ok(icon.y + icon.height <= png.readUInt32BE(20));
		}
	}
});
