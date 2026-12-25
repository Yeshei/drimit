"use client";

import React, { useState } from "react";
import { CheckStampSticker, SlushRibbon } from "../SlushArtwork";

export interface StyleBibleItem {
  id: string;
  name: string;
  description: string;
  lightingPrompt: string;
  materialRules: Record<string, string>;
  cameraRules: string;
  negativePrompt: string;
  defaultVoiceId: string;
  isDefault: boolean;
}

interface StyleBibleViewProps {
  styleBibles: StyleBibleItem[];
  onRefresh: () => Promise<void>;
}

export function StyleBibleView({ styleBibles, onRefresh }: StyleBibleViewProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [lightingPrompt, setLightingPrompt] = useState(
    "clean architectural studio softbox lighting, subtle ambient occlusion, matte neutral background"
  );
  const [cameraRules, setCameraRules] = useState(
    "3/4 isometric cutaway lens 50mm, subject framed in upper-middle safe zone"
  );
  const [negativePrompt, setNegativePrompt] = useState(
    "text, letters, watermark, blurry geometry, impossible gears, gore"
  );
  const [voiceId, setVoiceId] = useState("id-doc-narrator-baritone");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleSetDefault = async (id: string) => {
    setFeedback(null);
    await fetch("/api/style-bibles", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, setDefault: true }),
    });
    await onRefresh();
    setFeedback("Preset default Style Bible diperbarui.");
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (name.trim().length < 3) {
      setFeedback("Nama preset minimal 3 karakter.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/style-bibles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description:
            description.trim() ||
            "Preset 3D cutaway kustom untuk konsistensi pencahayaan dan material antar-scene.",
          lightingPrompt,
          cameraRules,
          negativePrompt,
          defaultVoiceId: voiceId,
          setDefault: false,
        }),
      });
      if (!res.ok) throw new Error("Gagal menyimpan preset baru.");
      setName("");
      setDescription("");
      await onRefresh();
      setFeedback("Style Bible baru tersimpan ke SQLite.");
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Gagal menyimpan.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      {/* Band 1: Sky Wash */}
      <section className="w-full bg-sky-wash border-b border-carbon overflow-hidden">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 relative">
          <SlushRibbon className="hidden md:block absolute top-3 right-8 w-[340px] h-auto pointer-events-none" />
          <p className="font-pill-label text-[11px] mb-2">
            KUNCI KONSISTENSI VISUAL 3D CUTAWAY
          </p>
          <h1 className="font-sculptural text-[clamp(48px,8vw,96px)] text-carbon">
            STYLE BIBLE
          </h1>
          <p className="text-[16px] text-carbon max-w-2xl mt-3">
            Setiap preset mengunci aturan pencahayaan, warna penampang material, sudut kamera 9:16, dan larangan teks di dalam gambar agar seluruh video channel punya identitas seragam.
          </p>
        </div>
      </section>

      {/* Band 2: Paper White — Active Presets */}
      <section className="w-full bg-paper-white border-b border-carbon">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
          {feedback && (
            <div
              role="status"
              className="mb-5 bg-mint-pop text-carbon border border-carbon rounded-[16px] px-4 py-3 text-[13px] font-bold"
            >
              {feedback}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {styleBibles.map((sb) => (
              <article
                key={sb.id}
                className={`slush-card p-6 flex flex-col justify-between gap-4 ${
                  sb.isDefault ? "bg-sky-wash/50" : "bg-paper-white"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-pill-label text-[10px]">
                        VOICE: {sb.defaultVoiceId}
                      </p>
                      <h2 className="font-bold text-[20px] mt-1">{sb.name}</h2>
                    </div>
                    {sb.isDefault && (
                      <div className="inline-flex items-center gap-1.5 slush-pill bg-mint-pop px-3 py-1">
                        <CheckStampSticker className="w-5 h-5" />
                        <span className="font-pill-label text-[10px]">DEFAULT</span>
                      </div>
                    )}
                  </div>

                  <p className="text-[14px] text-carbon/85">{sb.description}</p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                    <div className="border border-carbon rounded-[16px] p-3 bg-paper-white">
                      <p className="font-pill-label text-[10px] mb-1">
                        LIGHTING PROMPT
                      </p>
                      <p className="text-[12px]">{sb.lightingPrompt}</p>
                    </div>
                    <div className="border border-carbon rounded-[16px] p-3 bg-paper-white">
                      <p className="font-pill-label text-[10px] mb-1">
                        ATURAN KAMERA 9:16
                      </p>
                      <p className="text-[12px]">{sb.cameraRules}</p>
                    </div>
                  </div>

                  <div className="border border-carbon rounded-[16px] p-3 bg-lavender/60">
                    <p className="font-pill-label text-[10px] mb-1">
                      NEGATIVE PROMPT (ANTI-TEKS & ANTI-HALUSINASI)
                    </p>
                    <p className="text-[12px] font-medium">{sb.negativePrompt}</p>
                  </div>

                  {Object.keys(sb.materialRules).length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {Object.entries(sb.materialRules).map(([k, v]) => (
                        <span
                          key={k}
                          className="slush-pill bg-paper-white px-3 py-1 text-[11px]"
                        >
                          <strong>{k}:</strong> {v}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {!sb.isDefault && (
                  <button
                    type="button"
                    onClick={() => handleSetDefault(sb.id)}
                    className="slush-cta-black min-h-[44px] px-5 font-pill-label text-[11px] self-start"
                  >
                    JADIKAN PRESET DEFAULT
                  </button>
                )}
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Band 3: Concrete Gray — Create New Preset */}
      <section className="w-full bg-concrete-gray">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="slush-card p-6 sm:p-8 bg-paper-white max-w-3xl">
            <p className="font-pill-label text-[11px] mb-1">TAMBAH PRESET BARU</p>
            <h2 className="font-sculptural text-[40px] text-carbon mb-5">
              BUAT STYLE BIBLE KUSTOM
            </h2>

            <form onSubmit={handleCreate} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="sb-name"
                    className="block font-pill-label text-[11px] mb-1.5"
                  >
                    NAMA PRESET
                  </label>
                  <input
                    id="sb-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Cutaway X-Ray Industrial v2"
                    className="w-full min-h-[44px] px-4 bg-paper-white border border-carbon rounded-[16px] text-[14px]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="sb-voice"
                    className="block font-pill-label text-[11px] mb-1.5"
                  >
                    ID SUARA NARATOR DEFAULT
                  </label>
                  <input
                    id="sb-voice"
                    type="text"
                    required
                    value={voiceId}
                    onChange={(e) => setVoiceId(e.target.value)}
                    className="w-full min-h-[44px] px-4 bg-paper-white border border-carbon rounded-[16px] text-[14px]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="sb-desc"
                  className="block font-pill-label text-[11px] mb-1.5"
                >
                  DESKRIPSI KARAKTER VISUAL
                </label>
                <input
                  id="sb-desc"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Jelaskan warna material & pencahayaan khas preset ini"
                  className="w-full min-h-[44px] px-4 bg-paper-white border border-carbon rounded-[16px] text-[14px]"
                />
              </div>

              <div>
                <label
                  htmlFor="sb-lighting"
                  className="block font-pill-label text-[11px] mb-1.5"
                >
                  LIGHTING PROMPT
                </label>
                <textarea
                  id="sb-lighting"
                  rows={2}
                  value={lightingPrompt}
                  onChange={(e) => setLightingPrompt(e.target.value)}
                  className="w-full p-3.5 bg-paper-white border border-carbon rounded-[16px] text-[13px]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="sb-camera"
                    className="block font-pill-label text-[11px] mb-1.5"
                  >
                    ATURAN KAMERA
                  </label>
                  <textarea
                    id="sb-camera"
                    rows={2}
                    value={cameraRules}
                    onChange={(e) => setCameraRules(e.target.value)}
                    className="w-full p-3.5 bg-paper-white border border-carbon rounded-[16px] text-[13px]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="sb-negative"
                    className="block font-pill-label text-[11px] mb-1.5"
                  >
                    NEGATIVE PROMPT
                  </label>
                  <textarea
                    id="sb-negative"
                    rows={2}
                    value={negativePrompt}
                    onChange={(e) => setNegativePrompt(e.target.value)}
                    className="w-full p-3.5 bg-paper-white border border-carbon rounded-[16px] text-[13px]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="slush-cta-black min-h-[46px] px-6 font-pill-label text-[12px]"
              >
                {saving ? "MENYIMPAN PRESET..." : "SIMPAN STYLE BIBLE BARU"}
              </button>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}
