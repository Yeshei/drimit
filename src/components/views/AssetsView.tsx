"use client";

import Image from "next/image";

import React, { useMemo, useState } from "react";
import { IconDownload } from "../SlushArtwork";

export interface AssetVersionItem {
  id: string;
  projectId: string;
  projectTitle: string;
  assetType: string;
  versionNum: number;
  label: string;
  mimeType: string;
  providerId: string;
  modelId: string;
  costUsd: number;
  createdAt: string;
  publicUrl: string;
}

interface AssetsViewProps {
  assets: AssetVersionItem[];
}

const ASSET_FILTERS = [
  { id: "all", label: "Semua aset" },
  { id: "master_anchor", label: "Master Anchor" },
  { id: "keyframe_image", label: "3D Keyframes" },
  { id: "cover_png", label: "Cover 9:16" },
];

export function AssetsView({ assets }: AssetsViewProps) {
  const [filter, setFilter] = useState("all");

  const filtered = useMemo(() => {
    if (filter === "all") return assets;
    return assets.filter((a) => a.assetType === filter);
  }, [assets, filter]);

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-10">
      <section className="space-y-3 max-w-2xl">
        <span className="aw-badge-outline bg-snow inline-block">
          Cloud Run & Firestore · Versioned Assets
        </span>
        <h1 className="text-[clamp(36px,5vw,52px)] font-semibold leading-[1.15] tracking-[-0.02em] text-obsidian">
          Galeri aset
        </h1>
        <p className="text-[16px] text-steel">
          Seluruh versi keyframe 3D cutaway, master anchor, dan cover 9:16 dari proyekmu di Firestore siap ditinjau atau diunduh kapan saja.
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
          {filtered.map((asset) => (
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

                <div className="w-full aspect-[9/12] rounded-[16px] border border-cloud overflow-hidden bg-subtle">
                  <Image unoptimized
                    src={asset.publicUrl}
                    alt={`${asset.label} versi ${asset.versionNum}`}
                    width={360}
                    height={480}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="text-[12px] text-steel space-y-0.5 tabular-nums-strict">
                  <p className="font-medium text-obsidian truncate">
                    {asset.label}
                  </p>
                  <p className="truncate">{asset.projectTitle}</p>
                  <p>
                    {asset.providerId} · ${asset.costUsd.toFixed(2)}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-cloud">
                <a
                  href={asset.publicUrl}
                  download={`${asset.id}.svg`}
                  className="aw-btn-neutral w-full min-h-[38px] px-3 text-[12px] inline-flex items-center justify-center gap-1.5"
                >
                  <IconDownload className="w-3.5 h-3.5" />
                  <span>Unduh SVG</span>
                </a>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
