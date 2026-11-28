// Deterministic evaluation of a run card's acceptance.
//
// The criterion kinds are the ones `paas/server/task-flow.js` already uses
// (`artifact-exists`, `command-succeeds`, `output-contains`, `llm-judged`),
// plus the two a portable card needs to read real files (`file-contains`,
// `exit-code`). There is no second assertion language: adding a kind here is
// the only way to add a check.
//
// Three outcomes, never two: pass / fail / unknown. `unknown` is not a pass.
// A judge with no judge supplied is unknown; a file that cannot be read is
// unknown; a declared check that never ran is not agreement.
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";

export const PASS = "pass";
export const FAIL = "fail";
export const UNKNOWN = "unknown";

function result(outcome, observed, why) {
  return { outcome, ...(observed === undefined ? {} : { observed }), ...(why ? { why } : {}) };
}

function asRow(id, kind, r) {
  return { id, kind, ...r };
}

export function resolveInside(root, p) {
  const rootReal = realpathSync(root);
  const candidate = path.isAbsolute(p) ? p : path.join(rootReal, p);
  const normalized = path.resolve(candidate);
  const inside = (x) => x === rootReal || x.startsWith(rootReal + path.sep);
  if (!inside(normalized)) throw new Error(`path escapes workspace: ${p}`);
  try {
    if (!inside(realpathSync(normalized))) throw new Error(`path escapes workspace: ${p}`);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  return normalized;
}

function fileBytes(root, rel) {
  const file = resolveInside(root, rel);
  return existsSync(file) ? statSync(file).size : null;
}

function criterionOutcome(criterion, evidence, { root, judge }) {
  const { kind } = criterion;
  switch (kind) {
    case "artifact-exists": {
      const listed = (evidence.artifacts ?? []).some((a) => a?.path === criterion.target && (a?.bytes ?? 0) > 0);
      if (listed) return result(PASS, true);
      const bytes = fileBytes(root, criterion.target);
      if (bytes === null) return result(FAIL, false);
      return result(bytes > 0 ? PASS : FAIL, bytes);
    }
    case "command-succeeds": {
      if (typeof evidence.success !== "boolean") return result(UNKNOWN, undefined, "no execution result");
      return result(evidence.success ? PASS : FAIL, evidence.success);
    }
    case "output-contains": {
      if (typeof evidence.output !== "string") return result(UNKNOWN, undefined, "no captured output");
      const found = evidence.output.includes(String(criterion.expect));
      return result(found ? PASS : FAIL, found);
    }
    case "file-contains": {
      let text;
      try {
        text = readFileSync(resolveInside(root, criterion.target), "utf8");
      } catch (error) {
        return result(UNKNOWN, undefined, error.code === "ENOENT" ? `file not found: ${criterion.target}` : error.message);
      }
      const found = text.includes(String(criterion.expect));
      return result(found ? PASS : FAIL, found);
    }
    case "exit-code": {
      if (evidence.exitCode === null || evidence.exitCode === undefined) return result(UNKNOWN, undefined, "exit code was not captured");
      const ok = Number(evidence.exitCode) === Number(criterion.expect);
      return result(ok ? PASS : FAIL, evidence.exitCode);
    }
    case "llm-judged": {
      if (typeof judge !== "function") return result(UNKNOWN, undefined, "no judge configured");
      const passed = judge(criterion.rubric, evidence) === true;
      return result(passed ? PASS : FAIL, passed);
    }
    default:
      return result(UNKNOWN, undefined, `unknown criterion kind: '${kind}'`);
  }
}

export function evaluateCard(card, {
  root = ".",
  exitCode = null,
  output = null,
  success = null,
  artifacts = [],
  facts = {},
  judge = null,
} = {}) {
  const evidence = {
    exitCode,
    output: output ?? undefined,
    success: success ?? (exitCode === null || exitCode === undefined ? undefined : exitCode === 0),
    artifacts,
    facts,
  };
  return (card.acceptance ?? []).map((criterion) =>
    asRow(criterion.id ?? "", criterion.kind ?? "unknown", criterionOutcome(criterion, evidence, { root, judge })),
  );
}

export function aggregateVerdict(rows) {
  const outcomes = rows.map((row) => row.outcome);
  const outcome = outcomes.includes(FAIL) ? FAIL : outcomes.includes(UNKNOWN) || outcomes.length === 0 ? UNKNOWN : PASS;
  return { outcome, by: "criteria" };
}
