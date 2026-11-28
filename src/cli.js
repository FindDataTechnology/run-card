// Minimal CLI: validate an envelope, evaluate a run card, or drive a harness.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { validateDocument, validateListing } from "./schema.js";
import { aggregateVerdict, evaluateCard } from "./verify.js";
import { buildEvidence, writeEvidence } from "./evidence.js";
import { HARNESSES, runHarness, selftest } from "./drivers.js";
import { prepareCard } from "./memory.js";
import { listingFromManifest } from "./listing.js";

function usage() {
  return `run-card <command>

  validate <file>                          validate a run card or evidence bundle
  verify <card> [--root DIR] [--exit-code N] [--json]
  run <card> --on <harness> [--root DIR] [--out FILE] [--timeout SEC] [--no-memory]
  listing <manifest>                       draft a capability-listing/1 from a manifest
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
    else if (arg === "--no-memory") opts.noMemory = true;
    else if (arg === "--json") opts.json = true;
    else positional.push(arg);
  }
  return { command, file: positional[0], opts };
}

export async function main(argv = process.argv.slice(2)) {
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

  if (command === "listing") {
    const listing = listingFromManifest(document);
    const errors = validateListing(listing);
    if (errors.length) {
      for (const error of errors) console.error(error);
      return 1;
    }
    console.log(JSON.stringify(listing, null, 2));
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

async function runCommand(card, opts) {
  const prepared = opts.noMemory
    ? { card, memory: { injected: false, reason: "disabled by --no-memory" } }
    : await prepareCard(card);
  const runCard = prepared.card;
  const startedAt = new Date().toISOString();
  const run = runHarness(runCard, opts.on, { root: opts.root, timeoutS: opts.timeout });
  const finishedAt = new Date().toISOString();

  const artifacts = artifactTargets(runCard).filter((rel) => existsSync(path.join(opts.root, rel)));
  const criteria = evaluateCard(runCard, {
    root: opts.root,
    exitCode: run.exitCode,
    output: run.transcript.stdout,
    success: run.exitCode === 0,
  });
  const bundle = buildEvidence(runCard, opts.on, criteria, {
    root: opts.root,
    artifacts,
    startedAt,
    finishedAt,
    exitCode: run.exitCode,
    output: run.transcript.stdout,
    success: run.exitCode === 0,
    cost: run.cost ?? null,
  });
  bundle.memory = prepared.memory;
  if (run.transcript) bundle.transcript = { stdout: run.transcript.stdout.slice(-4000), stderr: run.transcript.stderr.slice(-2000) };

  if (opts.out) {
    writeEvidence(bundle, opts.out);
    console.log(`${bundle.verdict.outcome} -> ${opts.out}${prepared.memory.injected ? " (memory injected)" : ""}`);
  } else {
    console.log(JSON.stringify(bundle, null, 2));
  }
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exitCode = await main();
}
