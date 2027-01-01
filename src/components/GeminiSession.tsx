"use client";

import { createContext, useContext, useEffect, useState, useRef, type ReactNode } from "react";
import {
  deviceRecord,
  openDeviceKey,
  sealDeviceKey,
  supportsDeviceKeys,
  type DeviceRecord,
} from "@/lib/device-key";
import { keyFormatError, validKey } from "../../server/gemini-key-format.mjs";
import { auth } from "@/lib/firebase";
import { StudioDialog } from "./StudioDialog";

type Status = { version: string | null; warning?: string };
type Session = {
  uid?: string;
  personal: boolean;
  mode: "device" | "session" | "account" | "none";
  vault: "loading" | "ready" | "offline";
  device: "loading" | "unsupported" | "empty" | "saved";
  connection: "untested" | "verified" | "failed";
  activate: (value: string) => void;
  manageDevice: (action: "save" | "unlock" | "delete", value?: string) => Promise<void>;
  test: () => Promise<string>;
  update: (key: string | null) => Promise<void>;
  warning?: string;
  post: (
    path: "gemini-test" | "sources" | "intelligence" | "media" | "render",
    body: object,
    signal?: AbortSignal,
  ) => Promise<Response>;
};
const Context = createContext<Session | null>(null);
export const useGemini = () => useContext(Context)!;

async function authorized(uid: string | undefined, path: string, init: RequestInit) {
  const user = auth.currentUser;
  if (!uid || user?.uid !== uid) throw new Error("Masuk dengan akun proyek terlebih dahulu.");
  const token = await user.getIdToken();
  if (auth.currentUser !== user) throw new Error("Akun berubah. Muat ulang proyek.");
  const response = await fetch("/api/" + path, {
    ...init,
    redirect: "error",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
      ...init.headers,
    },
  });
  if (!response.ok) {
    const info = await response.json().catch(() => null);
    throw new Error(info?.error || "Permintaan gagal. Coba lagi.");
  }
  return response;
}

// The parent remounts this provider on account changes. Only explicitly
// unlocked credentials are available to the current tab.
export function GeminiSession({ uid, children }: { uid?: string; children: ReactNode }) {
  const [active, setActive] = useState<{ key: string; revision?: string }>({ key: "" });
  const epoch = useRef(0);
  const [connection, setConnection] = useState<Session["connection"]>("untested");
  const [record, setRecord] = useState<DeviceRecord>();
  const [available, setAvailable] = useState<boolean>();
  const [status, setStatus] = useState<Status | null>();
  const version = status?.version;
  const mode = active.key ? (active.revision ? "device" : "session") : version ? "account" : "none";
  const device =
    available === undefined ? "loading" : record ? "saved" : available ? "empty" : "unsupported";
  const vault = status === undefined ? "loading" : status ? "ready" : "offline";
  function activate(key: string, revision?: string) {
    epoch.current++;
    setActive({ key, revision });
    setConnection("untested");
  }
  useEffect(() => {
    if (!uid) return;
    let mounted = true;
    async function load() {
      try {
        const [saved, supported] = await Promise.all([deviceRecord(uid!), supportsDeviceKeys()]);
        if (!mounted) return;
        setRecord(saved);
        setAvailable(supported);
      } catch {
        if (mounted) setAvailable(false);
      }
    }
    void load();
    return () => {
      mounted = false;
    };
  }, [uid]);
  useEffect(() => {
    if (!uid) return;
    const controller = new AbortController();
    authorized(uid, "gemini-key", {
      method: "GET",
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
    })
      .then((r) => r.json())
      .then((data) => {
        if (!controller.signal.aborted) setStatus(data.available === false ? null : data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus(null);
      });
    return () => controller.abort();
  }, [uid]);
  async function update(value: string | null) {
    const res = await authorized(uid, "gemini-key", {
      method: value === null ? "DELETE" : "PUT",
      body: JSON.stringify({ key: value, version }),
      signal: AbortSignal.timeout(20000),
    });
    setStatus(await res.json());
    activate("");
  }
  function ensureAccount() {
    if (!uid || auth.currentUser?.uid !== uid) throw new Error("Akun berubah. Masuk ulang.");
    return uid;
  }
  async function manageDevice(action: "save" | "unlock" | "delete", value?: string) {
    const owner = ensureAccount();
    if (action === "delete") {
      await deviceRecord(owner, { expected: record?.revision });
      setRecord(undefined);
      if (active.revision) activate("");
      return;
    }
    if (!available) throw new Error("Browser ini belum mendukung penyimpanan dengan passkey.");
    if (action === "unlock") {
      if (!record) throw new Error("Key perangkat belum tersedia.");
      const key = await openDeviceKey(owner, record);
      ensureAccount();
      if ((await deviceRecord(owner))?.revision !== record.revision)
        throw new Error("Key perangkat berubah. Muat ulang halaman.");
      activate(key, record.revision);
      return;
    }
    const key = value || active.key;
    if (!key) throw new Error("Masukkan key terlebih dahulu.");
    const next = await sealDeviceKey(owner, key, record);
    ensureAccount();
    await deviceRecord(owner, { expected: record?.revision, next });
    setRecord(next);
    activate(key, next.revision);
  }
  async function post(path: Parameters<Session["post"]>[0], body: object, signal?: AbortSignal) {
    const headers: Record<string, string> = {};
    if (path !== "render" && path !== "sources") {
      if (active.revision && (await deviceRecord(ensureAccount()))?.revision !== active.revision) {
        activate("");
        throw new Error("Key perangkat berubah di tab lain. Muat ulang halaman.");
      }
      if (active.key) headers["X-Drimit-Key"] = active.key;
      else if (version) headers["X-Drimit-Version"] = version;
    }
    return authorized(uid, path, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: signal ?? AbortSignal.timeout(105000),
    });
  }
  async function test() {
    if (mode === "none") throw new Error("Aktifkan key pribadi terlebih dahulu.");
    const current = ++epoch.current;
    try {
      const result = await post("gemini-test", {}, AbortSignal.timeout(18000));
      const { model } = await result.json();
      if (!model) throw new Error("Respons pemeriksaan tidak valid.");
      if (current === epoch.current) setConnection("verified");
      return model;
    } catch (error) {
      if (current === epoch.current) setConnection("failed");
      throw error;
    }
  }
  return (
    <Context.Provider
      value={{
        uid,
        personal: mode !== "none",
        mode,
        vault,
        update,
        device,
        activate,
        manageDevice,
        test,
        connection,
        post,
        warning: status?.warning,
      }}
    >
      {children}
    </Context.Provider>
  );
}

