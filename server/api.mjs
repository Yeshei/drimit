import { research, RequestError } from "./intelligence.mjs";

function send(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(data));
}
async function body(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 32768) throw new RequestError(413, "Materi terlalu panjang.");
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
  const active = new Set();
  const attempts = new Map();
  return async function handle(req, res) {
    if (req.method === "GET")
      return send(res, 200, { enabled, model: enabled ? config.model : null });
    if (req.method !== "POST") return send(res, 405, { error: "Metode tidak tersedia." });
    if (!enabled) return send(res, 503, { error: "Gemini belum dikonfigurasi di server." });
    if (req.headers["content-type"]?.split(";")[0] !== "application/json")
      return send(res, 415, { error: "Kirim JSON." });
    const disconnect = new AbortController();
    res.once("close", () => disconnect.abort());
    const signal = AbortSignal.any([disconnect.signal, AbortSignal.timeout(90000)]);
    try {
      const uid = await authenticate(req.headers.authorization, firebase, request, signal);
      if (!allowed.has(uid))
        throw new RequestError(403, "Akun ini belum diizinkan menggunakan Gemini.");
      const input = await body(req);
      const now = Date.now();
      const recent = (attempts.get(uid) || []).filter((t) => now - t < 3600000);
      if (active.has(uid) || recent.length >= 6)
        throw new RequestError(
          429,
          "Tunggu proses sebelumnya atau coba lagi nanti. Batas 6 permintaan per jam per server.",
        );
      active.add(uid);
      attempts.set(uid, [...recent, now]);
      try {
        const output = await research(input, config, signal, request);
        return send(res, 200, output);
      } finally {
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
