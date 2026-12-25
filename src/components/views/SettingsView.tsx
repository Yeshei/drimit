"use client";

import React, { useState } from "react";
import { SlushRibbon } from "../SlushArtwork";

export interface ProviderConfigItem {
  id: string;
  capability: "llm" | "image" | "video" | "tts" | "sfx";
  providerName: string;
  modelName: string;
  apiKeyValue: string;
  hasApiKey: boolean;
  unitCostUsd: number;
  unitLabel: string;
  isMockMode: boolean;
  hardBudgetCapUsd: number;
}

interface SettingsViewProps {
  configs: ProviderConfigItem[];
  onRefresh: () => Promise<void>;
}

const CAPABILITY_TITLES: Record<ProviderConfigItem["capability"], string> = {
  llm: "LLM (Scout, Researcher, Scriptwriter & Compliance)",
  image: "Image Gen (Master Style Anchor & 3D Keyframes)",
  video: "Image-to-Video (Klip Hero Mekanis)",
  tts: "Voiceover Bahasa Indonesia + Word Alignment",
  sfx: "Sound Effects Mekanikal per Scene",
};

export function SettingsView({ configs, onRefresh }: SettingsViewProps) {
  const isMockMode = configs.every((c) => c.isMockMode);
  const currentCap = configs[0]?.hardBudgetCapUsd ?? 5.0;

  const [budgetCap, setBudgetCap] = useState(currentCap);
  const [savingGlobal, setSavingGlobal] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const toggleMockMode = async (nextMock: boolean) => {
    setSavingGlobal(true);
    setNotice(null);
    try {
      await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ globalMockMode: nextMock }),
      });
      await onRefresh();
      setNotice(
        nextMock
          ? "Dry-Run / Mock Mode diaktifkan. Seluruh pipeline berjalan gratis ($0)."
          : "Live API Mode diaktifkan. Pastikan BYOK API key sudah terisi."
      );
    } finally {
      setSavingGlobal(false);
    }
  };

  const saveBudgetCap = async () => {
    setSavingGlobal(true);
    setNotice(null);
    try {
      await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hardBudgetCapUsd: Number(budgetCap) || 5.0 }),
      });
      await onRefresh();
      setNotice(`Hard Budget Cap diperbarui ke $${Number(budgetCap).toFixed(2)} per proyek.`);
    } finally {
      setSavingGlobal(false);
    }
  };

  return (
    <div>
      {/* Band 1: Sky Wash */}
      <section className="w-full bg-sky-wash border-b border-carbon overflow-hidden">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 relative">
          <SlushRibbon className="hidden md:block absolute top-3 right-8 w-[320px] h-auto pointer-events-none" />
          <p className="font-pill-label text-[11px] mb-2">
            BYOK PROVIDER ADAPTER · KONTROL BIAYA
          </p>
          <h1 className="font-sculptural text-[clamp(48px,8vw,96px)] text-carbon">
            SETTINGS
          </h1>
          <p className="text-[16px] text-carbon max-w-2xl mt-3">
            Ganti vendor AI (Gemini, Claude, Flux Kontext, Kling, ElevenLabs) tanpa menyentuh kode pipeline, dan aktifkan Dry-Run Mode kapan saja untuk simulasi biaya $0.
          </p>
        </div>
      </section>

      {/* Band 2: Paper White — Global Safety Controls */}
      <section className="w-full bg-paper-white border-b border-carbon">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
          {notice && (
            <div
              role="status"
              className="bg-mint-pop text-carbon border border-carbon rounded-[16px] px-4 py-3 text-[13px] font-bold"
            >
              {notice}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Dry-Run Toggle Card */}
            <div className="slush-card p-6 bg-sunburst/35 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-pill-label text-[11px]">MODE EKSEKUSI</p>
                  <h2 className="font-bold text-[20px] mt-1">
                    {isMockMode ? "Dry-Run / Mock Mode ($0)" : "Live API Mode (BYOK)"}
                  </h2>
                </div>
                <span
                  className={`slush-pill px-3 py-1 font-pill-label text-[10px] ${
                    isMockMode ? "bg-sunburst text-carbon" : "bg-mint-pop text-carbon"
                  }`}
                >
                  {isMockMode ? "MOCK AKTIF" : "LIVE AKTIF"}
                </span>
              </div>
              <p className="text-[13px] text-carbon/85">
                Saat Dry-Run aktif, semua 6 agent menghasilkan Knowledge Pack, storyboard Bahasa Indonesia, SVG cutaway 9:16, audio WAV, dan Export Pack tanpa memotong kredit API.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={savingGlobal || isMockMode}
                  onClick={() => toggleMockMode(true)}
                  className="slush-cta-black min-h-[44px] px-5 font-pill-label text-[11px]"
                >
                  PAKAI DRY-RUN ($0)
                </button>
                <button
                  type="button"
                  disabled={savingGlobal || !isMockMode}
                  onClick={() => toggleMockMode(false)}
                  className="slush-cta-ghost min-h-[44px] px-5 font-pill-label text-[11px]"
                >
                  AKTIFKAN LIVE API
                </button>
              </div>
            </div>

            {/* Hard Budget Cap Card */}
            <div className="slush-card p-6 bg-paper-white space-y-4">
              <div>
                <p className="font-pill-label text-[11px]">
                  ANTI-BAKAR KREDIT
                </p>
                <h2 className="font-bold text-[20px] mt-1">
                  Hard Budget Cap per Proyek
                </h2>
              </div>
              <p className="text-[13px] text-carbon/85">
                Jika estimasi Pre-Flight di Gate 1 atau Gate 2 melewati batas ini saat mode Live API aktif, tombol eksekusi otomatis terkunci.
              </p>
              <div className="flex flex-wrap items-end gap-3">
                <div className="flex-1 min-w-[160px]">
                  <label
                    htmlFor="hard-budget-cap-input"
                    className="block font-pill-label text-[10px] mb-1"
                  >
                    BATAS MAKSIMAL (USD)
                  </label>
                  <input
                    id="hard-budget-cap-input"
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="100"
                    value={budgetCap}
                    onChange={(e) => setBudgetCap(Number(e.target.value))}
                    className="w-full min-h-[44px] px-4 bg-paper-white border border-carbon rounded-[16px] text-[15px] font-bold tabular-nums-strict"
                  />
                </div>
                <button
                  type="button"
                  onClick={saveBudgetCap}
                  disabled={savingGlobal}
                  className="slush-cta-black min-h-[44px] px-5 font-pill-label text-[11px]"
                >
                  SIMPAN BATAS
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Band 3: Concrete Gray — BYOK Provider Cards */}
      <section className="w-full bg-concrete-gray">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <h2 className="font-sculptural text-[42px] text-carbon mb-5">
            KONFIGURASI BYOK PER KAPABILITAS
          </h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {configs.map((cfg) => (
              <ProviderRowCard
                key={cfg.id}
                config={cfg}
                onSaved={async () => {
                  await onRefresh();
                  setNotice(`Konfigurasi ${cfg.capability.toUpperCase()} disimpan.`);
                }}
              />
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

function ProviderRowCard({
  config,
  onSaved,
}: {
  config: ProviderConfigItem;
  onSaved: () => Promise<void>;
}) {
  const [providerName, setProviderName] = useState(config.providerName);
  const [modelName, setModelName] = useState(config.modelName);
  const [apiKeyValue, setApiKeyValue] = useState(config.apiKeyValue);
  const [unitCostUsd, setUnitCostUsd] = useState(config.unitCostUsd);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          capabilityUpdate: {
            capability: config.capability,
            providerName,
            modelName,
            apiKeyValue,
            unitCostUsd: Number(unitCostUsd) || 0,
          },
        }),
      });
      await onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="slush-card p-5 bg-paper-white space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="font-bold text-[15px]">
          {CAPABILITY_TITLES[config.capability]}
        </p>
        <span
          className={`slush-pill px-2.5 py-0.5 font-pill-label text-[10px] shrink-0 ${
            config.hasApiKey ? "bg-mint-pop text-carbon" : "bg-soft-mist text-carbon"
          }`}
        >
          {config.hasApiKey ? "KEY TERSIMPAN" : "BELUM ADA KEY"}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor={`prov-${config.capability}`}
            className="block font-pill-label text-[10px] mb-1"
          >
            VENDOR / PROVIDER
          </label>
          <input
            id={`prov-${config.capability}`}
            type="text"
            value={providerName}
            onChange={(e) => setProviderName(e.target.value)}
            className="w-full min-h-[42px] px-3.5 bg-paper-white border border-carbon rounded-[16px] text-[13px]"
          />
        </div>
        <div>
          <label
            htmlFor={`model-${config.capability}`}
            className="block font-pill-label text-[10px] mb-1"
          >
            MODEL ID
          </label>
          <input
            id={`model-${config.capability}`}
            type="text"
            value={modelName}
            onChange={(e) => setModelName(e.target.value)}
            className="w-full min-h-[42px] px-3.5 bg-paper-white border border-carbon rounded-[16px] text-[13px]"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2">
          <label
            htmlFor={`key-${config.capability}`}
            className="block font-pill-label text-[10px] mb-1"
          >
            API KEY (DISIMPAN LOKAL DI SQLITE)
          </label>
          <input
            id={`key-${config.capability}`}
            type="password"
            value={apiKeyValue}
            onChange={(e) => setApiKeyValue(e.target.value)}
            placeholder="Tempel API key saat siap beralih ke Live Mode"
            className="w-full min-h-[42px] px-3.5 bg-paper-white border border-carbon rounded-[16px] text-[13px]"
          />
        </div>
        <div>
          <label
            htmlFor={`cost-${config.capability}`}
            className="block font-pill-label text-[10px] mb-1"
          >
            USD ({config.unitLabel})
          </label>
          <input
            id={`cost-${config.capability}`}
            type="number"
            step="0.01"
            min="0"
            value={unitCostUsd}
            onChange={(e) => setUnitCostUsd(Number(e.target.value))}
            className="w-full min-h-[42px] px-3.5 bg-paper-white border border-carbon rounded-[16px] text-[13px] tabular-nums-strict"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="slush-cta-ghost min-h-[40px] px-4 font-pill-label text-[11px]"
      >
        {saving ? "MENYIMPAN..." : `SIMPAN ${config.capability.toUpperCase()}`}
      </button>
    </form>
  );
}
