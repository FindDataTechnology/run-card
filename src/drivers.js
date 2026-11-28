// Harness drivers: turn a run card into one real CLI invocation.
//
// A driver only knows how to spawn a harness headlessly; it does not interpret
// the task. Known per-harness quirks (prompt quoting, stdin closing, XDG
// isolation) live here so a new harness is one table entry, not a new code path.
import { spawnSync } from "node:child_process";

export const HARNESSES = {
  "claude-code": {
    bin: "claude",
    args: (prompt) => ["-p", prompt],
    // Claude Code reads the prompt from argv; stdin must stay closed or it
    // waits for input that will never come.
    stdin: "ignore",
  },
  codex: {
    bin: "codex",
    // --skip-git-repo-check: a run card workspace need not be a git repo.
    args: (prompt) => ["exec", "--skip-git-repo-check", prompt],
    stdin: "ignore",
  },
  "gemini-cli": {
    bin: "gemini",
    // auto_edit lets the headless run write artifacts; default blocks on
    // approval that nobody is there to give.
    args: (prompt) => ["-p", prompt, "--approval-mode", "auto_edit"],
    stdin: "ignore",
  },
  qwen: {
    bin: "qwen",
    // -y auto-approves writes. Verified headless on this machine; a failing MCP
    // server is logged and skipped rather than aborting the run.
    args: (prompt) => ["-p", prompt, "-y"],
    stdin: "ignore",
  },
};

export function buildInvocation(card, harness) {
  const driver = HARNESSES[harness];
  if (!driver) throw new Error(`unknown harness: ${harness}`);
  const prompt = card?.input?.prompt;
  if (typeof prompt !== "string" || !prompt.trim()) throw new Error("run card has no input.prompt");
  return { bin: driver.bin, args: driver.args(prompt), stdin: driver.stdin };
}

export function runHarness(card, harness, { root = ".", timeoutS = 900, env = process.env } = {}) {
  let invocation;
  try {
    invocation = buildInvocation(card, harness);
  } catch (error) {
    return { exitCode: null, transcript: { stdout: "", stderr: error.message }, cost: null };
  }

  const started = Date.now();
  const run = spawnSync(invocation.bin, invocation.args, {
    cwd: root,
    env,
    encoding: "utf8",
    stdio: [invocation.stdin, "pipe", "pipe"],
    timeout: timeoutS * 1000,
    shell: process.platform === "win32",
  });
  const durationMs = Date.now() - started;

  if (run.error) {
    return { exitCode: null, transcript: { stdout: run.stdout ?? "", stderr: `${run.error.code ?? run.error.message}` }, durationMs, cost: null };
  }
  return {
    exitCode: run.status,
    transcript: { stdout: run.stdout ?? "", stderr: run.stderr ?? "" },
    durationMs,
    // No ledger is available from a local CLI; cost is unknown, not zero.
    cost: null,
  };
}

export function selftest(harness) {
  const driver = HARNESSES[harness];
  if (!driver) return { ok: false, reason: `unknown harness: ${harness}` };
  const run = spawnSync(driver.bin, ["--version"], { encoding: "utf8", timeout: 10_000 });
  if (run.error) return { ok: false, reason: `cannot start ${driver.bin}: ${run.error.code ?? run.error.message}` };
  return { ok: run.status === 0, reason: (run.stdout || run.stderr || "").trim().split("\n")[0] };
}
