import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { execFileSync, spawnSync } from "node:child_process";
import { createIntelligenceApi } from "../server/api.mjs";
import { ffmpeg, ffprobe, rendererStatus } from "../server/renderer-tools.mjs";
import { fixture } from "./research-fixture.mjs";

const key = "AQ.mock-key_for-test-only-1234567";
async function setup(t) {
  const calls = [];
  const mock = async (url, init) => {
    if (url.includes("identitytoolkit")) return Response.json({ users: [{ localId: "editor" }] });
    if (init.method === "GET") {
      calls.push({ url, ...init });
      if (init.headers["x-goog-api-key"] !== key) return new Response(key, { status: 403 });
      return Response.json({
        name: "models/gemini-3.1-flash-lite",
        supportedGenerationMethods: ["generateContent"],
      });
    }
    calls.push({ url, key: init.headers["x-goog-api-key"], body: JSON.parse(init.body) });
    const generation = calls.at(-1).body.generationConfig;
    const type = generation.responseModalities?.[0];
    const draft = fixture();
    const data = type
      ? {
          inlineData: {
            mimeType: type === "IMAGE" ? "image/png" : "audio/L16;rate=24000",
            data: "QUJD",
          },
        }
      : {
          text: JSON.stringify(
            generation.responseJsonSchema.properties.scenes
              ? draft
              : { checks: draft.scenes.map((s, i) => ({ ...s, scene: i + 1 })) },
          ),
        };
    return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [data] } }] });
  };
  const server = createServer(createIntelligenceApi({ apiKey: "test" }, {}, mock));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const endpoint = "http://127.0.0.1:" + server.address().port;
  const post = (path, body, personal = key, auth = true) =>
    fetch(endpoint + "/api/" + path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(auth ? { authorization: "Bearer test" } : {}),
        ...(personal ? { "x-drimit-key": personal } : {}),
      },
      body: JSON.stringify(body),
    });
  return { post, calls, endpoint };
}
test("a personal key works without environment configuration only on its own request", async (t) => {
  const { post, calls } = await setup(t);
  assert.equal((await post("intelligence", fixture(), key, false)).status, 401);
  assert.equal((await post("intelligence", fixture(), "bad")).status, 400);
  const result = await post("intelligence", fixture());
  assert.equal(result.status, 200);
  assert.ok(!(await result.text()).includes(key));
  assert.equal(calls.length, 2);
  assert.ok(calls.every((c) => c.key === key && !JSON.stringify(c.body).includes(key)));
  assert.equal((await post("intelligence", fixture(), null)).status, 503);
  assert.equal((await post("media", { type: "image", text: "Air" }, null)).status, 403);
});
test("media calls require a signed-in editor and generate exactly one requested modality", async (t) => {
  const { post, calls } = await setup(t);
  assert.equal((await post("media", {}, key, false)).status, 401);
  assert.equal((await post("media", { type: "video", text: "X" })).status, 400);
  for (const type of ["image", "audio"]) {
    const response = await post("media", { type, text: "Air menguap." });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).data, "QUJD");
    const call = calls.at(-1);
    assert.equal(call.key, key);
    assert.deepEqual(call.body.generationConfig.responseModalities, [type.toUpperCase()]);
  }
  assert.equal(calls.length, 2);
});
test("render rejects unauthenticated or malformed requests", async (t) => {
  const { post } = await setup(t);
  assert.equal((await post("render", {}, null, false)).status, 401);
  assert.equal((await post("render", { scenes: [] }, null)).status, 422);
  assert.equal(
    (await post("render", { scenes: [{ frames: 90, jpeg: "not-a-jpeg", pcm: "" }] }, null)).status,
    422,
  );
});
test("public render status uses one shared probe and does not start a paid job", async (t) => {
  const { endpoint, calls } = await setup(t);
  const status = rendererStatus();
  assert.equal(status, rendererStatus());
  const response = await fetch(endpoint + "/api/render");
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual(result, await status);
  assert.deepEqual(Object.keys(result).sort(), ["ready", "source"]);
  assert.equal(typeof result.ready, "boolean");
  assert.ok(["bundled", "system"].includes(result.source));
  assert.equal(calls.length, 0);
});
const available = [ffmpeg, ffprobe].every((cmd) => spawnSync(cmd, ["-version"]).status === 0);
test(
  "render decodes and validates a two-scene H.264/AAC MP4 and rejects silent tracks",
  { skip: !available },
  async (t) => {
    const { post, calls } = await setup(t);
    const audio = Buffer.alloc(48000);
    const frames = ["blue", "orange"].map((color, i) => ({
      frames: 90 + i * 15,
      jpeg: execFileSync(ffmpeg, [
        "-v",
        "error",
        "-f",
        "lavfi",
        "-i",
        "color=c=" + color + ":s=1080x1920",
        "-frames:v",
        "1",
        "-threads",
        "1",
        "-vcodec",
        "mjpeg",
        "-f",
        "image2pipe",
        "-",
      ]).toString("base64"),
      pcm: audio.toString("base64"),
    }));
    assert.equal((await post("render", { scenes: frames }, null)).status, 422);
    for (let i = 0; i < 24000; i++)
      audio.writeInt16LE(Math.round(16000 * Math.sin(i * 0.13)), i * 2);
    for (const frame of frames) frame.pcm = audio.toString("base64");
    const res = await post("render", { scenes: frames }, null);
    if (!res.ok) assert.fail(await res.text());
    assert.equal(res.headers.get("content-type"), "video/mp4");
    const mp4 = Buffer.from(await res.arrayBuffer());
    assert.equal(mp4.toString("ascii", 4, 8), "ftyp");
    const info = execFileSync(
      ffprobe,
      ["-v", "error", "-show_entries", "format=duration", "-of", "json", "pipe:0"],
      { input: mp4 },
    );
    assert.equal(Number(JSON.parse(info).format.duration), 6.5);
    assert.equal(calls.length, 0);
  },
);

