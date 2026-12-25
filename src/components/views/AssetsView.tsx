"use client";

import React, { useMemo, useState } from "react";
import { IconDownload, SlushRibbon } from "../SlushArtwork";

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
  { id: "all", label: "SEMUA ASET" },
  { id: "master_anchor", label: "MASTER ANCHOR" },
  { id: "keyframe_image", label: "3D KEYFRAMES" },
  { id: "voiceover_audio", label: "VOICEOVER WAV" },
  { id: "cover_png", label: "COVER 9:16" },
  { id: "final_mp4", label: "EXPORT PACK" },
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
    <div>
      {/* Band 1: Sky Wash */}
      <section className="w-full bg-sky-wash border-b border-carbon overflow-hidden">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 relative">
          <SlushRibbon className="hidden md:block absolute top-3 right-8 w-[320px] h-auto pointer-events-none" />
          <p className="font-pill-label text-[11px] mb-2">
            IMMUTABLE VERSIONING & STORAGE ADAPTER LOKAL
          </p>
          <h1 className="font-sculptural text-[clamp(48px,8vw,96px)] text-carbon">
            GALERI ASET
          </h1>
          <p className="text-[16px] text-carbon max-w-2xl mt-3">
            Semua versi keyframe 3D cutaway, master anchor, audio voiceover Bahasa Indonesia, dan export pack tersimpan rapi di disk lokal dan siap dipindah ke cloud storage.
          </p>
        </div>
      </section>

      {/* Band 2: Paper White */}
      <section className="w-full bg-paper-white min-h-[55vh]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div
            className="flex flex-wrap gap-1.5 mb-6"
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
                  className={`slush-pill min-h-[42px] px-4 font-pill-label text-[11px] ${
                    active
                      ? "bg-carbon text-paper-white"
                      : "bg-paper-white text-carbon hover:bg-soft-mist"
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          {filtered.length === 0 ? (
            <div className="slush-card p-8 text-center bg-soft-mist">
              <p className="font-sculptural text-[34px]">
                BELUM ADA ASET DI KATEGORI INI
              </p>
              <p className="text-[14px] text-carbon/80 mt-2">
                Jalankan Gate 1, Gate 2, atau Gate 3 di Studio untuk menghasilkan aset baru.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {filtered.map((asset) => {
                const isImage = asset.mimeType.startsWith("image/");
                const isAudio = asset.mimeType.startsWith("audio/");
                return (
                  <article
                    key={asset.id}
                    className="slush-card p-4 bg-paper-white flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="slush-pill bg-lavender px-2.5 py-0.5 font-pill-label text-[10px]">
                          {asset.assetType}
                        </span>
                        <span className="slush-pill bg-sunburst px-2 py-0.5 font-pill-label text-[10px] tabular-nums-strict">
                          v{asset.versionNum}
                        </span>
                      </div>

                      {isImage ? (
                        <div className="w-full aspect-[9/12] rounded-[16px] border border-carbon overflow-hidden bg-sky-wash">
                          <img
                            src={asset.publicUrl}
                            alt={`Aset ${asset.assetType} versi ${asset.versionNum}`}
                            width={360}
                            height={480}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : isAudio ? (
                        <div className="p-4 rounded-[16px] border border-carbon bg-sky-wash space-y-2">
                          <p className="font-pill-label text-[10px]">
                            MASTER AUDIO WAV
                          </p>
                          <audio
                            controls
                            src={asset.publicUrl}
                            className="w-full"
                          />
                        </div>
                      ) : (
                        <div className="p-4 rounded-[16px] border border-carbon bg-soft-mist">
                          <p className="font-pill-label text-[10px]">
                            MANIFEST / CLIP DATA
                          </p>
                          <p className="text-[11px] font-bold break-all mt-1">
                            {asset.storageKey}
                          </p>
                        </div>
                      )}

                      <div className="text-[11px] text-carbon/80 space-y-0.5 tabular-nums-strict">
                        <p className="font-bold text-carbon truncate">
                          {asset.providerId} · {asset.modelId}
                        </p>
                        <p>
                          Biaya: ${asset.costUsd.toFixed(2)} ·{" "}
                          {new Date(asset.createdAt).toLocaleString("id-ID")}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-carbon/20">
                      <a
                        href={`${asset.publicUrl}?download=1`}
                        className="slush-cta-ghost min-h-[38px] px-3 font-pill-label text-[10px] inline-flex items-center gap-1"
                      >
                        <IconDownload className="w-3 h-3" />
                        <span>UNDUH</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleDelete(asset.id)}
                        disabled={deletingId === asset.id}
                        className="slush-pill min-h-[38px] px-3 bg-paper-white text-carbon font-pill-label text-[10px] hover:bg-ember"
                      >
                        {deletingId === asset.id ? "MENGHAPUS..." : "HAPUS"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
