"use client";

import { useEffect, useRef, useState } from "react";
import { useGemini } from "./GeminiSession";
import { discoverSources, findSources } from "@/lib/auto-research";
import { reviewIsCurrent } from "@/lib/review";
import type { EditorialResearch, ResearchResult, ResearchSource } from "@/types/studio";
import { StudioDialog } from "./StudioDialog";
import { useDraft } from "./EditorDrafts";

type Props = {
  projectId: string;
  topic: string;
  revision: string;
  saved?: EditorialResearch;
  scripts: Array<{ displayText: string; ttsText: string }>;
  editorDirty: boolean;
  canEdit: boolean;
  canResearch: boolean;
  onSignIn: () => void;
  onOpenSettings: () => void;
  onReopen?: () => Promise<void>;
  onSave: (result: ResearchResult | null, approvals: boolean[]) => Promise<void>;
};

type Work = {
  preview?: ResearchSource[];
  sources: ResearchSource[];
  candidate: ResearchResult | null;
  revision: string;
  approvals: boolean[];
};

const field = "aw-input w-full min-h-11 px-3 py-2 text-sm";
const secondary = "aw-btn-neutral min-h-11 px-4 text-sm disabled:opacity-50";
const primary = "aw-btn-primary min-h-11 px-5 text-sm disabled:opacity-50";
const empty: Work = { sources: [], candidate: null, revision: "", approvals: [] };

function WikipediaCredit() {
  return (
    <p className="text-xs text-steel">
      Ringkasan dari kontributor Wikipedia ·{" "}
      <a
        className="underline"
        href="https://creativecommons.org/licenses/by-sa/4.0/"
        target="_blank"
        rel="noreferrer"
      >
        CC BY-SA 4.0
      </a>
    </p>
  );
}

function sourceLabel(url: string) {
  const host = URL.parse(url)?.hostname;
  switch (host) {
    case "doi.org":
      return "DOI";
    case "dspace.mit.edu":
      return "Repositori MIT";
    case "science.nasa.gov":
      return "NASA Science";
    case "news.berkeley.edu":
      return "Berkeley News";
    case "id.wikipedia.org":
    case "en.wikipedia.org":
      return "Wikipedia";
    default:
      return host;
  }
}

