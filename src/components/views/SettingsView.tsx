"use client";

import React, { useState } from "react";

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
      setNotice(
        `Hard Budget Cap diperbarui ke $${Number(budgetCap).toFixed(2)} per proyek.`
      );
    } finally {
      setSavingGlobal(false);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-12">
      <section className="space-y-3 max-w-2xl">
        <span className="aw-badge-outline bg-snow inline-block">
          BYOK Provider Adapter
        </span>
        <h1 className="text-[clamp(36px,5vw,52px)] font-semibold leading-[1.15] tracking-[-0.02em] text-obsidian">
          Settings & kontrol biaya
        </h1>
        <p className="text-[16px] text-steel">
          Ganti vendor AI (Gemini, Claude, Flux Kontext, Kling, ElevenLabs) tanpa menyentuh kode pipeline, dan aktifkan Dry-Run Mode kapan saja untuk simulasi biaya $0.
        </p>
      </section>

      {notice && (
        <div
          role="status"
          className="bg-obsidian text-snow rounded-[16px] px-5 py-3.5 text-[14px] font-medium"
        >
          {notice}
        </div>
      )}

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="aw-card p-7 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[12px] text-steel">Mode eksekusi</p>
              <h2 className="text-[20px] font-semibold text-obsidian mt-1">
                {isMockMode ? "Dry-Run / Mock Mode ($0)" : "Live API Mode (BYOK)"}
              </h2>
            </div>
            <span className={isMockMode ? "aw-badge-paper" : "aw-badge-ember"}>
              {isMockMode ? "Mock aktif" : "Live aktif"}
            </span>
          </div>
          <p className="text-[14px] text-steel">
            Saat Dry-Run aktif, seluruh 6 agent menghasilkan Knowledge Pack, storyboard Bahasa Indonesia, SVG cutaway 9:16, audio WAV, dan Export Pack tanpa memotong kredit API.
          </p>
          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              disabled={savingGlobal || isMockMode}
              onClick={() => toggleMockMode(true)}
              className="aw-btn-primary min-h-[44px] px-5"
            >
              Pakai Dry-Run ($0)
            </button>
            <button
              type="button"
              disabled={savingGlobal || !isMockMode}
              onClick={() => toggleMockMode(false)}
              className="aw-btn-neutral min-h-[44px] px-5"
            >
              Aktifkan Live API
            </button>
          </div>
        </div>

        <div className="aw-card p-7 space-y-4">
          <div>
            <p className="text-[12px] text-steel">Anti-bakar kredit</p>
            <h2 className="text-[20px] font-semibold text-obsidian mt-1">
              Hard Budget Cap per proyek
            </h2>
          </div>
          <p className="text-[14px] text-steel">
            Jika estimasi Pre-Flight di Gate 1 atau Gate 2 melewati batas ini saat mode Live API aktif, tombol eksekusi otomatis terkunci.
          </p>
          <div className="flex flex-wrap items-end gap-3 pt-1">
            <div className="flex-1 min-w-[160px]">
              <label
                htmlFor="hard-budget-cap-input"
                className="block text-[12px] font-medium text-steel mb-1.5"
              >
                Batas maksimal (USD)
              </label>
              <input
                id="hard-budget-cap-input"
                type="number"
                step="0.5"
                min="0.5"
                max="100"
                value={budgetCap}
                onChange={(e) => setBudgetCap(Number(e.target.value))}
                className="aw-input w-full min-h-[44px] px-4 font-semibold tabular-nums-strict"
              />
            </div>
            <button
              type="button"
              onClick={saveBudgetCap}
              disabled={savingGlobal}
              className="aw-btn-primary min-h-[44px] px-5"
            >
              Simpan batas
            </button>
          </div>
        </div>
      </section>

      <section className="space-y-5">
        <h2 className="text-[28px] font-semibold text-obsidian">
          Konfigurasi BYOK per kapabilitas
        </h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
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
    <form onSubmit={handleSave} className="aw-card p-6 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[15px] font-semibold text-obsidian">
          {CAPABILITY_TITLES[config.capability]}
        </p>
        <span
          className={`shrink-0 ${
            config.hasApiKey ? "aw-badge-ember" : "aw-badge-paper"
          }`}
        >
          {config.hasApiKey ? "Key tersimpan" : "Belum ada key"}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor={`prov-${config.capability}`}
            className="block text-[12px] font-medium text-steel mb-1"
          >
            Vendor / provider
          </label>
          <input
            id={`prov-${config.capability}`}
            type="text"
            value={providerName}
            onChange={(e) => setProviderName(e.target.value)}
            className="aw-input w-full min-h-[42px] px-3.5"
          />
        </div>
        <div>
          <label
            htmlFor={`model-${config.capability}`}
            className="block text-[12px] font-medium text-steel mb-1"
          >
            Model ID
          </label>
          <input
            id={`model-${config.capability}`}
            type="text"
            value={modelName}
            onChange={(e) => setModelName(e.target.value)}
            className="aw-input w-full min-h-[42px] px-3.5"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2">
          <label
            htmlFor={`key-${config.capability}`}
            className="block text-[12px] font-medium text-steel mb-1"
          >
            API key (disimpan lokal di SQLite)
          </label>
          <input
            id={`key-${config.capability}`}
            type="password"
            value={apiKeyValue}
            onChange={(e) => setApiKeyValue(e.target.value)}
            placeholder="Tempel API key saat siap beralih ke Live Mode"
            className="aw-input w-full min-h-[42px] px-3.5"
          />
        </div>
        <div>
          <label
            htmlFor={`cost-${config.capability}`}
            className="block text-[12px] font-medium text-steel mb-1"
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
            className="aw-input w-full min-h-[42px] px-3.5 tabular-nums-strict"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="aw-btn-neutral min-h-[40px] px-4 text-[13px]"
      >
        {saving ? "Menyimpan..." : `Simpan ${config.capability.toUpperCase()}`}
      </button>
    </form>
  );
}
