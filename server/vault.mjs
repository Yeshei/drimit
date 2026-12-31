import { createHash } from "node:crypto";
import { RequestError } from "./intelligence.mjs";

export const validKey = (key) => typeof key === "string" && /^[A-Za-z0-9_-]{20,256}$/.test(key);
const unavailable = () =>
  new RequestError(
    503,
    "Penyimpanan key akun belum tersedia. Periksa Secret Manager atau gunakan key sesi.",
  );
const changed = () =>
  new RequestError(409, "Key akun berubah. Muat ulang halaman terlebih dahulu.");

// Only use the Cloud Run service identity. Never accept a project, UID, token
// endpoint, secret name or version path from the browser.
export function createVault(firebase, env, request) {
  const project = env.DRIMIT_SECRET_PROJECT;
  if (!env.K_SERVICE || !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project ?? "")) return null;
  return async function open(uid, signal) {
    const name =
      "drimit-gemini-" +
      createHash("sha256")
        .update(JSON.stringify([firebase.projectId, uid]))
        .digest("hex");
    const root = "https://secretmanager.googleapis.com/v1/projects/" + project + "/secrets";
    const path = root + "/" + name;
    const metadata = await request(
      "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token",
      {
        signal,
        redirect: "error",
        headers: { "Metadata-Flavor": "Google" },
      },
    );
    if (!metadata.ok) throw unavailable();
    const token = (await metadata.json()).access_token;
    if (!token) throw unavailable();
    async function call(url, payload, allowed = []) {
      const res = await request(url, {
        signal,
        redirect: "error",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        method: payload ? "POST" : "GET",
        body: payload ? JSON.stringify(payload) : undefined,
      });
      if (allowed.includes(res.status)) return null;
      if (!res.ok) throw unavailable();
      return res.json();
    }
    const latest = await call(path + "/versions/latest", undefined, [404]);
    const version = latest?.state === "ENABLED" ? latest.name.split("/").at(-1) : null;
    if (version && !/^\d+$/.test(version)) throw unavailable();
    const check = (expected) => {
      if (expected !== version) throw changed();
    };
    const destroy = async () => {
      if (version) await call(path + "/versions/" + version + ":destroy", {});
    };
    return {
      version,
      async read(expected) {
        check(expected);
        if (!version) throw changed();
        const result = await call(path + "/versions/" + version + ":access");
        const key = Buffer.from(result.payload.data, "base64").toString();
        if (!validKey(key)) throw unavailable();
        return key;
      },
      async remove(expected) {
        check(expected);
        await destroy();
        return { version: null };
      },
      async save(key, expected) {
        check(expected);
        if (!validKey(key)) throw new RequestError(400, "Periksa format key.");
        if (!latest)
          await call(root + "?secretId=" + name, { replication: { automatic: {} } }, [409]);
        const next = await call(path + ":addVersion", {
          payload: { data: Buffer.from(key).toString("base64") },
        });
        const id = next.name.split("/").at(-1);
        if (!/^\d+$/.test(id)) throw unavailable();
        try {
          await destroy();
        } catch {
          return {
            version: id,
            warning:
              "Key baru tersimpan. Hapus versi lama di Secret Manager dan cabut key lama di Google AI Studio.",
          };
        }
        return { version: id };
      },
    };
  };
}
