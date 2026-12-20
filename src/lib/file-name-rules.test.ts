import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateName } from "./version-fields.ts";
import { uniquePresetName } from "./presets.ts";

// The Rust side checks the same file (commands.rs), so the two cannot drift.
const rules = JSON.parse(
  readFileSync(new URL("./file-name-rules-fixture.json", import.meta.url), "utf8"),
) as {
  names: { name: string; tsValid: boolean; folder: string }[];
  unique: { names: string[]; result: string[] }[];
};

test("validateName accepts and rejects exactly what the shared fixture says", () => {
  for (const c of rules.names) {
    assert.equal(validateName(c.name, []).ok, c.tsValid, JSON.stringify(c.name));
  }
});

test("numbering duplicate names matches the shared fixture", () => {
  for (const c of rules.unique) {
    const out: string[] = [];
    for (const n of c.names) out.push(uniquePresetName(n, out));
    assert.deepEqual(out, c.result);
  }
});
