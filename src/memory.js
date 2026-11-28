// YongYi recall injection for a run card.
//
// The digest endpoint is the only recall face (raw recall never reaches the
// prompt). Injection is best-effort: a missing token, an unreachable service
// or a non-200 answer leaves the prompt untouched and reports a reason. It
// never throws and never writes to the session history — this only prefixes
// the prompt for one run.
//
// Env: YONGYI_URL (default http://127.0.0.1:49375), YONGYI_TOKEN.
const DEFAULT_URL = "http://127.0.0.1:49375";

export function memoryConfigured(env = process.env) {
  return Boolean(env.YONGYI_TOKEN);
}

export async function recallDigest(card, { env = process.env, fetchImpl = fetch } = {}) {
  const memory = card.memory ?? {};
  if (!memory.recall) return { text: null, reason: "recall disabled" };
  if (!env.YONGYI_TOKEN) return { text: null, reason: "YONGYI_TOKEN not set" };

  const base = (env.YONGYI_URL || DEFAULT_URL).replace(/\/+$/, "");
  const params = new URLSearchParams();
  params.set("project", memory.project || "default");
  params.set("q", memory.query || card.input?.prompt || "");
  if (memory.budget) params.set("budget", String(memory.budget));

  try {
    const response = await fetchImpl(`${base}/digest?${params}`, {
      headers: { authorization: `Bearer ${env.YONGYI_TOKEN}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return { text: null, reason: `digest HTTP ${response.status}` };
    const text = (await response.text()).trim();
    return text ? { text, reason: null } : { text: null, reason: "empty digest" };
  } catch (error) {
    return { text: null, reason: `digest unreachable: ${error.message}` };
  }
}

export async function prepareCard(card, opts = {}) {
  const { text, reason } = await recallDigest(card, opts);
  if (!text) return { card, memory: { injected: false, reason } };
  const prompt = `[永忆 digest]\n${text}\n\n${card.input.prompt}`;
  return {
    card: { ...card, input: { ...card.input, prompt } },
    memory: { injected: true, reason: null },
  };
}
