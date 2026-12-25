"use client";

import React, { useState } from "react";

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
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-14">
      <section className="space-y-3 max-w-2xl">
        <span className="aw-badge-ember inline-block">Visual Lock</span>
        <h1 className="text-[clamp(36px,5vw,52px)] font-semibold leading-[1.15] tracking-[-0.02em] text-obsidian">
          Style Bible 3D Cutaway
        </h1>
        <p className="text-[16px] text-steel">
          Setiap preset mengunci aturan pencahayaan, warna penampang material, sudut kamera 9:16, dan larangan teks di dalam gambar agar seluruh video channel konsisten.
        </p>
      </section>

      {feedback && (
        <div
          role="status"
          className="bg-obsidian text-snow rounded-[16px] px-5 py-3.5 text-[14px] font-medium"
        >
          {feedback}
        </div>
      )}

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {styleBibles.map((sb) => (
          <article
            key={sb.id}
            className="aw-card p-7 flex flex-col justify-between gap-5"
          >
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[12px] text-steel">
                    Voice: {sb.defaultVoiceId}
                  </p>
                  <h2 className="text-[20px] font-semibold text-obsidian mt-1">
                    {sb.name}
                  </h2>
                </div>
                {sb.isDefault && <span className="aw-badge-ember">Default</span>}
              </div>

              <p className="text-[14px] text-steel">{sb.description}</p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="aw-subtle-panel p-3.5">
                  <p className="text-[12px] font-medium text-obsidian mb-1">
                    Lighting prompt
                  </p>
                  <p className="text-[12px] text-steel">{sb.lightingPrompt}</p>
                </div>
                <div className="aw-subtle-panel p-3.5">
                  <p className="text-[12px] font-medium text-obsidian mb-1">
                    Aturan kamera 9:16
                  </p>
                  <p className="text-[12px] text-steel">{sb.cameraRules}</p>
                </div>
              </div>

              <div className="aw-subtle-panel p-3.5">
                <p className="text-[12px] font-medium text-obsidian mb-1">
                  Negative prompt (anti-teks & anti-halusinasi)
                </p>
                <p className="text-[12px] text-steel">{sb.negativePrompt}</p>
              </div>

              {Object.keys(sb.materialRules).length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(sb.materialRules).map(([k, v]) => (
                    <span key={k} className="aw-badge-outline text-[11px]">
                      <strong className="text-obsidian">{k}:</strong> {v}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {!sb.isDefault && (
              <button
                type="button"
                onClick={() => handleSetDefault(sb.id)}
                className="aw-btn-primary min-h-[42px] px-5 self-start"
              >
                Jadikan preset default
              </button>
            )}
          </article>
        ))}
      </section>

      <section className="aw-card p-7 sm:p-9 max-w-3xl">
        <p className="text-[13px] font-medium text-steel">Tambah preset baru</p>
        <h2 className="text-[28px] font-semibold text-obsidian mt-1 mb-6">
          Buat Style Bible kustom
        </h2>

        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="sb-name"
                className="block text-[13px] font-medium text-graphite mb-1.5"
              >
                Nama preset
              </label>
              <input
                id="sb-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Cutaway X-Ray Industrial v2"
                className="aw-input w-full min-h-[44px] px-4"
              />
            </div>
            <div>
              <label
                htmlFor="sb-voice"
                className="block text-[13px] font-medium text-graphite mb-1.5"
              >
                ID suara narator default
              </label>
              <input
                id="sb-voice"
                type="text"
                required
                value={voiceId}
                onChange={(e) => setVoiceId(e.target.value)}
                className="aw-input w-full min-h-[44px] px-4"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="sb-desc"
              className="block text-[13px] font-medium text-graphite mb-1.5"
            >
              Deskripsi karakter visual
            </label>
            <input
              id="sb-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Jelaskan warna material & pencahayaan khas preset ini"
              className="aw-input w-full min-h-[44px] px-4"
            />
          </div>

          <div>
            <label
              htmlFor="sb-lighting"
              className="block text-[13px] font-medium text-graphite mb-1.5"
            >
              Lighting prompt
            </label>
            <textarea
              id="sb-lighting"
              rows={2}
              value={lightingPrompt}
              onChange={(e) => setLightingPrompt(e.target.value)}
              className="aw-input w-full p-3.5"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="sb-camera"
                className="block text-[13px] font-medium text-graphite mb-1.5"
              >
                Aturan kamera
              </label>
              <textarea
                id="sb-camera"
                rows={2}
                value={cameraRules}
                onChange={(e) => setCameraRules(e.target.value)}
                className="aw-input w-full p-3.5"
              />
            </div>
            <div>
              <label
                htmlFor="sb-negative"
                className="block text-[13px] font-medium text-graphite mb-1.5"
              >
                Negative prompt
              </label>
              <textarea
                id="sb-negative"
                rows={2}
                value={negativePrompt}
                onChange={(e) => setNegativePrompt(e.target.value)}
                className="aw-input w-full p-3.5"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="aw-btn-primary min-h-[46px] px-6"
          >
            {saving ? "Menyimpan preset..." : "Simpan Style Bible baru"}
          </button>
        </form>
      </section>
    </div>
  );
}
