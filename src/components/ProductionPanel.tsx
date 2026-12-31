"use client";

import Image from "next/image";
import { useEffect, useState, useRef } from "react";
import {
  frameCount,
  localCut,
  prepareImage,
  prepareVoice,
  voiceFile,
  type Cut,
  type Media,
} from "@/lib/production";
import { useGemini } from "./GeminiSession";
import type { ProjectDetailBundle } from "./views/StudioView";
import { StudioDialog } from "./StudioDialog";

type Kind = "image" | "audio";
type Action = Kind | "reset" | "render";
const btn = "aw-btn-neutral min-h-11 px-4 text-sm disabled:opacity-50";
const primary = "aw-btn-primary min-h-11 px-4 text-sm disabled:opacity-50";

function Movie({ movie, id }: { movie: Blob; id: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    const video = ref.current!;
    const url = URL.createObjectURL(movie);
    video.src = url;
    return () => {
      video.removeAttribute("src");
      URL.revokeObjectURL(url);
    };
  }, [movie]);
  return (
    <div className="grid gap-5 sm:grid-cols-2 items-center aw-subtle-panel p-5">
      <video
        ref={ref}
        controls
        playsInline
        preload="metadata"
        aria-label="Hasil render dengan subtitle"
        className="w-full max-w-64 mx-auto rounded-2xl"
      />
      <div className="space-y-4">
        <h3 className="font-semibold text-lg">Pratinjau hasil render</h3>
        <p className="text-sm text-steel">1080 × 1920 · 30 fps · H.264 + AAC</p>
        <label className="flex gap-2 items-start text-sm">
          <input
            className="accent-obsidian size-5 shrink-0"
            type="checkbox"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
          />
          Saya sudah memeriksa gambar, subtitle dan suara hasil render.
        </label>
        <button
          type="button"
          className={primary}
          disabled={!checked}
          onClick={() => {
            const link = document.createElement("a");
            link.href = ref.current!.src;
            link.download = "drimit-" + id + ".mp4";
            link.click();
          }}
        >
          Unduh MP4
        </button>
      </div>
    </div>
  );
}

