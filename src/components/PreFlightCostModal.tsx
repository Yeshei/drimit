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
      className="fixed inset-0 z-50 bg-carbon/55 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preflight-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-paper-white border border-carbon rounded-[30px] overflow-hidden">
        <div className="bg-sunburst border-b border-carbon px-6 py-4 flex items-start justify-between gap-3">
          <div>
            <p className="font-pill-label text-[11px]">
              PRE-FLIGHT COST GUARD
            </p>
            <h2
              id="preflight-modal-title"
              className="font-sculptural text-[34px] text-carbon mt-1"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Tutup ringkasan biaya"
            className="slush-pill w-11 h-11 bg-paper-white flex items-center justify-center shrink-0 hover:bg-soft-mist"
          >
            <IconClose />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-[14px] text-carbon">{description}</p>

          <div className="slush-card overflow-hidden">
            <div className="px-4 py-2.5 bg-soft-mist border-b border-carbon flex items-center justify-between">
              <span className="font-pill-label text-[11px]">RINCIAN EKSEKUSI</span>
              <span className="font-pill-label text-[11px]">ESTIMASI LIVE API</span>
            </div>
            <ul className="divide-y divide-carbon">
              {estimate.breakdown.map((row, idx) => (
                <li
                  key={idx}
                  className="px-4 py-3 flex items-center justify-between gap-3 text-[13px]"
                >
                  <div>
                    <p className="font-bold text-carbon">{row.label}</p>
                    <p className="text-[12px] text-carbon/75 tabular-nums-strict">
                      {row.quantity}x · ${row.unitCostUsd.toFixed(2)}/unit
                    </p>
                  </div>
                  <span className="font-bold tabular-nums-strict">
                    ${row.subtotalLiveUsd.toFixed(2)}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="slush-card p-3.5 bg-sky-wash">
              <p className="font-pill-label text-[10px]">TAGIHAN AKTUAL SESI INI</p>
              <p className="font-sculptural text-[32px] tabular-nums-strict mt-1">
                ${estimate.actualChargedUsd.toFixed(2)}
              </p>
              <p className="text-[11px] font-bold mt-0.5">
                {estimate.isMockMode
                  ? "Mode Dry-Run aktif (Gratis)"
                  : "Mode Live API aktif"}
              </p>
            </div>
            <div className="slush-card p-3.5 bg-paper-white">
              <p className="font-pill-label text-[10px]">HARD BUDGET CAP</p>
              <p className="font-sculptural text-[32px] tabular-nums-strict mt-1">
                ${estimate.hardBudgetCapUsd.toFixed(2)}
              </p>
              <p className="text-[11px] font-bold mt-0.5">
                {estimate.exceedsCap
                  ? "Melewati batas anggaran"
                  : "Dalam batas aman"}
              </p>
            </div>
          </div>

          {estimate.exceedsCap && (
            <div
              role="alert"
              className="bg-ember text-carbon border border-carbon rounded-[16px] p-3.5 text-[13px] font-bold"
            >
              Biaya melewati Hard Budget Cap. Kurangi jumlah scene mode I2V ke 2.5D Still atau naikkan batas di Settings.
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="slush-cta-ghost min-h-[44px] px-5 font-pill-label text-[12px]"
            >
              BATAL
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={loading || estimate.exceedsCap}
              className="slush-cta-black min-h-[44px] px-6 font-pill-label text-[12px]"
            >
              {loading ? "MEMPROSES AGENT..." : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
