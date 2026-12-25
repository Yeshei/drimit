"use client";

import React, { useEffect } from "react";
import { IconClose } from "./SlushArtwork";
import type { PreFlightCostEstimate } from "@/lib/pipeline/cost";

interface PreFlightCostModalProps {
  open: boolean;
  title: string;
  description: string;
  estimate: PreFlightCostEstimate | null;
  confirmLabel: string;
  loading: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function PreFlightCostModal({
  open,
  title,
  description,
  estimate,
  confirmLabel,
  loading,
  onClose,
  onConfirm,
}: PreFlightCostModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, loading, onClose]);

  if (!open || !estimate) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-obsidian/45 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preflight-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onClose();
      }}
    >
      <div className="w-full max-w-lg aw-card p-7">
        <div className="flex items-start justify-between gap-3 pb-5 border-b border-cloud">
          <div>
            <span className="aw-badge-ember inline-block mb-2">
              Pre-Flight Cost Guard
            </span>
            <h2
              id="preflight-modal-title"
              className="text-[24px] font-semibold leading-[1.25] text-obsidian"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Tutup ringkasan biaya"
            className="aw-btn-neutral w-11 h-11 flex items-center justify-center shrink-0"
          >
            <IconClose />
          </button>
        </div>

        <div className="pt-5 space-y-5">
          <p className="text-[14px] text-steel">{description}</p>

          <div className="border border-cloud rounded-[20px] overflow-hidden">
            <div className="px-4 py-2.5 bg-subtle border-b border-cloud flex items-center justify-between text-[12px] font-medium text-steel">
              <span>Rincian eksekusi</span>
              <span>Estimasi Live API</span>
            </div>
            <ul className="divide-y divide-cloud">
              {estimate.breakdown.map((row, idx) => (
                <li
                  key={idx}
                  className="px-4 py-3 flex items-center justify-between gap-3 text-[13px]"
                >
                  <div>
                    <p className="font-medium text-obsidian">{row.label}</p>
                    <p className="text-[12px] text-steel tabular-nums-strict">
                      {row.quantity}x · ${row.unitCostUsd.toFixed(2)}/unit
                    </p>
                  </div>
                  <span className="font-semibold text-obsidian tabular-nums-strict">
                    ${row.subtotalLiveUsd.toFixed(2)}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="aw-subtle-panel p-4">
              <p className="text-[12px] text-steel">Tagihan aktual sesi ini</p>
              <p className="text-[32px] font-semibold leading-[1.15] text-obsidian tabular-nums-strict mt-1">
                ${estimate.actualChargedUsd.toFixed(2)}
              </p>
              <p className="text-[12px] text-steel mt-1">
                {estimate.isMockMode
                  ? "Mode Dry-Run aktif (Gratis)"
                  : "Mode Live API aktif"}
              </p>
            </div>
            <div className="aw-subtle-panel p-4">
              <p className="text-[12px] text-steel">Hard Budget Cap</p>
              <p className="text-[32px] font-semibold leading-[1.15] text-obsidian tabular-nums-strict mt-1">
                ${estimate.hardBudgetCapUsd.toFixed(2)}
              </p>
              <p className="text-[12px] text-steel mt-1">
                {estimate.exceedsCap
                  ? "Melewati batas anggaran"
                  : "Dalam batas aman"}
              </p>
            </div>
          </div>

          {estimate.exceedsCap && (
            <div
              role="alert"
              className="bg-graphite text-snow rounded-[14px] p-3.5 text-[13px] font-medium"
            >
              Biaya melewati Hard Budget Cap. Ubah sebagian scene ke mode 2.5D Still atau naikkan batas di Settings.
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="aw-btn-neutral min-h-[44px] px-5"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={loading || estimate.exceedsCap}
              className="aw-btn-primary min-h-[44px] px-6"
            >
              {loading ? "Memproses agent..." : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
