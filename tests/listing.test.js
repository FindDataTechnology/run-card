import { test } from "node:test";
import assert from "node:assert/strict";

import { isRentable, listingFromManifest, matchesRequires } from "../src/listing.js";
import { validateListing } from "../src/schema.js";

const listing = (over = {}) => ({
  schema: "capability-listing/1",
  asset: { kind: "pack", id: "lex-core", version: "1.0.0" },
  satisfies: ["skill:legal-review"],
  fitness: { status: "unverified", evidence: [] },
  license_tier: "official",
  storage: "platform",
  price: null,
  settlement_subject: null,
  ...over,
});

test("manifest defaults are unverified and not rentable", () => {
  const got = listingFromManifest({ id: "lex-core", version: "1.0.0", kind: "pack", satisfies: ["skill:legal-review"] });
  assert.equal(got.fitness.status, "unverified");
  assert.equal(got.price, null);
  assert.equal(isRentable(got), false);
  assert.deepEqual(validateListing(got), []);
});

test("missing fitness is rejected", () => {
  const body = listing();
  delete body.fitness;
  assert.ok(validateListing(body).some((e) => e.includes("fitness")));
});

test("empty asset id is rejected", () => {
  assert.ok(validateListing(listing({ asset: { kind: "pack", id: "", version: "1" } })).some((e) => e.includes("asset.id")));
});

test("rentable only when present, priced and settled", () => {
  assert.equal(isRentable(listing({ fitness: { status: "present", evidence: ["e"] }, price: 1, settlement_subject: "acct" })), true);
  assert.equal(isRentable(listing({ fitness: { status: "present", evidence: [] } })), false, "price null is not rentable");
  assert.equal(isRentable(listing({ price: 1, settlement_subject: "acct" })), false, "unverified is not rentable");
});

test("requires must be a subset of satisfies", () => {
  assert.equal(matchesRequires(listing(), { capabilities: ["skill:legal-review"] }), true);
  assert.equal(matchesRequires(listing(), { capabilities: ["skill:legal-review", "mcp:court"] }), false);
  assert.equal(matchesRequires(listing(), {}), true);
});