function SourceLink({ source }: { source: ResearchSource }) {
  if (!source || !/^https:\/\//i.test(source.url)) return <span>Sumber tidak tersedia</span>;
  return (
    <a
      className="underline underline-offset-4 font-medium break-words"
      href={source.url}
      target="_blank"
      rel="noopener noreferrer"
    >
      {source.title} ↗
    </a>
  );
}

export function ResearchPanel({
  projectId,
  topic,
  revision,
  saved,
  scripts,
  editorDirty,
  canEdit,
  canResearch,
  onSignIn,
  onOpenSettings,
  onReopen,
  onSave,
}: Props) {
  const { personal, post, vault, uid, device, connection } = useGemini();
  const [provider, setProvider] = useState<{ enabled: boolean; model: string | null }>();
  const [retryQuery, setRetryQuery] = useState<string | null>(null);
  const [keyword, setKeyword] = useState(topic);
  const [language, setLanguage] = useState<"id" | "en">("id");
  const [matches, setMatches] = useState<ResearchSource[]>([]);
  const [busy, setBusy] = useState<"discover" | "search" | "generate" | "save" | null>(null);
  const [message, setMessage] = useState("");
  const [confirm, setConfirm] = useState<
    "automatic" | "discover" | "preview" | "generate" | "replace" | null
  >(null);
  const [reopenRevision, setReopenRevision] = useState<string | null>(null);
  const discovery = useRef<AbortController | null>(null);
  useEffect(
    () => () => discovery.current?.abort(),
    [projectId, topic, revision, canEdit, editorDirty],
  );
  const work = useDraft<Work>("research/" + projectId, empty);
  const { sources, candidate, approvals, preview } = work.value;
  const result = candidate ?? saved;
  const needsReview = !!saved && !reviewIsCurrent(saved, scripts);
  const reviewing = !!candidate || needsReview;
  const stale = !!work.value.revision && work.value.revision !== revision;
  const allAccepted = approvals.length === 6 && approvals.filter(Boolean).length === 6;
  const failed = result?.scenes.some((scene) => !scene.supported);
  const locked = device === "saved" && !personal;
  const hasKey =
    personal || (!locked && device !== "loading" && vault !== "loading" && !!provider?.enabled);
  const canGenerate = hasKey && canEdit && !editorDirty && !busy;
  const checking = !personal && (!provider || vault === "loading" || device === "loading");
  const canSearch = !!uid && canResearch;
  const generating = confirm === "automatic" || confirm === "generate" || confirm === "preview";
  const discovering = confirm === "automatic" || confirm === "discover";
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/intelligence", { cache: "no-store", signal: controller.signal })
      .then((r) => r.json())
      .then(setProvider)
      .catch(() => {
        if (!controller.signal.aborted) setProvider({ enabled: false, model: null });
      });
    return () => controller.abort();
  }, []);
  const add = (source: ResearchSource) => {
    if (sources.length >= 4 || sources.some((item) => item.url === source.url)) {
      setMessage("Pilih maksimal empat sumber berbeda.");
      return false;
    }
    work.update({ sources: [...sources, source] });
    setMessage("");
    return true;
  };
  const search = async () => {
    setBusy("search");
    setMessage("");
    setMatches([]);
    try {
      const rows = await findSources(keyword.trim(), language);
      setMatches(rows);
      if (!rows.length)
        setMessage(
          "Tidak ada hasil. Coba kata kunci yang lebih pendek atau tambahkan kutipan sendiri.",
        );
    } catch {
      setMessage("Pencarian Wikipedia gagal. Coba lagi atau tambahkan sumber sendiri.");
    } finally {
      setBusy(null);
    }
  };
  const run = async () => {
    const action = confirm;
    setConfirm(null);
    setMessage("");
    if (busy || !canSearch || (action !== "discover" && (!canEdit || editorDirty))) return;
    try {
      if (
        action === "automatic" ||
        action === "generate" ||
        action === "discover" ||
        action === "preview"
      ) {
        if (action !== "discover" && !canGenerate) return;
        let selected = action === "preview" ? (preview ?? []) : sources;
        if (action === "automatic" || action === "discover") {
          setBusy("discover");
          const controller = new AbortController();
          discovery.current = controller;
          const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]);
          try {
            selected = await discoverSources(
              retryQuery?.trim() || topic,
              signal,
              fetch,
              async (query, searchSignal) => {
                const response = await post("sources", { query }, searchSignal);
                return response.json();
              },
            );
            signal.throwIfAborted();
            if (action === "discover") work.update({ preview: selected });
            if (selected.every((source) => sourceLabel(source.url) === "Wikipedia")) {
              setMessage(
                "Hanya sumber Wikipedia yang tersedia untuk usulan ini. Periksa kembali kutipan sebelum menerapkan naskah.",
              );
            }
          } catch (error) {
            if (controller.signal.aborted) return;
            setRetryQuery(retryQuery ?? topic);
            if (signal.aborted)
              throw new Error("Pencarian terlalu lama. Coba lagi. Gemini belum dipanggil.");
            throw error;
          } finally {
            discovery.current = null;
          }
        }
        if (action === "discover" || selected.length < 2) return;
        setBusy("generate");
        const response = await post("intelligence", { topic, sources: selected });
        const data = await response.json();
        work.update({ candidate: data, approvals: [], revision });
      } else if (action === "replace" && allAccepted && !failed && !stale) {
        setBusy("save");
        await onSave(candidate, approvals);
        work.reset();
        setRetryQuery(null);
        setMatches([]);
        setMessage("Tinjauan tersimpan. Periksa hasilnya di tab Script.");
      }
    } catch (err) {
      setMessage(
        err instanceof Error && err.name === "Error"
          ? err.message
          : "Permintaan gagal. Periksa koneksi sebelum mencoba lagi.",
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <section className="aw-card p-5 sm:p-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-xl text-obsidian">Riset & naskah</h2>
          <span className="aw-badge-paper">
            {!uid
              ? "Mode pratinjau"
              : personal
                ? connection === "verified"
                  ? "Gemini · Terhubung"
                  : connection === "failed"
                    ? "Gemini · Tes gagal"
                    : "Gemini · Key pribadi"
                : locked
                  ? "Key terkunci"
                  : checking
                    ? "Memeriksa server…"
                    : provider?.enabled
                      ? "Gemini · " + provider.model
                      : "Gemini belum terhubung"}
          </span>
        </div>
        {!uid ? (
          <div className="space-y-2 text-sm">
            <p>Masuk dengan Google untuk mencari publikasi dan mengelola naskah proyekmu.</p>
            <button className={secondary} type="button" onClick={onSignIn}>
              Masuk untuk riset
            </button>
          </div>
        ) : !canResearch ? (
          <p>Pilih proyek milik akun ini untuk menjalankan riset.</p>
        ) : (
          <>
            {!canEdit && (
              <div className="aw-subtle-panel p-4 space-y-2 text-sm">
                <p>
                  Kamu bisa mencari sumber di tahap ini. Penulisan dan penggantian naskah hanya
                  tersedia di Gate 1.
                </p>
                {onReopen && (
                  <button
                    type="button"
                    disabled={!!busy || editorDirty}
                    className={secondary}
                    onClick={() => setReopenRevision(revision)}
                  >
                    Kembali ke Gate 1
                  </button>
                )}
              </div>
            )}
            {editorDirty && (
              <p className="text-sm">
                Simpan atau buang draf editor sebelum mengubah naskah atau tahap proyek.
              </p>
            )}
            {!candidate && !checking && (!hasKey || connection === "failed") && (
              <div className="flex flex-wrap gap-3 items-center justify-between text-sm">
                <p>
                  {locked
                    ? "Buka key perangkat dengan passkey untuk membuat naskah."
                    : connection === "failed"
                      ? "Tes terakhir gagal. Periksa key di Settings."
                      : "Pencarian bisa langsung dijalankan. Hubungkan Gemini untuk membuat naskah."}
                </p>
                <button
                  type="button"
                  className={secondary}
                  disabled={!!busy}
                  onClick={onOpenSettings}
                >
                  {locked
                    ? "Buka key di Settings"
                    : connection === "failed"
                      ? "Periksa koneksi"
                      : "Hubungkan Gemini"}
                </button>
              </div>
            )}
          </>
        )}
        {!candidate && (
          <fieldset className="space-y-4 min-w-0" disabled={!!busy}>
            <p className="text-sm text-steel">
              Agen memilih 2–4 sumber untuk “{topic}” dari jurnal, publikasi universitas, NASA
              Science, dan Wikipedia. Gemini menyusun enam scene dengan kutipan yang bisa kamu
              periksa.
            </p>
            {retryQuery !== null && (
              <label className="block space-y-2 text-sm">
                <span>Coba kata kunci lain tanpa mengubah judul proyek</span>
                <input
                  className={field}
                  value={retryQuery}
                  maxLength={160}
                  placeholder={topic}
                  onChange={(event) => setRetryQuery(event.target.value)}
                />
              </label>
            )}
            {canSearch && (
              <>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    className={canGenerate ? secondary : primary}
                    onClick={() => setConfirm("discover")}
                  >
                    {busy === "discover"
                      ? "Mencari sumber…"
                      : preview
                        ? "Cari ulang sumber"
                        : "Cari sumber saja"}
                  </button>
                  {canEdit && hasKey && (
                    <button
                      type="button"
                      className={primary}
                      disabled={!canGenerate}
                      onClick={() => setConfirm(preview ? "preview" : "automatic")}
                    >
                      {busy === "generate"
                        ? "Menulis dan memeriksa…"
                        : preview
                          ? "Buat naskah dari hasil ini"
                          : "Cari sumber & buat naskah"}
                    </button>
                  )}
                </div>
                <p className="text-xs text-steel">
                  Pencarian saja tidak memakai Gemini. Penulisan dan pemeriksaan naskah dapat
                  dikenai biaya hingga dua permintaan di luar batas simulasi.
                </p>
                {preview && (
                  <div className="aw-subtle-panel p-4 space-y-3 text-sm">
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <h3 className="font-semibold">Hasil pencarian ({preview.length})</h3>
                      <button
                        type="button"
                        className="underline"
                        onClick={() => {
                          work.update({ preview: undefined });
                          setMessage("");
                        }}
                      >
                        Tutup hasil
                      </button>
                    </div>
                    {preview.map((source) => (
                      <div key={source.url} className="break-words space-y-1">
                        <p className="text-xs text-steel">{sourceLabel(source.url)}</p>
                        <SourceLink source={source} />
                        <details>
                          <summary className="cursor-pointer">
                            {source.excerpt.slice(0, 120)}…
                          </summary>
                          <p>{source.excerpt}</p>
                        </details>
                      </div>
                    ))}
                    {preview.some((s) => sourceLabel(s.url) === "Wikipedia") && <WikipediaCredit />}
                  </div>
                )}
              </>
            )}
            <details
              className="space-y-4 border-t border-cloud pt-4"
              open={sources.length > 0 || !canSearch}
            >
              <summary className="cursor-pointer font-semibold text-sm">
                Pilih sumber sendiri (opsional)
              </summary>
              <p className="text-sm text-steel">
                Pilih 2–4 sumber untuk digunakan sebagai pengganti pencarian otomatis.
              </p>
              <form
                className="flex flex-wrap gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void search();
                }}
              >
                <input
                  className={field + " flex-1 min-w-36"}
                  required
                  minLength={2}
                  maxLength={200}
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  aria-label="Kata kunci Wikipedia"
                />
                <select
                  aria-label="Bahasa Wikipedia"
                  className="aw-input px-3 text-sm"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value === "en" ? "en" : "id")}
                >
                  <option value="id">ID</option>
                  <option value="en">EN</option>
                </select>
                <button className={secondary} disabled={keyword.trim().length < 2}>
                  {busy === "search" ? "Mencari…" : "Cari sumber"}
                </button>
              </form>
              {keyword.trim().length < 2 && (
                <p className="text-xs text-steel">
                  Masukkan minimal dua karakter untuk mencari di Wikipedia.
                </p>
              )}
              {matches.map((item) => (
                <div key={item.url} className="aw-subtle-panel p-4 text-sm space-y-2">
                  <div className="flex items-center flex-wrap justify-between gap-2">
                    <SourceLink source={item} />
                    <button
                      className={secondary}
                      type="button"
                      disabled={sources.length >= 4 || sources.some((s) => s.url === item.url)}
                      onClick={() => add(item)}
                    >
                      {sources.some((s) => s.url === item.url) ? "Dipilih" : "Pilih"}
                    </button>
                  </div>
                  <details>
                    <summary className="cursor-pointer text-steel">
                      {item.excerpt.slice(0, 105)}…
                    </summary>
                    <p className="mt-2">{item.excerpt}</p>
                  </details>
                </div>
              ))}
              {matches.length > 0 && <WikipediaCredit />}
              <details className="text-sm">
                <summary className="cursor-pointer font-semibold">Tambahkan sumber sendiri</summary>
                <form
                  className="pt-3 space-y-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const form = event.currentTarget;
                    const values = new FormData(form);
                    const url = URL.parse(String(values.get("url")));
                    const excerpt = String(values.get("excerpt")).replace(/\s+/g, " ").trim();
                    const title = String(values.get("title")).trim();
                    if (
                      !title ||
                      url?.protocol !== "https:" ||
                      url.username ||
                      url.password ||
                      excerpt.length < 60
                    ) {
                      setMessage("Isi judul, URL HTTPS, dan kutipan minimal 60 karakter.");
                      return;
                    }
                    url.hash = "";
                    if (add({ url: url.href, title, excerpt })) form.reset();
                  }}
                >
                  <input
                    className={field}
                    name="title"
                    aria-label="Judul sumber"
                    placeholder="Judul publikasi"
                    maxLength={180}
                    required
                  />
                  <input
                    className={field}
                    name="url"
                    type="url"
                    aria-label="URL sumber"
                    placeholder="https://"
                    maxLength={500}
                    required
                  />
                  <textarea
                    className={field}
                    name="excerpt"
                    aria-label="Kutipan sumber"
                    rows={4}
                    placeholder="Tempel kutipan yang relevan (60–2.000 karakter)"
                    minLength={60}
                    maxLength={2000}
                    required
                  />
                  <p className="text-xs text-steel">
                    Pastikan kutipan sesuai dengan halaman asli. URL yang ditempel tidak dibaca
                    otomatis.
                  </p>
                  <button className={secondary} disabled={sources.length >= 4}>
                    Tambahkan kutipan
                  </button>
                </form>
              </details>
              {sources.map((s, i) => (
                <div
                  key={s.url}
                  className="border-t border-cloud pt-3 flex gap-2 text-sm justify-between items-start"
                >
                  <details className="min-w-0 break-words">
                    <summary className="cursor-pointer">
                      {i + 1}. {s.title}
                    </summary>
                    <p className="pt-2">{s.excerpt}</p>
                    <SourceLink source={s} />
                  </details>
                  <button
                    type="button"
                    className="text-steel underline"
                    onClick={() => work.update({ sources: sources.filter((x) => x.url !== s.url) })}
                  >
                    Hapus
                  </button>
                </div>
              ))}
              {canEdit && hasKey && sources.length < 2 && (
                <p className="text-xs text-steel">
                  Pilih minimal dua sumber untuk membuat naskah manual.
                </p>
              )}
              {canEdit && hasKey && (
                <button
                  type="button"
                  className={primary}
                  disabled={!canGenerate || sources.length < 2}
                  onClick={() => setConfirm("generate")}
                >
                  {busy === "generate" ? "Menulis dan memeriksa…" : "Buat naskah AI"} ·{" "}
                  {sources.length}
                  /4
                </button>
              )}
            </details>
          </fieldset>
        )}
        {message && (
          <p className="text-sm font-medium" role="status">
            {message}
          </p>
        )}
        {busy === "discover" && (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span role="status">
              Menelusuri jurnal, publikasi kampus, NASA Science, dan Wikipedia…
            </span>
            <button type="button" className="underline" onClick={() => discovery.current?.abort()}>
              Batalkan pencarian
            </button>
          </div>
        )}
        {busy === "generate" && (
          <p role="status" className="text-sm">
            Naskah lama tetap tersimpan selama pemeriksaan.
          </p>
        )}
      </section>

      {result && (
        <section className="aw-card p-5 sm:p-7 space-y-5">
          <h3 className="text-lg font-semibold">
            {candidate
              ? "Tinjau usulan AI"
              : needsReview
                ? "Tinjau ulang perubahan"
                : "Riset yang diterapkan"}
          </h3>
          <p className="text-sm text-steel">
            {result.model} · {new Date(result.generatedAt).toLocaleDateString("id-ID")} ·{" "}
            {reviewing
              ? "Bandingkan klaim dan kedua teks dengan sumber aslinya."
              : "Ditinjau editor."}{" "}
            Pemeriksaan AI menggunakan kutipan terpilih.
          </p>
          <details className="aw-subtle-panel p-4 text-sm">
            <summary className="font-semibold cursor-pointer">
              Sumber riset ({result.sources.length})
            </summary>
            {result.sources.map((source, index) => (
              <div key={source.url} className="mt-4 space-y-1 break-words">
                <p className="text-xs text-steel">
                  {index + 1}. {sourceLabel(source.url)} ·{" "}
                  {result.scenes.some((scene) => scene.source === index + 1)
                    ? "Dikutip"
                    : "Bahan bacaan"}
                </p>
                <SourceLink source={source} />
                <p>{source.excerpt}</p>
              </div>
            ))}
          </details>
          {result.sources.some((s) => /^https:\/\/(id|en)\.wikipedia\.org\//.test(s.url)) && (
            <WikipediaCredit />
          )}
          {result.scenes.map((s, i) => {
            const text = candidate ? s : scripts[i];
            const changed = text?.displayText !== s.displayText || text?.ttsText !== s.ttsText;
            return (
              <article key={i} className="border-t border-cloud pt-4 space-y-2 text-sm break-words">
                <div className="flex flex-wrap items-center gap-2 justify-between">
                  <h4 className="font-semibold text-base">
                    {i + 1}. {s.title}
                  </h4>
                  <span className={s.supported ? "aw-badge-paper" : "aw-badge-ember"}>
                    {!s.supported
                      ? "Bukti kurang"
                      : changed
                        ? "Naskah diedit"
                        : "Didukung menurut AI"}
                  </span>
                </div>
                <p>{s.claim}</p>
                <blockquote className="border-l-2 border-ember pl-3 text-steel">
                  “{s.evidence}”
                  <div className="mt-1">
                    {sourceLabel(result.sources[s.source - 1]?.url)} ·{" "}
                    <SourceLink source={result.sources[s.source - 1]} />
                  </div>
                </blockquote>
                <p className="text-steel">Catatan AI untuk versi awal · {s.reason}</p>
                <p>
                  <strong>Layar</strong> · {text?.displayText}
                </p>
                <p>
                  <strong>Narasi</strong> · {text?.ttsText}
                </p>
                {reviewing && (candidate || changed) && (
                  <details>
                    <summary className="cursor-pointer text-steel">
                      {candidate ? "Bandingkan dengan naskah saat ini" : "Lihat naskah awal AI"}
                    </summary>
                    <p>Layar · {candidate ? scripts[i]?.displayText : s.displayText}</p>
                    <p>Narasi · {candidate ? scripts[i]?.ttsText : s.ttsText}</p>
                  </details>
                )}
                <details>
                  <summary className="cursor-pointer text-steel">Arahan visual awal</summary>
                  {s.visualPrompt}
                </details>
                {reviewing && (
                  <label className="flex gap-2 py-2 items-center font-medium">
                    <input
                      className="w-5 h-5 accent-obsidian"
                      type="checkbox"
                      checked={!!approvals[i]}
                      disabled={!!busy || !s.supported || stale || !canEdit || editorDirty}
                      onChange={(e) => {
                        const next = [...approvals];
                        next[i] = e.target.checked;
                        work.update({ approvals: next, revision });
                      }}
                    />
                    Saya sudah memeriksa sumber dan naskah
                  </label>
                )}
              </article>
            );
          })}
          {reviewing && (
            <>
              {stale && (
                <p role="alert">Proyek sudah berubah. Ulangi tinjauan pada versi terbaru.</p>
              )}
              {failed && (
                <p role="alert">
                  Ada klaim yang belum didukung. Perbaiki sumber dan buat usulan baru.
                </p>
              )}
              <div className="flex gap-3 flex-wrap">
                <button
                  type="button"
                  className={primary}
                  disabled={!!busy || !canEdit || editorDirty || !allAccepted || failed || stale}
                  onClick={() => setConfirm("replace")}
                >
                  {candidate ? "Terapkan naskah" : "Simpan tinjauan"} ·{" "}
                  {approvals.filter(Boolean).length}/6
                </button>
                <button
                  type="button"
                  className={secondary}
                  disabled={!!busy}
                  onClick={() => {
                    setMessage("");
                    work.update({ candidate: null, revision: "", approvals: [] });
                  }}
                >
                  {candidate ? "Tolak usulan" : "Ulangi tinjauan"}
                </button>
              </div>
            </>
          )}
        </section>
      )}
      {reopenRevision && (
        <StudioDialog labelId="reopen-title" busy={!!busy} onClose={() => setReopenRevision(null)}>
          <div className="aw-card p-6 space-y-4">
            <h2 id="reopen-title" className="font-semibold text-xl">
              Kembali ke Gate 1?
            </h2>
            <p>
              Naskah, sumber, dan riwayat gambar tetap tersimpan. Persetujuan visual direset dan
              ekspor lama tidak lagi aktif. Media lokal tidak ikut ke revisi baru. Unduh MP4 lama
              sebelum melanjutkan.
            </p>
            <p className="text-sm text-steel">
              Kembali ke Gate 1 tidak menjalankan Gemini. Biaya sebelumnya tetap tercatat.
            </p>
            {reopenRevision !== revision && (
              <p role="alert">Proyek berubah. Tutup dan periksa kembali sebelum melanjutkan.</p>
            )}
            <div className="flex flex-wrap gap-2 justify-end">
              <button
                type="button"
                className={secondary}
                disabled={!!busy}
                onClick={() => setReopenRevision(null)}
              >
                Batal
              </button>
              <button
                type="button"
                className={primary}
                disabled={!onReopen || !!busy || editorDirty || reopenRevision !== revision}
                onClick={async () => {
                  if (!onReopen || editorDirty || busy || reopenRevision !== revision) return;
                  setBusy("save");
                  setMessage("");
                  try {
                    await onReopen();
                    setMessage("Gate 1 dibuka kembali. Naskah lama tetap tersimpan.");
                  } catch (error) {
                    setMessage(
                      error instanceof Error ? error.message : "Perubahan belum tersimpan.",
                    );
                  } finally {
                    setReopenRevision(null);
                    setBusy(null);
                  }
                }}
              >
                Ya, kembali ke Gate 1
              </button>
            </div>
          </div>
        </StudioDialog>
      )}
      {confirm && (
        <StudioDialog
          labelId="research-confirm-title"
          busy={!!busy}
          onClose={() => setConfirm(null)}
        >
          <div className="aw-card p-6 space-y-4">
            <h2 className="text-xl font-semibold" id="research-confirm-title">
              {confirm === "discover"
                ? "Cari sumber saja?"
                : confirm === "automatic"
                  ? "Mulai riset otomatis?"
                  : generating
                    ? "Jalankan Gemini?"
                    : candidate
                      ? "Ganti naskah proyek?"
                      : "Konfirmasi tinjauan?"}
            </h2>
            <p className="text-sm text-steel">
              {discovering &&
                `Agen akan mengirim kata kunci untuk “${retryQuery?.trim() || topic}” ke Wikipedia, Crossref, MIT, Berkeley News, dan NASA Science. `}
              {confirm === "discover"
                ? "Pencarian ini tidak mengirim data ke Gemini atau mengganti naskah."
                : generating
                  ? "Judul proyek, judul sumber dan kutipan terpilih akan dikirim ke Gemini untuk penulisan dan pemeriksaan. Hingga dua permintaan dapat dikenai biaya oleh provider, termasuk jika usulan ditolak. Batas simulasi tidak berlaku."
                  : candidate
                    ? "Enam scene, hook, pin, dan caption saat ini akan diganti. Naskah baru masih perlu persetujuan Gate 1."
                    : "Simpan persetujuan editor atas perubahan teks. Pemeriksaan AI tidak dijalankan ulang."}
            </p>
            {generating && (
              <p className="text-sm font-medium">
                {personal ? "Menggunakan key pribadi." : "Menggunakan key server."}
              </p>
            )}
            <div className="dialog-actions flex flex-wrap gap-2 justify-end">
              <button className={secondary} type="button" onClick={() => setConfirm(null)}>
                Batal
              </button>
              <button className={primary} type="button" onClick={run}>
                {confirm === "discover"
                  ? "Mulai pencarian"
                  : confirm === "automatic"
                    ? "Mulai riset"
                    : generating
                      ? "Kirim ke Gemini"
                      : "Konfirmasi"}
              </button>
            </div>
          </div>
        </StudioDialog>
      )}
    </div>
  );
}
