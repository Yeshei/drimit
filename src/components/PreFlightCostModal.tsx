"use client";

import { StudioDialog } from "./StudioDialog";
import { IconClose } from "./SlushArtwork";
import type { PreFlightCostEstimate } from "@/lib/pipeline/cost";

interface PreFlightCostModalProps {
  open: boolean;
  title: string;
  description: string;
  estimate: PreFlightCostEstimate | null;
  confirmLabel: string;
  loading: boolean;
  blocked?: string;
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
  blocked,
  onClose,
  onConfirm,
}: PreFlightCostModalProps) {

  if (!open || !estimate) return null;

  return (
    <StudioDialog labelId="preflight-modal-title" busy={loading} onClose={onClose}>
      <div className="w-full max-w-xl aw-card p-4 sm:p-7">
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
              <span>Simulasi USD</span>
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
              <p className="text-[12px] text-steel">Total estimasi proyek</p>
              <p className="text-[22px] break-all font-semibold leading-[1.15] text-obsidian tabular-nums-strict mt-1">
                ${estimate.projectedUsd.toFixed(2)}
              </p>
              <p className="text-[12px] text-steel mt-1">
                Tahap ini ${estimate.estimatedLiveUsd.toFixed(2)} · Di luar biaya Gemini
              </p>
            </div>
            <div className="aw-subtle-panel p-4">
              <p className="text-[12px] text-steel">Batas simulasi</p>
              <p className="text-[22px] break-all font-semibold leading-[1.15] text-obsidian tabular-nums-strict mt-1">
                ${estimate.hardBudgetCapUsd.toFixed(2)}
              </p>
              <p className="text-[12px] text-steel mt-1">
                {estimate.exceedsCap
                  ? "Melewati batas anggaran"
                  : "Dalam batas aman"}
              </p>
            </div>
          </div>

          {blocked && <p role="alert" className="text-sm font-medium">{blocked}</p>}
          {estimate.exceedsCap && (
            <div
              role="alert"
              className="bg-graphite text-snow rounded-[14px] p-3.5 text-[13px] font-medium"
            >
              Biaya melewati Batas simulasi. Ubah sebagian scene ke mode 2.5D Still atau naikkan batas di Settings.
            </div>
          )}

          <div className="dialog-actions flex flex-wrap items-center justify-end gap-2.5 pt-1">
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
              disabled={loading || estimate.exceedsCap || !!blocked}
              className="aw-btn-primary min-h-[44px] px-6"
            >
              {loading ? "Menyimpan..." : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </StudioDialog>
  );
}
