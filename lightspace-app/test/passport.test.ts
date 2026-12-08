import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  tasksForPassport,
  tasksForDelivery,
  appendUniqueTasks,
} from "../src/marketplace-model.ts";
const reports = JSON.parse(
  readFileSync(
    new URL("../src/fixtures/property-passports.json", import.meta.url),
    "utf8",
  ),
);
const hash = (text: string) =>
  createHash("sha256").update(text, "utf8").digest("hex");
test("all six original PipesXYZ sample receipts and exact input hashes verify", () => {
  assert.equal(Object.keys(reports).length, 6);
  for (const [id, value] of Object.entries(reports)) {
    const r = value as any;
    const { receipt, ...body } = r;
    assert.equal(r.property.id, id);
    assert.equal(r.mode, "fictional-sample");
    assert.equal(hash(JSON.stringify(body)), receipt.payloadSha256);
    assert.equal(
      r.sources.reduce((n: number, s: any) => n + s.checks.rejected, 0),
      1,
    );
    for (const source of r.sources) {
      assert.equal(hash(source.inputCsv), source.inputSha256);
      assert.ok(source.inputCsv.includes(id));
      assert.equal(
        source.checks.passing + source.checks.rejected,
        source.checks.total,
      );
    }
  }
});
test("passport tasks deduplicate and remain distinct from BirdEye and other properties", () => {
  const a = tasksForPassport("lakehaven", "p1");
  const b = tasksForPassport("fernwood", "p2");
  const bird = tasksForDelivery("lakehaven", "b1");
  const all = appendUniqueTasks(appendUniqueTasks(a, b), bird);
  assert.equal(appendUniqueTasks(all, a).length, 9);
  assert.equal(all.filter((t) => t.propertyId === "fernwood").length, 3);
  assert.equal(new Set(all.map((t) => t.id)).size, 9);
});
