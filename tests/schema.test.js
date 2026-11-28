import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { validateRunCard, validateEvidence, validateDocument } from "../src/schema.js";

const card = (overrides = {}) => ({
  schema: "run-card/1",
  id: "rc_test",
  input: { prompt: "do the thing" },
  acceptance: [{ id: "a1", kind: "command-succeeds" }],
  deadline: { seconds_max: 60 },
  ...overrides,
});

test("valid card", () => assert.deepEqual(validateRunCard(card()), []));
test("missing acceptance", () => assert.ok(validateRunCard(card({ acceptance: undefined })).some((e) => e.includes("acceptance"))));
test("missing deadline", () => {
  const body = card();
  delete body.deadline;
  assert.ok(validateRunCard(body).some((e) => e.includes("deadline")));
});
test("artifact-exists needs target", () => assert.ok(validateRunCard(card({ acceptance: [{ id: "a1", kind: "artifact-exists" }] })).some((e) => e.includes("needs 'target'"))));
test("llm-judged needs rubric", () => assert.ok(validateRunCard(card({ acceptance: [{ id: "a1", kind: "llm-judged" }] })).some((e) => e.includes("needs 'rubric'"))));
test("roundtrip is stable", () => {
  const again = JSON.parse(JSON.stringify(card()));
  assert.deepEqual(again, card());
  assert.deepEqual(validateRunCard(again), []);
});
test("unknown schema tag", () => assert.ok(validateDocument({ schema: "nope/1" }).some((e) => e.includes("unknown"))));

test("shipped example validates", () => {
  const file = fileURLToPath(new URL("../examples/smoke-card.json", import.meta.url));
  assert.deepEqual(validateRunCard(JSON.parse(readFileSync(file, "utf8"))), []);
});

test("valid evidence", () => {
  const bundle = {
    schema: "evidence-bundle/1",
    card_id: "rc_test",
    harness: "claude-code",
    criteria: [{ id: "a1", kind: "command-succeeds", outcome: "pass" }],
    verdict: { outcome: "pass", by: "criteria" },
  };
  assert.deepEqual(validateEvidence(bundle), []);
});
test("bad outcome", () => {
  const bundle = {
    schema: "evidence-bundle/1",
    card_id: "rc_test",
    harness: "claude-code",
    criteria: [{ id: "a1", kind: "command-succeeds", outcome: "maybe" }],
    verdict: { outcome: "pass" },
  };
  assert.ok(validateEvidence(bundle).length > 0);
});
