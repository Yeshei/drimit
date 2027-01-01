import assert from "node:assert/strict";
import { test } from "node:test";
import { createServer } from "node:http";
import { once } from "node:events";
import { createIntelligenceApi } from "../server/api.mjs";

const first = "AQ.first-account-credential-001";
const second = "second-account-credential-002";
async function setup(t) {
  const secrets = new Map();
  const used = [];
  const mock = async (url, init) => {
    if (url.includes("identitytoolkit.googleapis.com")) {
      const { idToken } = JSON.parse(init.body);
      return Response.json({ users: [{ localId: idToken }] });
    }
    if (url.includes("metadata.google.internal")) {
      assert.equal(init.headers["Metadata-Flavor"], "Google");
      return Response.json({ access_token: "service-token" });
    }
    if (url.includes("generativelanguage.googleapis.com")) {
      used.push(init.headers["x-goog-api-key"]);
      if (init.method === "GET")
        return Response.json({
          name: "models/gemini-3.1-flash-lite",
          supportedGenerationMethods: ["generateContent"],
        });
      return Response.json({
        candidates: [
          {
            finishReason: "STOP",
            content: { parts: [{ inlineData: { mimeType: "image/png", data: "QUJD" } }] },
          },
        ],
      });
    }
    assert.equal(init.headers.Authorization, "Bearer service-token");
    const base = "https://secretmanager.googleapis.com/v1/projects/demo-vault/secrets";
    assert.ok(url.startsWith(base));
    if (url.startsWith(base + "?")) {
      const name = new URL(url).searchParams.get("secretId");
      assert.match(name, /^drimit-gemini-[a-f0-9]{64}$/);
      secrets.set(name, []);
      return Response.json({ name });
    }
    const name = url.slice(base.length + 1).split(/[:/]/)[0];
    const items = secrets.get(name);
    if (!items) return new Response(null, { status: 404 });
    const entry = items.at(-1);
    if (url.endsWith("/versions/latest")) {
      return Response.json({
        name: name + "/versions/" + items.length,
        state: entry ? "ENABLED" : "DESTROYED",
      });
    }
    if (url.endsWith(":addVersion")) {
      items.push(JSON.parse(init.body).payload.data);
      return Response.json({ name: name + "/versions/" + items.length });
    }
    const n = Number(/versions\/(\d+):/.exec(url)[1]);
    if (url.endsWith(":destroy")) {
      items[n - 1] = null;
      return Response.json({});
    }
    assert.ok(url.endsWith(":access"));
    assert.ok(items[n - 1]);
    return Response.json({ payload: { data: items[n - 1] } });
  };
  const server = createServer(
    createIntelligenceApi(
      { apiKey: "test", projectId: "demo-drimit" },
      { K_SERVICE: "drimit", DRIMIT_SECRET_PROJECT: "demo-vault" },
      mock,
    ),
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const call = async (uid, method = "GET", data, version, action = "media") => {
    const res = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api/" + (version ? action : "gemini-key"),
      {
        method,
        headers: {
          "content-type": "application/json",
          ...(uid ? { authorization: "Bearer " + uid } : {}),
          ...(version ? { "x-drimit-version": version } : {}),
        },
        body: JSON.stringify(data),
      },
    );
    assert.match(res.headers.get("cache-control"), /no-store/);
    const body = await res.text();
    for (const text of [first, second, "service-token"]) {
      assert.ok(!body.includes(text));
      assert.ok(!body.includes(Buffer.from(text).toString("base64")));
    }
    return { code: res.status, ...JSON.parse(body) };
  };
  return { call, secrets, used };
}
test("account key is write-only for the browser, isolated by authenticated UID and reusable after sign-in", async (t) => {
  const { call, secrets, used } = await setup(t);
  assert.equal((await call("")).code, 401);
  assert.equal((await call("a")).version, null);
  assert.equal((await call("a", "PUT", { uid: "b", key: first, version: null })).version, "1");
  assert.equal((await call("a")).version, "1");
  assert.equal((await call("b")).version, null);
  const input = { uid: "a", type: "image", text: "Water" };
  assert.equal((await call("b", "POST", input, "1")).code, 409);
  assert.equal((await call("b", "DELETE", { uid: "a", version: "1" })).code, 409);
  assert.equal((await call("a", "POST", input, "1")).code, 200);
  assert.deepEqual(used, [first]);
  assert.equal(secrets.size, 1);
});
test("rotation retires the previous version and deletion stops new requests", async (t) => {
  const { call, secrets, used } = await setup(t);
  const input = { type: "image", text: "Water" };
  await call("a", "PUT", { key: first, version: null });
  assert.equal((await call("a", "PUT", { key: second, version: "1" })).version, "2");
  assert.equal((await call("a", "DELETE", { version: "1" })).code, 409);
  assert.equal((await call("a", "POST", input, "1")).code, 409);
  assert.equal((await call("a", "POST", input, "2")).code, 200);
  assert.equal((await call("a", "DELETE", { version: "2" })).version, null);
  assert.equal((await call("a")).version, null);
  assert.equal((await call("a", "POST", input, "2")).code, 409);
  assert.deepEqual([...secrets.values()], [[null, null]]);
  assert.deepEqual(used, [second]);
});

test("model test resolves only the signed-in editor's active secret version", async (t) => {
  const { call, used } = await setup(t);
  const { version } = await call("a", "PUT", { key: first, version: null });
  assert.ok(version);
  assert.notEqual((await call("b", "POST", {}, version, "gemini-test")).code, 200);
  assert.deepEqual(await call("a", "POST", {}, version, "gemini-test"), {
    code: 200,
    model: "gemini-3.1-flash-lite",
  });
  assert.deepEqual(used, [first]);
});
