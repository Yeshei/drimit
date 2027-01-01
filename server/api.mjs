import { keyFormatError, validKey } from "./gemini-key-format.mjs";
import { createVault } from "./vault.mjs";
import { generateMedia } from "./media.mjs";
import { searchPublications } from "./publications.mjs";
import { rendererStatus } from "./renderer-tools.mjs";
import { render } from "./render.mjs";
import { research, RequestError } from "./intelligence.mjs";

function send(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(data));
}
async function body(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limit) throw new RequestError(413, "Materi terlalu panjang.");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    throw new RequestError(400, "Format permintaan salah.");
  }
}

// Firebase Auth performs token validation. Do not trust a user ID from the client.
async function authenticate(header, firebase, request, signal) {
  const token = /^Bearer ([^\s]+)$/.exec(header ?? "")?.[1];
  const denied = new RequestError(401, "Masuk ulang dengan akun Google.");
  if (!token) throw denied;
  const result = await request(
    "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" +
      encodeURIComponent(firebase.apiKey),
    {
      method: "POST",
      redirect: "error",
      signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: token }),
    },
  );
  if (!result.ok) throw denied;
  const user = (await result.json()).users?.[0];
  if (!user?.localId || user.disabled) throw denied;
  return user.localId;
}

export function createIntelligenceApi(firebase, env = process.env, request = fetch) {
  const config = { key: env.GEMINI_API_KEY, model: env.DRIMIT_GEMINI_MODEL };
  const allowed = new Set(
    (env.DRIMIT_AI_UIDS || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );
  const enabled = Boolean(config.key && /^gemini-[a-z0-9.-]+$/.test(config.model) && allowed.size);
  const vault = createVault(firebase, env, request);
  const active = new Set();
  const attempts = new Map();
  let rendering = false;
  return async function handle(req, res) {
    const path = req.url.split("?")[0];
    const testing = path === "/api/gemini-test";
    const sources = path === "/api/sources";
    const account = path === "/api/gemini-key";
    const media = path === "/api/media";
    const video = path === "/api/render";
    if (video && req.method === "GET") return send(res, 200, await rendererStatus());
    if (req.method === "GET" && path === "/api/intelligence")
      return send(res, 200, { enabled, model: enabled ? config.model : null });
    if (account && !vault && req.method === "GET") return send(res, 200, { available: false });
    if (account && !vault) return send(res, 503, { error: "Penyimpanan akun belum diaktifkan." });
    if (account ? !["GET", "PUT", "DELETE"].includes(req.method) : req.method !== "POST")
      return send(res, 405, { error: "Metode tidak tersedia." });
    let personal = req.headers["x-drimit-key"];
    const saved = req.headers["x-drimit-version"];
    if (saved !== undefined && (!/^\d+$/.test(saved) || personal !== undefined || !vault))
      return send(res, 409, { error: "Periksa key akun di Settings." });
    if (personal !== undefined && !validKey(personal))
      return send(res, 400, { error: keyFormatError });
    if ((media || testing) && !personal && !saved)
      return send(res, 403, { error: "Tambahkan key pribadi di Settings." });
    const useServerKey = !account && !video && !sources && !saved && !personal;
    if (useServerKey && !enabled)
      return send(res, 503, { error: "Gemini belum dikonfigurasi di server." });
    if (req.method !== "GET" && req.headers["content-type"]?.split(";")[0] !== "application/json")
      return send(res, 415, { error: "Kirim JSON." });
    const disconnect = new AbortController();
    res.once("close", () => disconnect.abort());
    const signal = AbortSignal.any([
      disconnect.signal,
      AbortSignal.timeout(video ? 180000 : 90000),
    ]);
    try {
      const uid = await authenticate(req.headers.authorization, firebase, request, signal);
      if (useServerKey && !allowed.has(uid))
        throw new RequestError(403, "Akun ini belum diizinkan menggunakan Gemini.");
      const now = Date.now();
      if (account && req.method === "GET") {
        const store = await vault(uid, signal);
        return send(res, 200, { version: store.version });
      }
      const category = testing
        ? "test"
        : sources
          ? "sources"
          : account
            ? "account"
            : video
              ? "render"
              : media
                ? "media"
                : "research";
      const bucket = category + "/" + uid;
      const limit = sources || testing ? 12 : media ? 24 : 6;
      for (const [id, values] of attempts) if (now - values.at(-1) >= 3600000) attempts.delete(id);
      const recent = (attempts.get(bucket) ?? []).filter((t) => now - t < 3600000);
      if (active.has(uid) || recent.length >= limit || (video && rendering))
        throw new RequestError(
          429,
          "Server sibuk atau batas " + limit + " permintaan per jam tercapai. Coba lagi nanti.",
        );
      active.add(uid);
      if (video) rendering = true;
      attempts.set(bucket, [...recent, now]);
      try {
        const input = await body(req, video ? 30 * 1024 * 1024 : 32768);
        if (sources) return send(res, 200, await searchPublications(input, signal, request));
        if (account) {
          const store = await vault(uid, signal);
          const status =
            req.method === "PUT"
              ? await store.save(input?.key, input?.version)
              : await store.remove(input?.version);
          return send(res, 200, status);
        }
        if (video) {
          const mp4 = await render(input, signal);
          res.writeHead(200, {
            "Content-Type": "video/mp4",
            "Content-Length": mp4.length,
            "Cache-Control": "private, no-store",
          });
          return res.end(mp4);
        }
        if (saved) personal = await (await vault(uid, signal)).read(saved);
        if (media) return send(res, 200, await generateMedia(input, personal, signal, request));
        const credentials = personal ? { key: personal, model: "gemini-3.1-flash-lite" } : config;
        if (testing) {
          // Read model metadata only. Do not send prompts or return upstream diagnostics.
          const response = await request(
            "https://generativelanguage.googleapis.com/v1beta/models/" + credentials.model,
            {
              method: "GET",
              redirect: "error",
              headers: { "x-goog-api-key": credentials.key },
              signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
            },
          );
          if (response.status === 429)
            throw new RequestError(429, "Batas permintaan Gemini tercapai. Coba lagi nanti.");
          if ([400, 401, 403].includes(response.status))
            throw new RequestError(403, "Google menolak akses. Periksa API key dan pembatasannya.");
          if (!response.ok)
            throw new RequestError(502, "Model riset belum bisa diakses. Coba lagi nanti.");
          const model = await response.json();
          if (
            model.name !== "models/" + credentials.model ||
            !model.supportedGenerationMethods?.includes("generateContent")
          )
            throw new RequestError(502, "Dukungan penulisan naskah belum terkonfirmasi.");
          return send(res, 200, { model: credentials.model });
        }
        return send(res, 200, await research(input, credentials, signal, request));
      } finally {
        if (video) rendering = false;
        active.delete(uid);
      }
    } catch (error) {
      if (res.destroyed) return;
      if (error instanceof RequestError) return send(res, error.status, { error: error.message });
      return send(res, signal.aborted ? 504 : 502, {
        error: "Layanan AI tidak tersedia. Draf lama tetap tersimpan.",
      });
    }
  };
}
