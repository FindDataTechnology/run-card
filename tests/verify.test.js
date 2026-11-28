import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { FAIL, PASS, UNKNOWN, aggregateVerdict, evaluateCard } from "../src/verify.js";

function workspace() {
  const root = mkdtempSync(path.join(os.tmpdir(), "run-card-"));
  mkdirSync(path.join(root, "out"), { recursive: true });
  writeFileSync(path.join(root, "out", "report.md"), "three actionable suggestions\n");
  writeFileSync(path.join(root, "out", "empty.md"), "");
  return root;
}

const card = (acceptance) => ({ schema: "run-card/1", id: "rc", input: { prompt: "x" }, acceptance, deadline: { seconds_max: 10 } });
const one = (criterion, ctx) => evaluateCard(card([{ id: "a1", ...criterion }]), ctx)[0];

test("command-succeeds", () => {
  const root = workspace();
  assert.equal(one({ kind: "command-succeeds" }, { root, success: true }).outcome, PASS);
  assert.equal(one({ kind: "command-succeeds" }, { root, success: false }).outcome, FAIL);
  assert.equal(one({ kind: "command-succeeds" }, { root, success: null }).outcome, UNKNOWN);
});

test("artifact-exists", () => {
  const root = workspace();
  assert.equal(one({ kind: "artifact-exists", target: "out/report.md" }, { root }).outcome, PASS);
  assert.equal(one({ kind: "artifact-exists", target: "out/empty.md" }, { root }).outcome, FAIL);
  assert.equal(one({ kind: "artifact-exists", target: "out/nope.md" }, { root }).outcome, FAIL);
});

test("output-contains", () => {
  const root = workspace();
  assert.equal(one({ kind: "output-contains", expect: "done" }, { root, output: "all done" }).outcome, PASS);
  assert.equal(one({ kind: "output-contains", expect: "done" }, { root, output: "nope" }).outcome, FAIL);
  assert.equal(one({ kind: "output-contains", expect: "done" }, { root, output: null }).outcome, UNKNOWN);
});

test("file-contains", () => {
  const root = workspace();
  assert.equal(one({ kind: "file-contains", target: "out/report.md", expect: "actionable" }, { root }).outcome, PASS);
  assert.equal(one({ kind: "file-contains", target: "out/report.md", expect: "absent" }, { root }).outcome, FAIL);
  assert.equal(one({ kind: "file-contains", target: "out/nope.md", expect: "x" }, { root }).outcome, UNKNOWN);
});

test("exit-code", () => {
  const root = workspace();
  assert.equal(one({ kind: "exit-code", expect: 0 }, { root, exitCode: 0 }).outcome, PASS);
  assert.equal(one({ kind: "exit-code", expect: 0 }, { root, exitCode: 1 }).outcome, FAIL);
  assert.equal(one({ kind: "exit-code", expect: 0 }, { root, exitCode: null }).outcome, UNKNOWN);
});

test("escape is refused", () => {
  const root = workspace();
  const got = one({ kind: "file-contains", target: "../../etc/passwd", expect: "root" }, { root });
  assert.equal(got.outcome, UNKNOWN);
  assert.match(got.why, /escape/);
});

test("determinism", () => {
  const root = workspace();
  const c = card([{ id: "a1", kind: "artifact-exists", target: "out/report.md" }]);
  assert.deepEqual(evaluateCard(c, { root }), evaluateCard(c, { root }));
});

test("aggregation", () => {
  assert.equal(aggregateVerdict([{ outcome: PASS }, { outcome: UNKNOWN }, { outcome: FAIL }]).outcome, FAIL);
  assert.equal(aggregateVerdict([{ outcome: PASS }, { outcome: UNKNOWN }]).outcome, UNKNOWN);
  assert.equal(aggregateVerdict([{ outcome: PASS }, { outcome: PASS }]).outcome, PASS);
});

test("llm-judged without judge is unknown", () => {
  const root = workspace();
  const got = one({ kind: "llm-judged", rubric: "good report" }, { root });
  assert.equal(got.outcome, UNKNOWN);
  assert.equal(got.why, "no judge configured");
});

test("llm-judged with judge", () => {
  const root = workspace();
  assert.equal(one({ kind: "llm-judged", rubric: "good report" }, { root, judge: () => true }).outcome, PASS);
});
