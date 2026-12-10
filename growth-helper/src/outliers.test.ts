import { test } from "node:test";
import assert from "node:assert/strict";
import { median, usualViews, multiple, tier } from "./outliers.ts";

test("median", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 2, 3]), 2.5);
  assert.equal(median([]), 0);
});

test("usualViews ignores the post being judged and needs enough history", () => {
  const hist = [
    { id: "viral", impressions: 500_000 },
    ...Array.from({ length: 6 }, (_, i) => ({ id: `p${i}`, impressions: 2_000 })),
  ];
  assert.equal(usualViews(hist, "viral"), 2_000);
  assert.equal(usualViews(hist.slice(0, 4), "viral"), null);
});

test("10x threshold and tiers", () => {
  assert.equal(multiple(50_000, 2_000), 25);
  assert.equal(tier(25), "20x+");
  assert.equal(tier(12), "10-20x");
  assert.equal(tier(4), "4.0x");
});
