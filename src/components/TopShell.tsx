"use client";

import React, { useEffect, useRef, useState } from "react";
import { IconClose, IconPause, IconPlay } from "./SlushArtwork";

export type StudioTab = "queue" | "studio" | "style_bible" | "assets" | "settings";

interface TopShellProps {
  activeTab: StudioTab;
  onSelectTab: (tab: StudioTab) => void;
  isMockMode: boolean;
  marqueeItems: string[];
  onOpenNewTopic: () => void;
  activeProjectCount: number;
}

const NAV_ITEMS: Array<{ id: StudioTab; label: string }> = [
  { id: "queue", label: "ANTREAN" },
  { id: "studio", label: "STUDIO" },
  { id: "style_bible", label: "STYLE BIBLE" },
  { id: "assets", label: "ASET" },
  { id: "settings", label: "SETTINGS" },
];

export function TopShell({
  activeTab,
  onSelectTab,
  isMockMode,
  marqueeItems,
  onOpenNewTopic,
  activeProjectCount,
}: TopShellProps) {
  const [marqueePlaying, setMarqueePlaying] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileMenuOpen(false);
        mobileTriggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  const tickerText =
    marqueeItems.length > 0
      ? marqueeItems
      : [
          "DRIMIT AKTIF",
          "FOKUS FASE 1: TIKTOK, REELS & YOUTUBE SHORTS 9:16",
          "PIPELINE 6 AGENT + 3 APPROVAL GATES",
        ];

  return (
    <header className="sticky top-0 z-40 w-full bg-paper-white border-b border-carbon">
      {/* Full-bleed Carbon Marquee Live Status Strip (DESIGN_(2).md) */}
      <div
        className="w-full bg-carbon text-paper-white border-b border-carbon flex items-center"
        aria-label="Ticker status live agent"
      >
        <div className="flex-1 overflow-hidden py-2">
          <div
            className={`slush-marquee-track ${marqueePlaying ? "is-playing" : ""}`}
            aria-live="off"
          >
            {[0, 1].map((dup) => (
              <div
                key={dup}
                className="flex items-center shrink-0"
                aria-hidden={dup === 1 ? "true" : undefined}
              >
                {tickerText.map((item, idx) => (
                  <span
                    key={`${dup}-${idx}`}
                    className="font-pill-label text-[12px] leading-none px-5 whitespace-nowrap inline-flex items-center gap-3"
                  >
                    <span
                      className="inline-block w-2 h-2 rounded-full bg-electric-blue"
                      aria-hidden="true"
                    />
                    {item}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMarqueePlaying((v) => !v)}
          aria-label={marqueePlaying ? "Jeda ticker status" : "Jalankan ticker status"}
          aria-pressed={!marqueePlaying}
          className="focus-on-dark shrink-0 h-9 px-3 bg-carbon text-paper-white border-l border-paper-white/30 font-pill-label text-[11px] inline-flex items-center gap-1.5 hover:bg-[#222222]"
        >
          {marqueePlaying ? (
            <>
              <IconPause className="w-3 h-3" />
              <span>JEDA</span>
            </>
          ) : (
            <>
              <IconPlay className="w-3 h-3" />
              <span>JALAN</span>
            </>
          )}
        </button>
      </div>

      {/* Minimal Top Pill Navigation (No Sidebar per DESIGN_(2).md) */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-3">
        {/* Left: Circular Logo Mark + Brand Name */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => onSelectTab("queue")}
            aria-label="Kembali ke Antrean DRIMIT"
            className="slush-pill w-11 h-11 shrink-0 bg-paper-white text-carbon font-sculptural text-[22px] flex items-center justify-center hover:bg-sky-wash"
          >
            D
          </button>
          <div className="hidden sm:flex flex-col leading-tight">
            <span className="font-pill-label text-[13px] text-carbon">
              DRIMIT
            </span>
            <span className="text-[11px] text-carbon/75 tabular-nums-strict">
              {activeProjectCount} proyek · 9:16 Cutaway
            </span>
          </div>
        </div>

        {/* Center: Desktop Pill Nav Tabs */}
        <nav
          aria-label="Navigasi utama studio"
          className="hidden md:flex items-center gap-1.5"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? "page" : undefined}
                className={`slush-pill min-h-[44px] px-4 py-2 font-pill-label text-[12px] transition-colors ${
                  isActive
                    ? "bg-sky-wash text-carbon"
                    : "bg-paper-white text-carbon hover:bg-soft-mist"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Right: Mode Indicator + Primary Filled Black CTA + Mobile Menu Trigger */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectTab("settings")}
            title="Ubah mode Dry-Run atau Live API di Settings"
            className={`hidden lg:inline-flex items-center gap-2 slush-pill min-h-[44px] px-3.5 font-pill-label text-[11px] ${
              isMockMode
                ? "bg-sunburst text-carbon"
                : "bg-mint-pop text-carbon"
            }`}
          >
            <span
              className="w-2 h-2 rounded-full bg-carbon"
              aria-hidden="true"
            />
            {isMockMode ? "MODE DRY-RUN ($0)" : "MODE LIVE API"}
          </button>

          <button
            type="button"
            onClick={onOpenNewTopic}
            className="slush-cta-black min-h-[44px] px-4 sm:px-5 font-pill-label text-[12px] whitespace-nowrap"
          >
            + TOPIK BARU
          </button>

          <button
            ref={mobileTriggerRef}
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-studio-nav"
            className="md:hidden slush-cta-ghost min-h-[44px] px-3.5 font-pill-label text-[12px]"
          >
            {mobileMenuOpen ? "TUTUP" : "MENU"}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Sheet (R-03, R-32) */}
      {mobileMenuOpen && (
        <div
          id="mobile-studio-nav"
          className="md:hidden border-t border-carbon bg-sky-wash px-4 py-4"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="font-pill-label text-[11px]">
              NAVIGASI STUDIO
            </span>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                mobileTriggerRef.current?.focus();
              }}
              aria-label="Tutup menu navigasi"
              className="slush-pill w-11 h-11 bg-paper-white flex items-center justify-center"
            >
              <IconClose />
            </button>
          </div>
          <nav aria-label="Navigasi mobile" className="grid grid-cols-2 gap-2">
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  aria-current={isActive ? "page" : undefined}
                  className={`slush-pill min-h-[44px] px-4 font-pill-label text-[12px] text-center ${
                    isActive
                      ? "bg-carbon text-paper-white"
                      : "bg-paper-white text-carbon"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
          <div className="mt-3 pt-3 border-t border-carbon flex items-center justify-between gap-2">
            <span className="font-pill-label text-[11px]">
              {isMockMode ? "MODE DRY-RUN ($0)" : "MODE LIVE API"}
            </span>
            <button
              type="button"
              onClick={() => {
                onSelectTab("settings");
                setMobileMenuOpen(false);
              }}
              className="slush-cta-ghost min-h-[40px] px-3 font-pill-label text-[11px]"
            >
              ATUR PROVIDER
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
