"use client";

import { useEffect, useState } from "react";
import { auth } from "@/lib/firebase";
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
  onSave: (result: ResearchResult | null, approvals: boolean[]) => Promise<void>;
};

type Work = {
  sources: ResearchSource[];
  candidate: ResearchResult | null;
  revision: string;
  approvals: boolean[];
};

const field = "aw-input w-full min-h-11 px-3 py-2 text-sm";
const secondary = "aw-btn-neutral min-h-11 px-4 text-sm disabled:opacity-50";
const primary = "aw-btn-primary min-h-11 px-5 text-sm disabled:opacity-50";
const empty: Work = { sources: [], candidate: null, revision: "", approvals: [] };

async function findSources(term: string, lang: string) {
  const params = new URLSearchParams({
    action: "query",
    origin: "*",
    format: "json",
    formatversion: "2",
    generator: "search",
    gsrsearch: term,
    gsrlimit: "4",
    gsrnamespace: "0",
    prop: "extracts",
    exintro: "1",
    explaintext: "1",
    exchars: "1200",
    exlimit: "4",
  });
  const result = await fetch(`https://${lang}.wikipedia.org/w/api.php?${params}`, {
    signal: AbortSignal.timeout(12000),
    referrerPolicy: "no-referrer",
    credentials: "omit",
  });
  if (!result.ok) throw new Error();
  const data = await result.json();
  if (data.error) throw new Error();
  const rows: Array<{ title: string; pageid: number; extract: string; index: number }> =
    data.query?.pages ?? [];
  return rows
    .filter((row) => row.extract?.trim().length >= 60)
    .sort((a, b) => a.index - b.index)
    .map((row) => ({
      title: row.title,
      url: `https://${lang}.wikipedia.org/?curid=${row.pageid}`,
      excerpt: row.extract.replace(/\s+/g, " ").trim().slice(0, 2000),
    }));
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
  onSave,
}: Props) {
  const [provider, setProvider] = useState<{ enabled: boolean; model: string | null }>();
  const [keyword, setKeyword] = useState(topic);
  const [language, setLanguage] = useState("id");
  const [matches, setMatches] = useState<ResearchSource[]>([]);
  const [busy, setBusy] = useState<"search" | "generate" | "save" | null>(null);
  const [message, setMessage] = useState("");
  const [confirm, setConfirm] = useState<"generate" | "replace" | null>(null);
  const work = useDraft<Work>("research/" + projectId, empty);
  const { sources, candidate, approvals } = work.value;
  const result = candidate ?? saved;
  const needsReview = !!saved && !reviewIsCurrent(saved, scripts);
  const reviewing = !!candidate || needsReview;
  const stale = !!work.value.revision && work.value.revision !== revision;
  const allAccepted = approvals.length === 6 && approvals.filter(Boolean).length === 6;
  const failed = result?.scenes.some((scene) => !scene.supported);
  const canGenerate =
    !!provider?.enabled && sources.length >= 2 && canEdit && !editorDirty && !busy;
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
    if (!canEdit || editorDirty || busy) return;
    try {
      if (action === "generate") {
        if (!canGenerate) return;
        setBusy("generate");
        const token = await auth.currentUser?.getIdToken();
        if (!token) throw new Error("Masuk dengan Google untuk menjalankan riset.");
        const response = await fetch("/api/intelligence", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
          body: JSON.stringify({ topic, sources }),
          signal: AbortSignal.timeout(96000),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Riset gagal.");
        work.update({ candidate: data, approvals: [], revision });
      } else if (action === "replace" && allAccepted && !failed && !stale) {
        setBusy("save");
        await onSave(candidate, approvals);
        work.reset();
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
            {!provider
              ? "Memeriksa server…"
              : provider.enabled
                ? "Gemini · " + provider.model
                : "Gemini belum terhubung"}
          </span>
        </div>
        {!canEdit && (
          <p className="text-sm text-steel">
            Pencarian sumber tersedia di sini. Untuk membuat naskah AI, masuk dan buka proyek di
            Gate 1.
          </p>
        )}
        {editorDirty && <p className="text-sm">Simpan atau buang draf editor terlebih dahulu.</p>}
        {!candidate && (
          <fieldset className="space-y-4 min-w-0" disabled={!!busy}>
            <p className="text-sm text-steel">
              Pilih 2–4 sumber. Cari di Wikipedia atau tambahkan kutipan dari referensi utama.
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
                onChange={(e) => setLanguage(e.target.value)}
              >
                <option value="id">ID</option>
                <option value="en">EN</option>
              </select>
              <button className={secondary} disabled={keyword.trim().length < 2}>
                {busy === "search" ? "Mencari…" : "Cari sumber"}
              </button>
            </form>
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
            {matches.length > 0 && (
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
            )}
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
            <button
              type="button"
              className={primary}
              disabled={!canGenerate}
              onClick={() => setConfirm("generate")}
            >
              {busy === "generate" ? "Menulis dan memeriksa…" : "Buat naskah AI"} · {sources.length}
              /4
            </button>
            <p className="text-xs text-steel">
              Dua permintaan Gemini dapat dikenai biaya di luar batas simulasi.{" "}
              {provider?.enabled === false && "Konfigurasi server diperlukan."}
            </p>
          </fieldset>
        )}
        {message && (
          <p className="text-sm font-medium" role="status">
            {message}
          </p>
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
                  onClick={() => work.update({ candidate: null, revision: "", approvals: [] })}
                >
                  {candidate ? "Tolak usulan" : "Ulangi tinjauan"}
                </button>
              </div>
            </>
          )}
        </section>
      )}
      {confirm && (
        <StudioDialog
          labelId="research-confirm-title"
          busy={!!busy}
          onClose={() => setConfirm(null)}
        >
          <div className="aw-card p-6 space-y-4">
            <h2 className="text-xl font-semibold" id="research-confirm-title">
              {confirm === "generate"
                ? "Jalankan Gemini?"
                : candidate
                  ? "Ganti naskah proyek?"
                  : "Konfirmasi tinjauan?"}
            </h2>
            <p className="text-sm text-steel">
              {confirm === "generate"
                ? "Judul proyek dan kutipan terpilih akan dikirim ke Gemini untuk penulisan dan pemeriksaan. Hingga dua permintaan dapat dikenai biaya oleh provider, termasuk jika usulan ditolak. Batas simulasi tidak berlaku."
                : candidate
                  ? "Enam scene, hook, pin, dan caption saat ini akan diganti. Naskah baru masih perlu persetujuan Gate 1."
                  : "Simpan persetujuan editor atas perubahan teks. Pemeriksaan AI tidak dijalankan ulang."}
            </p>
            <div className="dialog-actions flex flex-wrap gap-2 justify-end">
              <button className={secondary} type="button" onClick={() => setConfirm(null)}>
                Batal
              </button>
              <button className={primary} type="button" onClick={run}>
                {confirm === "generate" ? "Kirim ke Gemini" : "Konfirmasi"}
              </button>
            </div>
          </div>
        </StudioDialog>
      )}
    </div>
  );
}
