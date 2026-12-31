"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { auth } from "@/lib/firebase";
import { StudioDialog } from "./StudioDialog";

type Status = { version: string | null; warning?: string };
type Session = {
  uid?: string;
  personal: boolean;
  mode: "session" | "account" | "none";
  vault: "loading" | "ready" | "offline";
  setKey: (value: string) => void;
  update: (key: string | null) => Promise<void>;
  warning?: string;
  post: (
    path: "sources" | "intelligence" | "media" | "render",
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

// Remounted on account change. Only the optional session key is held in memory.
// Saved credentials are resolved inside the server for the authenticated UID.
export function GeminiSession({ uid, children }: { uid?: string; children: ReactNode }) {
  const [key, setKey] = useState("");
  const [status, setStatus] = useState<Status | null>();
  const version = status?.version;
  const mode = key ? "session" : version ? "account" : "none";
  const vault = status === undefined ? "loading" : status ? "ready" : "offline";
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
    setKey("");
  }
  async function post(path: Parameters<Session["post"]>[0], body: object, signal?: AbortSignal) {
    const headers: Record<string, string> = {};
    if (path !== "render" && path !== "sources") {
      if (key) headers["X-Drimit-Key"] = key;
      else if (version) headers["X-Drimit-Version"] = version;
    }
    return authorized(uid, path, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: signal ?? AbortSignal.timeout(105000),
    });
  }
  return (
    <Context.Provider
      value={{
        uid,
        personal: mode !== "none",
        mode,
        vault,
        update,
        setKey,
        post,
        warning: status?.warning,
      }}
    >
      {children}
    </Context.Provider>
  );
}

export function KeySettings() {
  const { uid, mode, vault, update, setKey, warning } = useGemini();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  async function persist(value: string | null) {
    setBusy(true);
    setMessage("");
    try {
      await update(value);
      setMessage(
        value
          ? "Key akun tersimpan. Google akan memeriksanya saat permintaan pertama."
          : "Key akun dihapus dari DRIMIT.",
      );
    } catch (e) {
      setMessage(
        e instanceof Error && e.name === "Error"
          ? e.message
          : "Status penyimpanan belum diketahui. Muat ulang sebelum mencoba lagi.",
      );
    } finally {
      setBusy(false);
      setDeleting(false);
    }
  }
  return (
    <section className="aw-card p-6 space-y-4">
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <h2 className="font-semibold text-xl">Gemini API key</h2>
        <span className="aw-badge-paper">
          {mode === "session" ? "Sesi ini" : mode === "account" ? "Tersimpan di akun" : "Opsional"}
        </span>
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
      ) : vault === "loading" ? (
        <p role="status">Memeriksa key akun…</p>
      ) : mode === "session" ? (
        <>
          <p className="text-sm">
            Key hanya ada di memori tab ini hingga kamu memuat ulang atau keluar.
          </p>
          <button
            type="button"
            className={btn}
            onClick={() => {
              setKey("");
              setMessage("");
            }}
          >
            Hapus key sesi
          </button>
        </>
      ) : (
        <>
          <p className="text-sm text-steel">
            {vault === "offline"
              ? "Penyimpanan akun belum tersedia. Key sesi hilang saat kamu memuat ulang atau keluar."
              : mode === "account"
                ? "Key tersimpan di Google Cloud Secret Manager. Kamu bisa langsung memakainya setelah login kembali. Isi kolom di bawah hanya untuk mengganti key."
                : "Simpan di Google Cloud Secret Manager untuk memakai key setelah login kembali. Key sesi hilang saat halaman dimuat ulang atau kamu keluar."}
          </p>
          <form
            className="flex flex-wrap gap-3"
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault();
              const input = e.currentTarget.elements.namedItem("personalKey") as HTMLInputElement;
              const value = input.value.trim();
              if (!window.isSecureContext) return setMessage("Gunakan HTTPS atau localhost.");
              if (!/^[A-Za-z0-9_-]{20,256}$/.test(value))
                return setMessage("Periksa kembali format API key.");
              input.value = "";
              setMessage("");
              if ((e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "save")
                void persist(value);
              else setKey(value);
            }}
          >
            <input
              className="aw-input min-w-0 flex-1 basis-64 px-4 min-h-11"
              type="password"
              autoComplete="new-password"
              name="personalKey"
              aria-label="Gemini API key"
              placeholder={mode === "account" ? "Tempel key pengganti" : "Tempel API key pribadi"}
              required
              maxLength={256}
              disabled={busy}
            />
            {vault === "ready" && (
              <button className="aw-btn-primary min-h-11 px-5" disabled={busy} value="save">
                {mode === "account" ? "Ganti key akun" : "Simpan untuk akun ini"}
              </button>
            )}
            {mode === "account" ? (
              <button
                type="button"
                className={btn}
                disabled={busy}
                onClick={() => setDeleting(true)}
              >
                Hapus key akun
              </button>
            ) : (
              <button className={btn} disabled={busy} value="session">
                Gunakan di sesi ini
              </button>
            )}
          </form>
        </>
      )}
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
      {warning && <p role="alert">{warning}</p>}
      {deleting && (
        <StudioDialog labelId="delete-key" busy={busy} onClose={() => setDeleting(false)}>
          <div className="aw-card p-6 space-y-4">
            <h3 className="font-semibold text-lg" id="delete-key">
              Hapus key akun?
            </h3>
            <p>
              DRIMIT akan menghapus key tersimpan. Untuk mencabut key di Google, gunakan Google AI
              Studio.
            </p>
            <div className="dialog-actions flex gap-2 justify-end">
              <button className={btn} disabled={busy} onClick={() => setDeleting(false)}>
                Batal
              </button>
              <button
                className="aw-btn-primary px-4 min-h-11"
                disabled={busy}
                onClick={() => void persist(null)}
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
const btn = "aw-btn-neutral min-h-11 px-4";