test("connection test checks model metadata only, redacts failures and limits attempts separately", async (t) => {
  const { post, calls } = await setup(t);
  assert.equal((await post("gemini-test", {}, key, false)).status, 401);
  assert.equal((await post("gemini-test", {}, null)).status, 403);
  assert.equal((await post("gemini-test", {}, "bad")).status, 400);
  assert.equal(calls.length, 0);
  const denied = await post("gemini-test", {}, key + "bad");
  assert.equal(denied.status, 403);
  assert.ok(!(await denied.text()).includes(key));
  for (let i = 0; i < 11; i++) {
    const response = await post("gemini-test", {});
    assert.deepEqual(await response.json(), { model: "gemini-3.1-flash-lite" });
  }
  assert.equal((await post("gemini-test", {})).status, 429);
  assert.equal(calls.length, 12);
  for (const call of calls) {
    assert.equal(
      call.url,
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite",
    );
    assert.equal(call.method, "GET");
    assert.equal(call.redirect, "error");
    assert.equal(call.body, undefined);
  }
  assert.equal((await post("intelligence", fixture())).status, 200);
});

test("Gemini auth keys keep their prefix and malformed input stops before the provider", async (t) => {
  const { post, calls } = await setup(t);
  for (const invalid of [
    key.replace(".", ""),
    "AQ.." + key,
    key + ".extra",
    key + " x",
    "AQ." + "x".repeat(254),
  ]) {
    const result = await post("gemini-test", {}, invalid);
    assert.equal(result.status, 400);
    assert.match((await result.json()).error, /AQ\./);
  }
  assert.equal(calls.length, 0);
  const result = await post("gemini-test", {});
  assert.equal(result.status, 200);
  assert.equal(calls[0].headers["x-goog-api-key"], key);
  const legacy = "AIza" + "test-only_".repeat(3);
  assert.equal((await post("intelligence", fixture(), legacy)).status, 200);
  assert.equal(calls.at(-1).key, legacy);
});