export function ProductionPanel({ bundle }: { bundle: ProjectDetailBundle }) {
  const { personal, post, uid } = useGemini();
  const { project, scenes, styleBible } = bundle;
  const storageId = JSON.stringify([uid, project.id, project.mediaRevision]);
  const empty = () => ({ items: scenes.map(() => ({})) });
  const [cut, setCut] = useState<Cut>(empty);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState("Memuat media…");
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [modal, setModal] = useState<Action | null>(null);
  const controller = useRef<AbortController | null>(null);
  const [renderer, setRenderer] = useState<"checking" | "ready" | "unavailable" | "offline">(
    "checking",
  );
  const [checkId, setCheckId] = useState(0);
  function checkAgain() {
    setRenderer("checking");
    setCheckId((id) => id + 1);
  }
  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    fetch("/api/render", { cache: "no-store", signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const status = await response.json();
        if (!controller.signal.aborted)
          setRenderer(status.ready === true ? "ready" : "unavailable");
      })
      .catch(() => {
        if (!controller.signal.aborted) setRenderer("offline");
      });
    return () => controller.abort();
  }, [checkId]);
  const scene = scenes[index];
  const current = cut.items[index];
  const voice = current.voice;
  const total = scenes.reduce((sum, s, i) => sum + frameCount(s, cut.items[i]), 0) / 30;
  const approved = cut.items.filter((m) => m.approved).length;
  const prompt = [
    project.title,
    scene.visualPrompt,
    styleBible?.lightingPrompt,
    styleBible?.cameraRules,
    styleBible?.negativePrompt && "Avoid: " + styleBible.negativePrompt,
  ]
    .filter(Boolean)
    .join("\n");
  useEffect(() => {
    let mounted = true;
    localCut(storageId)
      .then((saved) => {
        if (mounted && saved?.items.length === scenes.length) setCut(saved);
      })
      .catch(() => {
        if (mounted) setWarning("Penyimpanan lokal tidak tersedia. Unduh hasil sebelum keluar.");
      })
      .finally(() => {
        if (mounted) setBusy("");
      });
    return () => {
      mounted = false;
      controller.current?.abort();
    };
  }, [storageId, scenes.length]);
  async function save(next: Cut, clear = false) {
    setCut(next);
    try {
      await localCut(storageId, clear ? null : next);
      setWarning("");
    } catch {
      setWarning("Penyimpanan lokal gagal. Perubahan hanya tersedia di halaman ini.");
    }
  }
  async function change(patch: Media) {
    const items = cut.items.map((item, i) =>
      i === index ? { ...item, approved: false, ...patch } : item,
    );
    await save({ items });
  }
  async function run(action: Action | "review", file?: File) {
    setModal(null);
    if (busy) return;
    setError("");
    const abort = new AbortController();
    controller.current = abort;
    const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(190000)]);
    setBusy(action === "render" ? "Merender dan memeriksa MP4…" : "Memproses media…");
    try {
      if (action === "reset") return await save(empty(), true);
      if (action === "review") return await change({ approved: !current.approved });
      if (action === "render") {
        if (renderer !== "ready") throw new Error("Server belum siap merender MP4.");
        if (approved !== scenes.length || total > 120)
          throw new Error("Periksa persetujuan dan durasi.");
        const payload = {
          scenes: scenes.map((s, i) => ({
            jpeg: cut.items[i].image!.split(",")[1],
            pcm: cut.items[i].voice,
            frames: frameCount(s, cut.items[i]),
          })),
        };
        const res = await post("render", payload, signal);
        const movie = await res.blob();
        if (movie.type !== "video/mp4" || !movie.size)
          throw new Error("Berkas video tidak tersedia.");
        return await save({ ...cut, movie });
      }
      let data: Blob;
      let source = "Unggahan";
      if (file) {
        if (file.size > 12 * 1024 * 1024 || !file.size)
          throw new Error("Gunakan berkas hingga 12 MB.");
        if (action === "image" && !["image/png", "image/jpeg", "image/webp"].includes(file.type))
          throw new Error("Pilih PNG, JPEG atau WebP.");
        data = file;
      } else {
        if (!personal) throw new Error("Tambahkan key di Settings.");
        const response = await post(
          "media",
          { type: action, text: action === "image" ? prompt : scene.ttsText },
          signal,
        );
        const result = await response.json();
        source = result.model;
        data = await (
          await fetch(
            action === "image"
              ? "data:" + result.mime + ";base64," + result.data
              : voiceFile(result.data),
          )
        ).blob();
      }
      const patch =
        action === "image"
          ? {
              image: await prepareImage(data, scene, !!bundle.compliance?.requiresEduDisclaimer),
              imageSource: source,
            }
          : { voice: await prepareVoice(data), voiceSource: source };
      signal.throwIfAborted();
      await change(patch);
    } catch (e) {
      if (action === "render") checkAgain();
      setError(
        e instanceof Error && e.name === "Error"
          ? e.message
          : "Proses gagal. Periksa media dan koneksi, lalu coba lagi.",
      );
    } finally {
      setBusy("");
      controller.current = null;
    }
  }
  return (
    <section className="aw-card p-5 sm:p-7 space-y-5" id="production">
      <div className="flex flex-wrap gap-3 justify-between items-start">
        <div className="space-y-1">
          <h2 className="font-semibold text-xl">Produksi video</h2>
          <p className="text-sm text-steel">
            Gambar diam 9:16 · Subtitle per scene · Narasi · {total.toFixed(1)} detik
          </p>
        </div>
        <span className="aw-badge-paper">
          {approved}/{scenes.length} disetujui
        </span>
      </div>
      <p className="text-sm text-steel">
        Gunakan materi milikmu atau buat dengan Gemini. Media tersimpan di browser ini untuk revisi
        storyboard ini. Ganti media atau edit proyek untuk membuka kembali tinjauan. Narasi yang
        lebih panjang akan memperpanjang scene.
      </p>
      <div className="flex flex-wrap gap-3 items-center text-sm" role="status">
        {renderer === "ready" ? (
          <span className="aw-badge-paper">Server siap merender MP4</span>
        ) : renderer === "checking" ? (
          <span>Memeriksa dukungan render MP4…</span>
        ) : (
          <>
            <p>
              {renderer === "offline"
                ? "Status render belum bisa diperiksa. Periksa koneksi lalu coba lagi."
                : "Render MP4 belum tersedia di server ini. Periksa pemasangan FFmpeg dan FFprobe atau coba lagi setelah 30 detik. Kamu tetap bisa menyiapkan media."}
            </p>
            <button type="button" className={btn} disabled={!!busy} onClick={checkAgain}>
              Periksa lagi
            </button>
          </>
        )}
      </div>
      {warning && <p role="alert">{warning}</p>}
      {cut.movie && <Movie movie={cut.movie} id={project.id} />}
      <div className="flex gap-2 flex-wrap">
        {scenes.map((s, i) => (
          <button
            key={s.id}
            type="button"
            disabled={!!busy}
            className={i === index ? primary : btn}
            aria-pressed={i === index}
            onClick={() => {
              setIndex(i);
              setError("");
            }}
          >
            Scene {i + 1}
            {cut.items[i].approved ? " ✓" : ""}
          </button>
        ))}
      </div>
      <div className="grid gap-5 sm:grid-cols-[minmax(150px,240px)_minmax(0,1fr)]">
        <div className="aw-subtle-panel aspect-[9/16] overflow-hidden grid place-items-center max-w-60 w-full mx-auto text-sm text-steel">
          {current.image ? (
            <Image
              unoptimized
              src={current.image}
              width={1080}
              height={1920}
              alt={"Gambar produksi " + scene.title}
            />
          ) : (
            <span>Belum ada gambar</span>
          )}
        </div>
        <fieldset disabled={!!busy} className="space-y-4 min-w-0">
          <h3 className="font-semibold break-words">
            {scene.title} · {(frameCount(scene, current) / 30).toFixed(1)} dtk
          </h3>
          {(["image", "audio"] as const).map((kind) => {
            const picture = kind === "image";
            const label = picture ? "gambar" : "narasi";
            return (
              <div key={kind} className="space-y-2">
                <p className="text-sm break-words">
                  <strong>{picture ? "Teks layar" : "Narasi"}</strong> ·{" "}
                  {picture ? scene.displayText : scene.ttsText}
                </p>
                {picture ? (
                  <details className="text-xs text-steel break-words">
                    <summary className="cursor-pointer">Arahan visual dan preset</summary>
                    <p className="whitespace-pre-wrap">{prompt}</p>
                  </details>
                ) : (
                  voice && (
                    <audio
                      controls
                      className="w-full max-w-sm"
                      aria-label="Narasi scene"
                      src={voiceFile(voice)}
                    />
                  )
                )}
                <p className="text-xs text-steel">
                  {picture ? current.imageSource : current.voiceSource}
                </p>
                <div className="flex gap-2 flex-wrap items-center">
                  <label className={btn + " cursor-pointer focus-within:ring-2"}>
                    Unggah {label}
                    <input
                      type="file"
                      className="sr-only"
                      aria-label={"Unggah " + label}
                      accept={picture ? "image/jpeg,image/png,image/webp" : "audio/*"}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (f) void run(kind, f);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    className={btn}
                    disabled={!personal}
                    onClick={() => setModal(kind)}
                  >
                    Buat {label} AI{picture ? " · berbayar" : ""}
                  </button>
                </div>
              </div>
            );
          })}
          {!personal && (
            <p className="text-xs text-steel">Untuk opsi AI, tambahkan key pribadi di Settings.</p>
          )}
          <button
            type="button"
            className={primary}
            disabled={!voice || !current.image}
            onClick={() => void run("review")}
          >
            {current.approved ? "Batalkan persetujuan" : "Setujui gambar & narasi"}
          </button>
        </fieldset>
      </div>
      {busy && <p role="status">{busy}</p>}
      {error && <p role="alert">{error}</p>}
      {total > 120 && <p role="alert">Ringkas narasi agar total durasi maksimal 120 detik.</p>}
      <div className="flex flex-wrap gap-3 justify-between border-t border-cloud pt-4">
        <button type="button" className={btn} disabled={!!busy} onClick={() => setModal("reset")}>
          Hapus media lokal
        </button>
        <button
          type="button"
          className={primary}
          disabled={
            renderer !== "ready" ||
            !!busy ||
            approved !== scenes.length ||
            total > 120 ||
            !!cut.movie
          }
          onClick={() => setModal("render")}
        >
          Render MP4
        </button>
      </div>
      {modal && (
        <StudioDialog labelId="production-dialog" busy={!!busy} onClose={() => setModal(null)}>
          <div className="aw-card p-6 space-y-4">
            <h3 className="font-semibold text-xl" id="production-dialog">
              {modal === "reset"
                ? "Hapus hasil revisi ini?"
                : modal === "render"
                  ? "Render video?"
                  : "Gunakan Gemini untuk scene " + (index + 1) + "?"}
            </h3>
            <p className="text-sm">
              {modal === "reset"
                ? "Gambar, narasi dan video revisi ini akan dihapus dari browser ini."
                : modal === "render"
                  ? "Gambar dan audio dikirim ke server DRIMIT untuk membuat video. Berkas sementara dihapus setelah render. Tidak ada permintaan Gemini."
                  : (modal === "image" ? "Judul, arahan visual dan preset" : "Teks narasi") +
                    " akan dikirim ke Gemini dengan key pribadi. Satu permintaan dapat dikenai biaya di luar batas simulasi. Hasil baru mengganti media terkait dan membatalkan persetujuan serta video lama."}
            </p>
            <div className="dialog-actions flex gap-2 flex-wrap justify-end">
              <button type="button" className={btn} onClick={() => setModal(null)}>
                Batal
              </button>
              <button type="button" className={primary} onClick={() => void run(modal)}>
                Konfirmasi
              </button>
            </div>
          </div>
        </StudioDialog>
      )}
    </section>
  );
}
