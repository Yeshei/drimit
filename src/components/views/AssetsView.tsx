"use client";

import React, { useMemo, useState } from "react";
import { IconDownload } from "../SlushArtwork";

export interface AssetVersionItem {
  id: string;
  projectId: string;
  sceneId: string | null;
  assetType: string;
  versionNum: number;
  storageKey: string;
  mimeType: string;
  providerId: string;
  modelId: string;
  costUsd: number;
  createdAt: string;
  publicUrl: string;
}

interface AssetsViewProps {
  assets: AssetVersionItem[];
  onRefresh: () => Promise<void>;
}

const ASSET_FILTERS = [
  { id: "all", label: "Semua aset" },
  { id: "master_anchor", label: "Master Anchor" },
  { id: "keyframe_image", label: "3D Keyframes" },
  { id: "voiceover_audio", label: "Voiceover WAV" },
  { id: "cover_png", label: "Cover 9:16" },
  { id: "final_mp4", label: "Export Pack" },
];

export function AssetsView({ assets, onRefresh }: AssetsViewProps) {
  const [filter, setFilter] = useState("all");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    if (filter === "all") return assets;
    return assets.filter((a) => a.assetType === filter);
  }, [assets, filter]);

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await fetch(`/api/assets?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      await onRefresh();
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-10">
      <section className="space-y-3 max-w-2xl">
        <span className="aw-badge-outline bg-snow inline-block">
          Storage Adapter · Immutable Versioning
        </span>
        <h1 className="text-[clamp(36px,5vw,52px)] font-semibold leading-[1.15] tracking-[-0.02em] text-obsidian">
          Galeri aset
        </h1>
        <p className="text-[16px] text-steel">
          Seluruh versi keyframe 3D cutaway, master anchor, audio voiceover Bahasa Indonesia, dan export pack tersimpan rapi dan dapat diunduh atau dibersihkan kapan saja.
        </p>
      </section>

      <div
        className="flex flex-wrap gap-1.5"
        role="group"
        aria-label="Filter tipe aset"
      >
        {ASSET_FILTERS.map((f) => {
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              aria-pressed={active}
              className={`min-h-[38px] px-3.5 rounded-[12px] text-[13px] font-medium transition-colors ${
                active
                  ? "bg-obsidian text-snow"
                  : "bg-snow text-graphite border border-cloud hover:border-mist"
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="aw-card p-10 text-center">
          <p className="text-[20px] font-semibold text-obsidian">
            Belum ada aset di kategori ini
          </p>
          <p className="text-[14px] text-steel mt-1.5">
            Jalankan Gate 1, Gate 2, atau Gate 3 di Studio untuk menghasilkan aset baru.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {filtered.map((asset) => {
            const isImage = asset.mimeType.startsWith("image/");
            const isAudio = asset.mimeType.startsWith("audio/");
            return (
              <article
                key={asset.id}
                className="aw-panel p-4 flex flex-col justify-between gap-3.5"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="aw-badge-paper text-[11px]">
                      {asset.assetType}
                    </span>
                    <span className="aw-badge-filled text-[11px] tabular-nums-strict">
                      v{asset.versionNum}
                    </span>
                  </div>

                  {isImage ? (
                    <div className="w-full aspect-[9/12] rounded-[16px] border border-cloud overflow-hidden bg-subtle">
                      <img
                        src={asset.publicUrl}
                        alt={`Aset ${asset.assetType} versi ${asset.versionNum}`}
                        width={360}
                        height={480}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : isAudio ? (
                    <div className="aw-subtle-panel p-3.5 space-y-2">
                      <p className="text-[12px] font-medium text-obsidian">
                        Master Audio WAV
                      </p>
                      <audio controls src={asset.publicUrl} className="w-full" />
                    </div>
                  ) : (
                    <div className="aw-subtle-panel p-3.5">
                      <p className="text-[12px] font-medium text-obsidian">
                        Manifest / Clip Data
                      </p>
                      <p className="text-[11px] text-steel break-all mt-1">
                        {asset.storageKey}
                      </p>
                    </div>
                  )}

                  <div className="text-[12px] text-steel space-y-0.5 tabular-nums-strict">
                    <p className="font-medium text-obsidian truncate">
                      {asset.providerId} · {asset.modelId}
                    </p>
                    <p>
                      Biaya ${asset.costUsd.toFixed(2)} ·{" "}
                      {new Date(asset.createdAt).toLocaleDateString("id-ID")}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-cloud">
                  <a
                    href={`${asset.publicUrl}?download=1`}
                    className="aw-btn-neutral min-h-[38px] px-3 text-[12px] inline-flex items-center gap-1.5"
                  >
                    <IconDownload className="w-3.5 h-3.5" />
                    <span>Unduh</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => handleDelete(asset.id)}
                    disabled={deletingId === asset.id}
                    className="min-h-[38px] px-3 rounded-[12px] text-[12px] font-medium text-steel hover:text-obsidian hover:bg-paper"
                  >
                    {deletingId === asset.id ? "Menghapus..." : "Hapus"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
