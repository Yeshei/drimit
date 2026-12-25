"use client";

import React, { useEffect, useRef, useState } from "react";
import { IconClose } from "./SlushArtwork";

export type StudioTab = "queue" | "studio" | "style_bible" | "assets" | "settings";

interface TopShellProps {
  activeTab: StudioTab;
  onSelectTab: (tab: StudioTab) => void;
  isMockMode: boolean;
  latestEventMessage: string | null;
  onOpenNewTopic: () => void;
  activeProjectCount: number;
}

const NAV_ITEMS: Array<{ id: StudioTab; label: string }> = [
  { id: "queue", label: "Antrean" },
  { id: "studio", label: "Studio" },
  { id: "style_bible", label: "Style Bible" },
  { id: "assets", label: "Aset" },
  { id: "settings", label: "Settings" },
];

export function TopShell({
  activeTab,
  onSelectTab,
  isMockMode,
  latestEventMessage,
  onOpenNewTopic,
  activeProjectCount,
}: TopShellProps) {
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

  return (
    <header className="sticky top-0 z-40 w-full bg-snow border-b border-cloud">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-[72px] flex items-center justify-between gap-4">
        {/* Left: Minimal DRIMIT wordmark */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onSelectTab("queue")}
            aria-label="Kembali ke Antrean DRIMIT"
            className="flex items-center gap-2.5 rounded-[14px] py-1 pr-2 hover:opacity-85 transition-opacity"
          >
            <span className="w-9 h-9 rounded-[12px] bg-obsidian text-snow font-semibold text-[16px] flex items-center justify-center shrink-0">
              D
            </span>
            <span className="font-semibold text-[18px] tracking-[-0.02em] text-obsidian">
              drimit
            </span>
          </button>
          <span className="hidden xl:inline-flex items-center aw-badge-paper tabular-nums-strict text-steel">
            {activeProjectCount} proyek
          </span>
        </div>

        {/* Center: Clean Editorial Nav Links */}
        <nav
          aria-label="Navigasi utama studio"
          className="hidden md:flex items-center gap-1"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? "page" : undefined}
                className={`min-h-[40px] px-4 rounded-[14px] text-[14px] transition-colors ${
                  isActive
                    ? "bg-paper text-obsidian font-medium"
                    : "bg-transparent text-steel hover:text-obsidian hover:bg-subtle font-normal"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Right: Mode Indicator + Rounded Pill Primary CTA + Mobile Trigger */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onSelectTab("settings")}
            title="Atur mode Dry-Run atau Live API di Settings"
            className={`hidden lg:inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-[12px] text-[12px] font-medium transition-colors ${
              isMockMode
                ? "bg-paper text-graphite border border-cloud hover:border-mist"
                : "bg-ember text-obsidian font-semibold"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isMockMode ? "bg-steel" : "bg-obsidian"
              }`}
              aria-hidden="true"
            />
            {isMockMode ? "Dry-Run ($0)" : "Live API"}
          </button>

          <button
            type="button"
            onClick={onOpenNewTopic}
            className="aw-btn-primary-pill min-h-[42px] px-5 whitespace-nowrap"
          >
            Topik baru
          </button>

          <button
            ref={mobileTriggerRef}
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-studio-nav"
            className="md:hidden aw-btn-neutral min-h-[44px] px-3.5 text-[14px]"
          >
            {mobileMenuOpen ? "Tutup" : "Menu"}
          </button>
        </div>
      </div>

      {/* Quiet Live SSE Event Ribbon (only shown when an active agent event exists) */}
      {latestEventMessage && (
        <div className="w-full bg-subtle border-t border-cloud">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-2 flex items-center justify-between gap-3 text-[12px] text-steel">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-2 h-2 rounded-full bg-ember shrink-0"
                aria-hidden="true"
              />
              <span className="truncate font-medium text-graphite">
                {latestEventMessage}
              </span>
            </div>
            <span className="shrink-0 text-[11px] text-steel">Live SSE</span>
          </div>
        </div>
      )}

      {/* Mobile Navigation Sheet */}
      {mobileMenuOpen && (
        <div
          id="mobile-studio-nav"
          className="md:hidden border-t border-cloud bg-snow px-4 py-4"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-[12px] font-medium text-steel">
              Navigasi Studio
            </span>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                mobileTriggerRef.current?.focus();
              }}
              aria-label="Tutup menu navigasi"
              className="aw-btn-neutral w-11 h-11 flex items-center justify-center"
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
                  className={`min-h-[44px] px-4 rounded-[14px] text-[14px] font-medium text-left ${
                    isActive
                      ? "bg-obsidian text-snow"
                      : "bg-paper text-graphite"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
          <div className="mt-3 pt-3 border-t border-cloud flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-steel">
              {isMockMode ? "Mode Dry-Run ($0)" : "Mode Live API"}
            </span>
            <button
              type="button"
              onClick={() => {
                onSelectTab("settings");
                setMobileMenuOpen(false);
              }}
              className="aw-btn-neutral min-h-[40px] px-3 text-[13px]"
            >
              Atur provider
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
