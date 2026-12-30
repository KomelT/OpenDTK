import assert from "node:assert/strict";
import test from "node:test";
import { featureFilter } from "@maplibre/maplibre-gl-style-spec";
import { zelezniskaGradnja, zelezniskiMostovi, zelezniskeProge, zelezniskiPredori } from "../src/styles/zeleznica.ts";

const rail = { class: "rail", subclass: "rail" };
const tickPrefix = /^(eno|dvo)tirna_oznaka/;

function marks(layers, properties, zoom = 13) {
	return layers.filter((layer) => tickPrefix.test(layer.id) && zoom >= layer.minzoom &&
		featureFilter(layer.filter).filter({ zoom }, { type: 2, properties })).map((layer) => layer.id);
}

test("basic ticks work with current tiles, pairs require two explicitly mapped tracks", () => {
	assert.deepEqual(marks(zelezniskeProge, rail), ["enotirna_oznaka"]);
	assert.deepEqual(marks(zelezniskeProge, { ...rail, tracks: 1 }), ["enotirna_oznaka"]);
	assert.deepEqual(marks(zelezniskeProge, { ...rail, tracks: 2 }), ["dvotirna_oznaka"]);
	assert.deepEqual(marks(zelezniskeProge, { ...rail, tracks: 3 }), []);
});

test("track ticks stay off tunnels, sidings, funiculars and low zooms", () => {
	assert.deepEqual(marks(zelezniskiPredori, { ...rail, brunnel: "tunnel" }), []);
	assert.deepEqual(marks(zelezniskeProge, { ...rail, service: "siding" }, 14), []);
	assert.deepEqual(marks(zelezniskeProge, { ...rail, subclass: "funicular" }), []);
	assert.deepEqual(marks(zelezniskeProge, rail, 11), []);
	assert.deepEqual(marks(zelezniskiMostovi, { ...rail, brunnel: "bridge" }), ["enotirna_oznaka_most"]);
});

test("the basic tick period at zoom 13 matches the reference raster", () => {
	const paint = zelezniskeProge.find(({ id }) => id === "enotirna_oznaka").paint;
	const width = paint["line-width"];
	const period = width[width.indexOf(13) + 1] * paint["line-dasharray"].reduce((sum, value) => sum + value, 0);
	assert.ok(period >= 3.5 && period <= 4.5, `Unexpected tick period: ${period} px`);
});

test("railway construction is deck-specific and the tick stays inside each dash", () => {
	for (const deck of ["ground", "bridge"]) {
		const layers = zelezniskaGradnja(deck);
		for (const layer of layers) {
			assert.equal(layer.source, "zelezniska_gradnja");
			assert.equal(layer.minzoom, 12);
			const filter = featureFilter(layer.filter);
			assert.ok(filter.filter({ zoom: 13 }, { type: 2, properties: { deck } }));
			assert.ok(!filter.filter({ zoom: 13 }, { type: 2, properties: { deck: "tunnel" } }));
			assert.ok(!filter.filter({ zoom: 13 }, { type: 2, properties: { deck: deck === "ground" ? "bridge" : "ground" } }));
		}
		const pixels = ({ paint }) => {
			const width = paint["line-width"];
			return paint["line-dasharray"].map((x) => x * width[width.indexOf(13) + 1]);
		};
		const [dash, tick] = layers.slice(-2).map(pixels);
		const length = (values) => values.reduce((sum, value) => sum + value, 0);
		assert.ok(Math.abs(length(dash) - length(tick)) < 1e-8);
		assert.ok(tick[1] > 0 && tick[1] + tick[2] < dash[0]);
	}
});

test("electrification adds an oriented arrow on verified surface and bridge axes only", () => {
	const layers = [...zelezniskeProge, ...zelezniskiMostovi].filter(({ id }) => id.startsWith("elektrifikacija"));
	assert.deepEqual(layers.map(({ id }) => id), ["elektrifikacija", "elektrifikacija_most"]);
	assert.ok(!zelezniskiPredori.some(({ id }) => id.startsWith("elektrifikacija")));
	for (const [layer, deck] of layers.map((layer, i) => [layer, i === 0 ? "ground" : "bridge"])) {
		assert.equal(layer.source, "elektrificirane_proge");
		assert.equal(layer.minzoom, 12);
		assert.equal(layer.layout["icon-image"], "elektrifikacija");
		assert.equal(layer.layout["symbol-placement"], "line");
		assert.equal(layer.layout["icon-rotation-alignment"], "map");
		const filter = featureFilter(layer.filter);
		assert.ok(filter.filter({ zoom: 13 }, { type: 2, properties: { deck } }));
		assert.ok(!filter.filter({ zoom: 13 }, { type: 2, properties: { deck: "tunnel" } }));
		assert.ok(!filter.filter({ zoom: 13 }, { type: 2, properties: rail }));
	}
});
