import test from "node:test";
import assert from "node:assert/strict";
import {
  acceptQuote,
  deliverWork,
  reviewWorkDelivery,
  appendUniqueTasks,
  tasksForDelivery,
} from "../src/marketplace-model.ts";
import type { WorkRequest } from "../src/marketplace-model.ts";
const request = (): WorkRequest => ({
  id: "followup:one",
  propertyId: "lakehaven",
  sourceOrderId: "one",
  serviceId: "water",
  brief: "An explicit fictional site scope",
  createdAt: "2026-11-12",
  quote: {
    id: "q2",
    revision: 2,
    serviceId: "water",
    provider: "Terra Water Studio",
    scope: "An explicit fictional site scope",
    currency: "USD",
    lines: [{ description: "Planning package", quantity: 1, unitPrice: 2400 }],
    total: 2400,
    createdAt: "2026-11-12",
  },
});
test("delivery actions are idempotent and retain separate property/request identity", () => {
  const a = tasksForDelivery("lakehaven", "one");
  const b = tasksForDelivery("fernwood", "two");
  const both = appendUniqueTasks(appendUniqueTasks([], a), b);
  assert.equal(appendUniqueTasks(both, a).length, 6);
  assert.equal(both.filter((t) => t.propertyId === "lakehaven").length, 3);
  assert.equal(new Set(both.map((t) => t.id)).size, 6);
});
test("quote acceptance rejects stale IDs and edits after quote generation", () => {
  const r = request();
  assert.equal(acceptQuote(r, "q1", "now").accepted, undefined);
  assert.equal(
    acceptQuote({ ...r, brief: "Changed scope" }, "q2", "now").accepted,
    undefined,
  );
  assert.equal(
    acceptQuote({ ...r, serviceId: "energy" }, "q2", "now").accepted,
    undefined,
  );
});
test("accepted quote is detached, frozen and repeat acceptance keeps one stable work identity", () => {
  const r = request();
  const accepted = acceptQuote(r, "q2", "now");
  assert.equal(accepted.accepted?.propertyId, "lakehaven");
  assert.equal(accepted.accepted?.quote.total, 2400);
  r.quote!.lines[0].unitPrice = 99;
  assert.equal(accepted.accepted?.quote.lines[0].unitPrice, 2400);
  assert.deepEqual(acceptQuote(accepted, "q2", "later"), accepted);
  const task = {
    id: accepted.accepted!.id,
    propertyId: accepted.propertyId,
    requestId: accepted.id,
    title: "Review delivery",
    owner: "Project team",
    phase: "Demo work order",
  };
  assert.equal(appendUniqueTasks([task], [task]).length, 1);
});
test("invalid totals and nonfinite quantities cannot produce an accepted work item", () => {
  for (const total of [NaN, -1, 0, 3200]) {
    const r = request();
    r.quote!.total = total;
    assert.equal(acceptQuote(r, "q2", "now").accepted, undefined);
  }
  const r = request();
  r.quote!.lines[0].quantity = NaN;
  assert.equal(acceptQuote(r, "q2", "now").accepted, undefined);
});

test("specialist delivery requires accepted scope; review and replay keep one frozen record", () => {
  const r = request();
  assert.equal(deliverWork(r, "now"), r);
  assert.equal(reviewWorkDelivery(r, "now"), r);
  const accepted = acceptQuote(r, "q2", "accepted");
  assert.equal(reviewWorkDelivery(accepted, "now"), accepted);
  const delivered = deliverWork(accepted, "delivered");
  assert.equal(deliverWork(delivered, "again"), delivered);
  const reviewed = reviewWorkDelivery(delivered, "reviewed");
  assert.equal(reviewWorkDelivery(reviewed, "again"), reviewed);
  assert.equal(reviewed.delivery?.reviewedAt, "reviewed");
  assert.equal(reviewed.sourceOrderId, "one");
  assert.deepEqual(reviewed.accepted, accepted.accepted);
});