const btn = "aw-btn-neutral min-h-11 px-4 text-sm disabled:opacity-50";
const primary = "aw-btn-primary min-h-11 px-5 text-sm disabled:opacity-50";

export function KeySettings() {
  const { uid, mode, vault, device, connection, activate, update, manageDevice, test, warning } =
    useGemini();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<"account" | "device" | null>(null);
  const stored = device === "saved";
  const label = {
    device: "Perangkat ini · Terbuka",
    account: "Tersimpan di akun",
    session: "Sesi ini",
    none: stored ? "Perangkat ini · Terkunci" : "Belum aktif",
  }[mode];
  async function run(task: () => Promise<string>) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      setMessage(await task());
    } catch (error) {
      setMessage(
        error instanceof Error && error.name === "Error"
          ? error.message
          : error instanceof Error && ["NotAllowedError", "NotSupportedError"].includes(error.name)
            ? "Verifikasi passkey dibatalkan atau tidak tersedia. Kamu bisa menggunakan key sesi."
            : "Operasi gagal. Periksa passkey, penyimpanan browser, atau koneksi lalu coba lagi.",
      );
    } finally {
      setBusy(false);
      setDeleting(null);
    }
  }
  const saveLocal = (value?: string) =>
    run(async () => {
      await manageDevice("save", value);
      return "Key terenkripsi tersimpan di browser ini. Buka dengan passkey setelah masuk kembali.";
    });
  return (
    <section className="aw-card p-6 space-y-4" id="gemini-key">
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <h2 className="font-semibold text-xl">Gemini API key</h2>
        <span className="aw-badge-paper">{label}</span>
      </div>
      <p className="text-sm text-steel">
        Gunakan{" "}
        <a
          className="underline"
          href="https://aistudio.google.com/apikey"
          target="_blank"
          rel="noreferrer"
        >
          key dari Google AI Studio
        </a>{" "}
        untuk riset, ilustrasi dan narasi. Permintaan AI diproses oleh server DRIMIT dan ditagih
        sesuai paket Google milikmu.
      </p>
      {!uid ? (
        <p className="text-sm">Masuk dengan Google untuk menggunakan key pribadi.</p>
      ) : vault === "loading" || device === "loading" ? (
        <p role="status">Memeriksa penyimpanan…</p>
      ) : (
        <>
          {device === "unsupported" ? (
            <p className="text-sm text-steel">
              Penyimpanan perangkat tidak tersedia. Gunakan key sesi atau browser yang mendukung
              passkey dengan PRF dan IndexedDB.
            </p>
          ) : (
            <p className="text-sm text-steel">
              Simpan dengan passkey yang mendukung PRF di browser pribadi. Key tetap terenkripsi
              setelah refresh atau keluar dan harus dibuka kembali. Menghapus data situs akan
              menghapus salinan ini.
            </p>
          )}
          {stored && (
            <div className="flex gap-2 flex-wrap">
              {mode === "device" ? (
                <button
                  className={btn}
                  disabled={busy}
                  onClick={() => {
                    activate("");
                    setMessage("");
                  }}
                >
                  Kunci perangkat
                </button>
              ) : (
                <button
                  className={primary}
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await manageDevice("unlock");
                      return "Key perangkat aktif di tab ini.";
                    })
                  }
                >
                  Buka dengan passkey
                </button>
              )}
              <button className={btn} disabled={busy} onClick={() => setDeleting("device")}>
                Hapus key perangkat
              </button>
            </div>
          )}
          {mode === "session" ? (
            <>
              <p className="text-sm">Key sesi hilang saat kamu memuat ulang atau keluar.</p>
              <div className="flex flex-wrap gap-2">
                {device === "empty" && (
                  <button disabled={busy} className={primary} onClick={() => void saveLocal()}>
                    Simpan di perangkat ini
                  </button>
                )}
                <button
                  disabled={busy}
                  className={btn}
                  onClick={() => {
                    activate("");
                    setMessage("");
                  }}
                >
                  Hapus key sesi
                </button>
              </div>
            </>
          ) : (
            <form
              className="flex flex-wrap gap-3"
              autoComplete="off"
              onSubmit={(e) => {
                e.preventDefault();
                const input = e.currentTarget.elements.namedItem("personalKey") as HTMLInputElement;
                const value = input.value.trim();
                if (!window.isSecureContext) return setMessage("Gunakan HTTPS atau localhost.");
                if (!validKey(value)) return setMessage(keyFormatError);
                const method = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
                input.value = "";
                setMessage("");
                if (method === "device") void saveLocal(value);
                else if (method === "save")
                  void run(async () => {
                    await update(value);
                    return "Key akun tersimpan di Secret Manager.";
                  });
                else activate(value);
              }}
            >
              <p id="key-format" className="text-sm text-steel">
                Tempel key lengkap, termasuk titik pada awalan <code>AQ.</code>
              </p>
              <input
                aria-describedby="key-format"
                autoCapitalize="none"
                spellCheck={false}
                className="aw-input min-w-0 w-full px-4 min-h-11"
                type="password"
                autoComplete="new-password"
                name="personalKey"
                aria-label="Gemini API key"
                placeholder={
                  mode === "device" || mode === "account"
                    ? "Tempel key pengganti"
                    : "Tempel API key pribadi"
                }
                required
                disabled={busy}
              />
              {mode !== "account" && (device === "empty" || mode === "device") && (
                <button className={primary} disabled={busy} value="device">
                  {stored ? "Ganti key perangkat" : "Simpan di perangkat ini"}
                </button>
              )}
              {vault === "ready" && !stored && (
                <button className={btn} disabled={busy} value="save">
                  {mode === "account" ? "Ganti key akun" : "Simpan untuk akun ini"}
                </button>
              )}
              {mode === "account" ? (
                <button
                  type="button"
                  className={btn}
                  disabled={busy}
                  onClick={() => setDeleting("account")}
                >
                  Hapus key akun
                </button>
              ) : (
                <button className={btn} disabled={busy} value="session">
                  Gunakan di sesi ini
                </button>
              )}
            </form>
          )}
          {mode !== "none" && (
            <div className="flex flex-wrap items-center gap-3 border-t border-cloud pt-4">
              <button
                className={btn}
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const model = await test();
                    return (
                      "Akses ke " + model + " terverifikasi. Tes ini tidak menguji kuota generasi."
                    );
                  })
                }
              >
                Tes koneksi
              </button>
              <span className="text-sm">
                {connection === "verified"
                  ? "Terhubung ke model riset"
                  : connection === "failed"
                    ? "Tes koneksi gagal"
                    : "Koneksi belum diuji"}
              </span>
              <p className="text-xs text-steel">
                Memeriksa akses model melalui Google tanpa membuat konten.
              </p>
            </div>
          )}
        </>
      )}
      {busy && <p role="status">Memproses…</p>}
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
      {warning && <p role="alert">{warning}</p>}
      {deleting && (
        <StudioDialog labelId="delete-key" busy={busy} onClose={() => setDeleting(null)}>
          <div className="aw-card p-6 space-y-4">
            <h3 className="font-semibold text-lg" id="delete-key">
              {deleting === "device" ? "Hapus key perangkat?" : "Hapus key akun?"}
            </h3>
            <p>
              {deleting === "device"
                ? "Salinan terenkripsi di browser ini akan dihapus. Passkey tetap ada di pengelola passkey."
                : "Key di Secret Manager akan dihapus."}{" "}
              Untuk mencabut key di Google, gunakan Google AI Studio.
            </p>
            <div className="dialog-actions flex gap-2 justify-end">
              <button className={btn} disabled={busy} onClick={() => setDeleting(null)}>
                Batal
              </button>
              <button
                className={primary}
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    if (deleting === "device") await manageDevice("delete");
                    else await update(null);
                    return "Key dihapus dari DRIMIT.";
                  })
                }
              >
                Hapus
              </button>
            </div>
          </div>
        </StudioDialog>
      )}
    </section>
  );
}
