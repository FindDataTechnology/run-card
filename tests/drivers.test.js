import { test } from "node:test";
import assert from "node:assert/strict";

import { HARNESSES, buildInvocation, runHarness, selftest } from "../src/drivers.js";

const card = { schema: "run-card/1", id: "rc", input: { prompt: "say hi" }, acceptance: [{ id: "a", kind: "machine", assert: "exit_code == 0" }], deadline: { seconds_max: 10 } };

test("v1 harnesses", () => assert.deepEqual(Object.keys(HARNESSES).sort(), ["claude-code", "codex", "gemini-cli", "qwen"]));

test("build invocation", () => {
  const claude = buildInvocation(card, "claude-code");
  assert.equal(claude.bin, "claude");
  assert.deepEqual(claude.args, ["-p", "say hi"]);
  const codex = buildInvocation(card, "codex");
  assert.equal(codex.bin, "codex");
  assert.equal(codex.args.at(-1), "say hi");
});

test("unknown harness is an honest failure", () => {
  const run = runHarness(card, "nope", { root: "." });
  assert.equal(run.exitCode, null);
  assert.match(run.transcript.stderr, /unknown harness/);
});

test("missing prompt is an honest failure", () => {
  const run = runHarness({ ...card, input: {} }, "claude-code", { root: "." });
  assert.equal(run.exitCode, null);
  assert.match(run.transcript.stderr, /no input.prompt/);
});

test("selftest reports presence", () => {
  const got = selftest("claude-code");
  assert.equal(typeof got.ok, "boolean");
});
