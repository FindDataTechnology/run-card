import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";

import { prepareCard, recallDigest } from "../src/memory.js";

const card = (memory = {}) => ({
  schema: "run-card/1",
  id: "rc",
  input: { prompt: "write the report" },
  acceptance: [{ id: "a", kind: "command-succeeds" }],
  deadline: { seconds_max: 10 },
  memory,
});

async function withServer(handler, fn) {
  const server = createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("disabled recall is a no-op", async () => {
  const got = await recallDigest(card({ recall: false }), { env: {} });
  assert.equal(got.text, null);
  assert.equal(got.reason, "recall disabled");
});

test("missing token is a no-op with a reason", async () => {
  const got = await recallDigest(card({ recall: true }), { env: {} });
  assert.equal(got.text, null);
  assert.match(got.reason, /YONGYI_TOKEN/);
});

test("digest is fetched with a bearer and prefixed to the prompt", async () => {
  let seen;
  await withServer((req, res) => {
    seen = req.headers.authorization;
    res.writeHead(200, { "content-type": "text/plain" });
    res.end("handoff: the report template is at docs/tpl.md");
  }, async (url) => {
    const got = await prepareCard(card({ recall: true, query: "report" }), {
      env: { YONGYI_URL: url, YONGYI_TOKEN: "person-token" },
    });
    assert.equal(got.memory.injected, true);
    assert.match(got.card.input.prompt, /^\[永忆 digest\]/);
    assert.match(got.card.input.prompt, /report template/);
    assert.match(got.card.input.prompt, /write the report$/);
    assert.equal(seen, "Bearer person-token");
  });
});

test("a non-200 digest leaves the prompt untouched", async () => {
  await withServer((_req, res) => {
    res.writeHead(401);
    res.end("nope");
  }, async (url) => {
    const got = await prepareCard(card({ recall: true }), {
      env: { YONGYI_URL: url, YONGYI_TOKEN: "bad" },
    });
    assert.equal(got.memory.injected, false);
    assert.match(got.memory.reason, /401/);
    assert.equal(got.card.input.prompt, "write the report");
  });
});

test("an unreachable service leaves the prompt untouched", async () => {
  const got = await prepareCard(card({ recall: true }), {
    env: { YONGYI_URL: "http://127.0.0.1:1", YONGYI_TOKEN: "x" },
  });
  assert.equal(got.memory.injected, false);
  assert.match(got.memory.reason, /unreachable/);
});
