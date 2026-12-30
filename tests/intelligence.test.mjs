import assert from "node:assert/strict";
import { test } from "node:test";
import { once } from "node:events";
import { createServer } from "node:http";
import { createIntelligenceApi } from "../server/api.mjs";
import { fixture } from "./research-fixture.mjs";

const env = {
  GEMINI_API_KEY: "unit-test-secret",
  DRIMIT_GEMINI_MODEL: "gemini-test",
  DRIMIT_AI_UIDS: "editor",
};
async function setup(t, options = {}) {
  const draft = fixture();
  const checks = draft.scenes.map((s, i) => ({ scene: i + 1, supported: true, reason: s.reason }));
  const calls = [];
  const request = async (url, init) => {
    if (url.startsWith("https://identitytoolkit.googleapis.com/")) {
      assert.deepEqual(JSON.parse(init.body), { idToken: "example" });
      if (options.authDenied) return new Response(null, { status: 400 });
      return Response.json({ users: [{ localId: options.uid || "editor" }] });
    }
    assert.equal(
      url,
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent",
    );
    assert.equal(init.headers["x-goog-api-key"], env.GEMINI_API_KEY);
    const body = JSON.parse(init.body);
    calls.push(body);
    if (options.wait) await options.wait();
    if (options.status)
      return new Response("private provider diagnostics", { status: options.status });
    const result = body.generationConfig.responseJsonSchema.properties.scenes
      ? { scenes: draft.scenes }
      : { checks };
    return Response.json({
      candidates: [
        { finishReason: "STOP", content: { parts: [{ text: JSON.stringify(result) }] } },
      ],
    });
  };
  const server = createServer(
    createIntelligenceApi({ apiKey: "test" }, options.env ?? env, request),
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const endpoint = "http://127.0.0.1:" + server.address().port + "/api/intelligence";
  const post = (input = draft, token = "Bearer example") =>
    fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: token },
      body: JSON.stringify(input),
    });
  return { post, calls, checks, draft, endpoint };
}
test("not configured, unauthenticated or unauthorized requests cannot invoke Gemini", async (t) => {
  const off = await setup(t, { env: {} });
  assert.deepEqual(await (await fetch(off.endpoint)).json(), { enabled: false, model: null });
  assert.equal((await off.post()).status, 503);
  const denied = await setup(t, { uid: "unlisted" });
  assert.equal((await denied.post(undefined, "")).status, 401);
  assert.equal((await denied.post()).status, 403);
  assert.equal(denied.calls.length + off.calls.length, 0);
});
test("two provider calls, evidence links and separate review verdict", async (t) => {
  const { post, calls, checks, draft } = await setup(t);
  checks[3].supported = false;
  const response = await post();
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual(result.sources, draft.sources);
  assert.equal(result.scenes[3].supported, false);
  assert.equal(calls.length, 2);
  assert.ok(!JSON.stringify(result).includes(env.GEMINI_API_KEY));
  assert.ok(!JSON.stringify(calls[1]).includes("example.org"));
  assert.ok(!JSON.stringify(JSON.parse(calls[1].contents[0].parts[0].text)).includes("supported"));
});
test("rejects invalid and duplicate references before generation", async (t) => {
  const { post, draft, calls } = await setup(t);
  draft.sources[1].url = draft.sources[0].url + "#alias";
  assert.equal((await post()).status, 400);
  draft.sources[1].url = "data:text/plain,invalid";
  assert.equal((await post()).status, 400);
  assert.equal(calls.length, 0);
});
test("fabricated evidence never reaches the reviewer", async (t) => {
  const { post, draft, calls } = await setup(t);
  draft.scenes[2].evidence = "Kutipan yang sama sekali tidak terdapat pada sumber.";
  assert.equal((await post()).status, 422);
  assert.equal(calls.length, 1);
});
test("incomplete reviews fail closed and provider errors are sanitized", async (t) => {
  const x = await setup(t);
  x.checks.pop();
  assert.equal((await x.post()).status, 502);
  const limited = await setup(t, { status: 429 });
  const response = await limited.post();
  assert.equal(response.status, 429);
  assert.ok(!(await response.text()).includes("private provider"));
});
test("per-instance request ceiling applies even to repeated failures", async (t) => {
  const x = await setup(t, { status: 500 });
  for (let i = 0; i < 6; i++) assert.equal((await x.post()).status, 502);
  assert.equal((await x.post()).status, 429);
  assert.equal(x.calls.length, 6);
});

test("invalid Firebase tokens and oversized requests are rejected before Gemini", async (t) => {
  const denied = await setup(t, { authDenied: true });
  assert.equal((await denied.post()).status, 401);
  const x = await setup(t);
  assert.equal((await x.post({ topic: "a".repeat(33000) })).status, 413);
  assert.equal(denied.calls.length + x.calls.length, 0);
});

test("a second request from an active editor cannot duplicate the generation", async (t) => {
  const started = Promise.withResolvers();
  const resume = Promise.withResolvers();
  const x = await setup(t, {
    wait: () => {
      started.resolve();
      return resume.promise;
    },
  });
  const first = x.post();
  try {
    await started.promise;
    assert.equal((await x.post()).status, 429);
    assert.equal(x.calls.length, 1);
  } finally {
    resume.resolve();
  }
  assert.equal((await first).status, 200);
  assert.equal(x.calls.length, 2);
});

test("insufficient evidence does not trigger a second paid call", async (t) => {
  const x = await setup(t);
  x.draft.scenes = [];
  assert.equal((await x.post()).status, 422);
  assert.equal(x.calls.length, 1);
});
