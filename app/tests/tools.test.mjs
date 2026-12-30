import assert from "node:assert/strict";
import test from "node:test";
import { getBooleanSearchParam } from "../src/tools.ts";

test("the default raster can be overridden by an explicit comparison choice", (t) => {
	const location = { search: "?tandem=true" };
	globalThis.window = { location };
	t.after(() => { delete globalThis.window; });

	assert.equal(getBooleanSearchParam("tandem"), true);
	assert.equal(getBooleanSearchParam("dtk25", true), true);
	assert.equal(getBooleanSearchParam("dtk25"), false);
	location.search = "?tandem=true&dtk25=false";
	assert.equal(getBooleanSearchParam("dtk25", true), false);
	location.search = "?tandem=true&dtk25=true";
	assert.equal(getBooleanSearchParam("dtk25", true), true);
});
