// Minimal CLI: validate an envelope, evaluate a run card, or drive a harness.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { validateDocument } from "./schema.js";
import { aggregateVerdict, evaluateCard } from "./verify.js";
import { buildEvidence, writeEvidence } from "./evidence.js";
import { HARNESSES, runHarness, selftest } from "./drivers.js";

function usage() {
  return `run-card <command>

  validate <file>                          validate a run card or evidence bundle
  verify <card> [--root DIR] [--exit-code N] [--json]
  run <card> --on <harness> [--root DIR] [--out FILE] [--timeout SEC]
  selftest [--on <harness>]                check harness binaries are present
`;
}

function parse(argv) {
  const [command, ...rest] = argv;
  const opts = { root: ".", timeout: 900 };
  const positional = [];
  while (rest.length) {
    const arg = rest.shift();
    if (arg === "--root") opts.root = rest.shift();
    else if (arg === "--exit-code") opts.exitCode = Number(rest.shift());
    else if (arg === "--on") opts.on = rest.shift();
    else if (arg === "--out") opts.out = rest.shift();
    else if (arg === "--timeout") opts.timeout = Number(rest.shift());
    else if (arg === "--json") opts.json = true;
    else positional.push(arg);
  }
  return { command, file: positional[0], opts };
}

export function main(argv = process.argv.slice(2)) {
  const { command, file, opts } = parse(argv);
  if (!command || command === "--help" || command === "-h") {
    console.log(usage());
    return 0;
  }
  if (command === "selftest") {
    const targets = opts.on ? [opts.on] : Object.keys(HARNESSES);
    let ok = true;
    for (const harness of targets) {
      const result = selftest(harness);
      ok &&= result.ok;
      console.log(`${result.ok ? "✓" : "✗"} ${harness}: ${result.reason}`);
    }
    return ok ? 0 : 1;
  }
  if (!file) {
    console.error("missing file\n" + usage());
    return 2;
  }
  const document = JSON.parse(readFileSync(file, "utf8"));

  if (command === "validate") {
    const errors = validateDocument(document);
    if (errors.length) {
      for (const error of errors) console.error(error);
      return 1;
    }
    console.log("valid");
    return 0;
  }

  if (command === "verify") {
    const criteria = evaluateCard(document, { root: opts.root, exitCode: opts.exitCode ?? null });
    const verdict = aggregateVerdict(criteria);
    if (opts.json) console.log(JSON.stringify({ criteria, verdict }, null, 2));
    else console.log(`${verdict.outcome} (${criteria.filter((c) => c.outcome === "pass").length}/${criteria.length} pass)`);
    return 0;
  }

  if (command === "run") {
    if (!opts.on) {
      console.error(`--on is required; one of: ${Object.keys(HARNESSES).join(", ")}`);
      return 2;
    }
    return runCommand(document, opts);
  }

  console.error(`unknown command: ${command}\n` + usage());
  return 2;
}

function artifactTargets(card) {
  const targets = (card.acceptance ?? [])
    .filter((c) => ["artifact-exists", "file-contains"].includes(c.kind))
    .map((c) => c.target)
    .filter(Boolean);
  return [...new Set(targets)];
}

function runCommand(card, opts) {
  const startedAt = new Date().toISOString();
  const run = runHarness(card, opts.on, { root: opts.root, timeoutS: opts.timeout });
  const finishedAt = new Date().toISOString();

  const artifacts = artifactTargets(card).filter((rel) => existsSync(path.join(opts.root, rel)));
  const criteria = evaluateCard(card, {
    root: opts.root,
    exitCode: run.exitCode,
    output: run.transcript.stdout,
    success: run.exitCode === 0,
  });
  const bundle = buildEvidence(card, opts.on, criteria, {
    root: opts.root,
    artifacts,
    startedAt,
    finishedAt,
    exitCode: run.exitCode,
    output: run.transcript.stdout,
    success: run.exitCode === 0,
    cost: run.cost ?? null,
  });
  if (run.transcript) bundle.transcript = { stdout: run.transcript.stdout.slice(-4000), stderr: run.transcript.stderr.slice(-2000) };

  if (opts.out) {
    writeEvidence(bundle, opts.out);
    console.log(`${bundle.verdict.outcome} -> ${opts.out}`);
  } else {
    console.log(JSON.stringify(bundle, null, 2));
  }
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exitCode = main();
}
