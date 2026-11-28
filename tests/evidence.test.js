import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { buildEvidence, sha256File, writeEvidence } from "../src/evidence.js";
import { validateEvidence } from "../src/schema.js";
import { FAIL, PASS, UNKNOWN } from "../src/verify.js";

function fixture() {
  const root = mkdtempSync(path.join(os.tmpdir(), "run-card-ev-"));
  mkdirSync(path.join(root, "out"), { recursive: true });
  writeFileSync(path.join(root, "out", "report.md"), "three actionable suggestions\n");
  const card = {
    schema: "run-card/1",
    id: "rc_test",
    input: { prompt: "do it" },
    acceptance: [{ id: "a1", kind: "artifact-exists", target: "out/report.md" }],
    deadline: { seconds_max: 60 },
  };
  return { root, card };
}

test("bundle is valid and hashed", () => {
  const { root, card } = fixture();
  const bundle = buildEvidence(card, "claude-code", [{ id: "a1", kind: "artifact-exists", outcome: PASS }], {
    root,
    artifacts: ["out/report.md"],
    startedAt: "2026-01-01T00:00:00.000Z",
    finishedAt: "2026-01-01T00:00:05.000Z",
    exitCode: 0,
    output: "done",
    success: true,
  });
  assert.deepEqual(validateEvidence(bundle), []);
  assert.equal(bundle.duration_s, 5);
  assert.equal(bundle.artifacts[0].sha256, sha256File(path.join(root, "out", "report.md")));
  assert.ok(bundle.artifacts[0].bytes > 0);
  assert.equal(bundle.verdict.outcome, PASS);
});

test("cost omitted when unknown", () => {
  const { root, card } = fixture();
  const bundle = buildEvidence(card, "codex", [{ id: "a1", kind: "artifact-exists", outcome: PASS }], { root });
  assert.ok(!("cost" in bundle));
});

test("unknown criterion makes verdict unknown", () => {
  const { root, card } = fixture();
  const bundle = buildEvidence(card, "codex", [{ id: "a1", kind: "artifact-exists", outcome: UNKNOWN }], { root });
  assert.equal(bundle.verdict.outcome, UNKNOWN);
});

test("fail criterion makes verdict fail", () => {
  const { root, card } = fixture();
  const bundle = buildEvidence(card, "codex", [{ id: "a1", kind: "artifact-exists", outcome: FAIL }], { root });
  assert.equal(bundle.verdict.outcome, FAIL);
});

test("write then revalidate", () => {
  const { root, card } = fixture();
  const bundle = buildEvidence(card, "codex", [{ id: "a1", kind: "artifact-exists", outcome: PASS }], { root });
  const file = path.join(root, "evidence.json");
  writeEvidence(bundle, file);
  const again = JSON.parse(readFileSync(file, "utf8"));
  assert.deepEqual(again, bundle);
  assert.deepEqual(validateEvidence(again), []);
});

test("third party recompute", () => {
  const { root, card } = fixture();
  const bundle = buildEvidence(card, "codex", [{ id: "a1", kind: "artifact-exists", outcome: PASS }], { root, artifacts: ["out/report.md"] });
  const declared = bundle.artifacts[0].sha256;
  const recomputed = createHash("sha256").update(readFileSync(path.join(root, "out", "report.md"))).digest("hex");
  assert.equal(declared, recomputed);
});
