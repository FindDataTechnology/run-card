// Build an evidence bundle from criterion rows. The bundle is validated
// against its shipped schema before it leaves this module. Cost is omitted
// when unknown rather than filled with 0.
import { createHash } from "node:crypto";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

import { validateEvidence } from "./schema.js";
import { aggregateVerdict } from "./verify.js";

export function sha256File(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

export function buildEvidence(card, harness, criteria, {
  root = ".",
  artifacts = [],
  cost = null,
  startedAt = new Date().toISOString(),
  finishedAt = new Date().toISOString(),
  durationS = null,
  exitCode = undefined,
  output = undefined,
  success = undefined,
  facts = undefined,
} = {}) {
  const duration = durationS ?? (Date.parse(finishedAt) - Date.parse(startedAt)) / 1000;

  const artifactRows = artifacts.map((rel) => {
    const absolute = path.isAbsolute(rel) ? rel : path.join(root, rel);
    return {
      path: path.isAbsolute(rel) ? rel : path.relative(root, absolute),
      sha256: sha256File(absolute),
      bytes: statSync(absolute).size,
    };
  });

  const bundle = {
    schema: "evidence-bundle/1",
    card_id: card.id ?? "",
    harness,
    started_at: startedAt,
    finished_at: finishedAt,
    duration_s: duration,
    criteria,
    artifacts: artifactRows,
    verdict: aggregateVerdict(criteria),
  };
  if (exitCode !== undefined) bundle.exit_code = exitCode;
  if (typeof success === "boolean") bundle.success = success;
  if (typeof output === "string") bundle.output = output;
  if (facts !== undefined) bundle.facts = facts;
  if (cost !== null) bundle.cost = cost;

  const errors = validateEvidence(bundle);
  if (errors.length) throw new Error(`invalid evidence bundle: ${errors.join("; ")}`);
  return bundle;
}

export function writeEvidence(bundle, file) {
  writeFileSync(file, `${JSON.stringify(bundle, null, 2)}\n`, "utf8");
}
