import assert from "node:assert/strict";
import test from "node:test";
import { d48Grid, koordinatnaMreza } from "../src/styles/koordinatnaMreza.ts";

const line = (axis, metres) => d48Grid.features.find(
	({ properties }) => properties.os === axis && properties.koordinata === metres,
);

function near(actual, expected) {
	// About 0.1 m in WGS 84, enough to distinguish the datum operations.
	assert.ok(Math.abs(actual[0] - expected[0]) < 0.000001, `${actual} != ${expected} (longitude)`);
	assert.ok(Math.abs(actual[1] - expected[1]) < 0.000001, `${actual} != ${expected} (latitude)`);
}

test("D48 grid has one line at each whole kilometre on both axes", () => {
	for (const axis of ["E", "N"]) {
		const lines = d48Grid.features.filter(({ properties }) => properties.os === axis);
		assert.ok(lines.length > 100);
		for (let i = 0; i < lines.length; i++) {
			assert.equal(lines[i].properties.koordinata % 1_000, 0);
			assert.equal(lines[i].geometry.type, "LineString");
			assert.ok(lines[i].geometry.coordinates.length > 15);
			if (i) assert.equal(lines[i].properties.koordinata - lines[i - 1].properties.koordinata, 1_000);
		}
	}
});

test("grid vertices match PROJ's EPSG:3912 → CRS84 control points", () => {
	// PROJ, using EPSG:8688. Each coordinate tuple is [longitude, latitude].
	near(line("N", 96_000).geometry.coordinates[6], [13.9622861063, 46.0034851657]); // E = 420 km
	near(line("E", 500_000).geometry.coordinates[7], [14.9952139228, 45.9991809221]); // N = 95 km
	near(line("E", 589_000).geometry.coordinates[12], [16.1535355790, 46.4432123393]); // N = 145 km
	near(line("N", 45_000).geometry.coordinates[4], [13.7146817570, 45.5420666917]); // E = 400 km
	near(line("N", 200_000).geometry.coordinates.at(-1), [16.7680783966, 46.9301797728]); // Last vertex
});

test("coordinate grid only appears at detail zooms", () => {
	assert.equal(koordinatnaMreza.minzoom, 12);
});
