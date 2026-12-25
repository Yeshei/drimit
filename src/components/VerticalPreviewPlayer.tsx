"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { IconPause, IconPin, IconPlay } from "./SlushArtwork";
import type { CalloutPin, SafeZoneMode } from "@/types/studio";

export interface PreviewSceneItem {
  id: string;
  sceneOrder: number;
  title: string;
  displayText: string;
  targetDurationMs: number;
  motionMode: string;
  cameraMotion: string;
  keyframeUrl: string | null;
  callouts: CalloutPin[];
}

interface VerticalPreviewPlayerProps {
  scenes: PreviewSceneItem[];
  activeSceneId: string | null;
  onSelectScene: (sceneId: string) => void;
  masterVoUrl: string | null;
  requiresEduDisclaimer: boolean;
  onUpdateSceneCallouts: (sceneId: string, callouts: CalloutPin[]) => Promise<void>;
}

const SAFE_ZONE_OPTIONS: Array<{ id: SafeZoneMode; label: string }> = [
  { id: "off", label: "Off" },
  { id: "universal", label: "Universal" },
  { id: "tiktok", label: "TikTok" },
  { id: "reels", label: "Reels" },
  { id: "shorts", label: "Shorts" },
];

export function VerticalPreviewPlayer({
  scenes,
  activeSceneId,
  onSelectScene,
  masterVoUrl,
  requiresEduDisclaimer,
  onUpdateSceneCallouts,
}: VerticalPreviewPlayerProps) {
  const [safeZone, setSafeZone] = useState<SafeZoneMode>("universal");
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [pinMode, setPinMode] = useState(false);
  const [savingPin, setSavingPin] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const totalDurationMs = useMemo(
    () => scenes.reduce((acc, s) => acc + s.targetDurationMs, 0),
    [scenes]
  );

  const sceneTimeline = useMemo(() => {
    let cursor = 0;
    return scenes.map((s) => {
      const start = cursor;
      const end = cursor + s.targetDurationMs;
      cursor = end;
      return { scene: s, start, end };
    });
  }, [scenes]);

  const currentEntry = useMemo(() => {
    if (sceneTimeline.length === 0) return null;
    if (isPlaying) {
      return (
        sceneTimeline.find((item) => elapsedMs >= item.start && elapsedMs < item.end) ||
        sceneTimeline[sceneTimeline.length - 1]
      );
    }
    if (activeSceneId) {
      const found = sceneTimeline.find((item) => item.scene.id === activeSceneId);
      if (found) return found;
    }
    return sceneTimeline[0];
  }, [sceneTimeline, isPlaying, elapsedMs, activeSceneId]);

  const activeScene = currentEntry?.scene || null;
  const localSceneMs = currentEntry ? Math.max(0, elapsedMs - currentEntry.start) : 0;

  useEffect(() => {
    if (!isPlaying || totalDurationMs <= 0) return;
    const tickMs = 80;
    const timer = window.setInterval(() => {
      setElapsedMs((prev) => {
        const next = prev + tickMs;
        if (next >= totalDurationMs) {
          setIsPlaying(false);
          if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current.currentTime = 0;
          }
          return 0;
        }
        return next;
      });
    }, tickMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, totalDurationMs]);

  useEffect(() => {
    if (isPlaying && activeScene && activeScene.id !== activeSceneId) {
      onSelectScene(activeScene.id);
    }
  }, [isPlaying, activeScene, activeSceneId, onSelectScene]);

  const togglePlay = () => {
    if (scenes.length === 0) return;
    if (!isPlaying) {
      const startOffset =
        sceneTimeline.find((item) => item.scene.id === activeSceneId)?.start || 0;
      const startAt =
        elapsedMs > 0 && elapsedMs < totalDurationMs ? elapsedMs : startOffset;
      setElapsedMs(startAt);
      setIsPlaying(true);
      if (audioRef.current && masterVoUrl) {
        audioRef.current.currentTime = startAt / 1000;
        audioRef.current.play().catch(() => {});
      }
    } else {
      setIsPlaying(false);
      if (audioRef.current) {
        audioRef.current.pause();
      }
    }
  };

  const subtitleWords = useMemo(() => {
    if (!activeScene) return [];
    return activeScene.displayText.trim().split(/\s+/).filter(Boolean);
  }, [activeScene]);

  const activeWordIdx = useMemo(() => {
    if (!activeScene || subtitleWords.length === 0) return -1;
    if (!isPlaying) return Math.min(2, subtitleWords.length - 1);
    const ratio = Math.min(
      0.99,
      localSceneMs / Math.max(1, activeScene.targetDurationMs)
    );
    return Math.floor(ratio * subtitleWords.length);
  }, [activeScene, subtitleWords, isPlaying, localSceneMs]);

  const handleStageClick = async (e: React.MouseEvent<HTMLDivElement>) => {
    if (!pinMode || !activeScene || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const xPct = Math.max(
      12,
      Math.min(88, Math.round(((e.clientX - rect.left) / rect.width) * 100))
    );
    const yPct = Math.max(
      14,
      Math.min(74, Math.round(((e.clientY - rect.top) / rect.height) * 100))
    );

    const currentCallouts = [...activeScene.callouts];
    if (currentCallouts.length === 0) {
      currentCallouts.push({
        id: `c-${Date.now()}`,
        label: activeScene.title.toUpperCase().slice(0, 22),
        sublabel: "KOMPONEN 3D",
        x: xPct,
        y: yPct,
        anchor: xPct > 50 ? "top-right" : "top-left",
        appearAtMs: 800,
      });
    } else {
      currentCallouts[0] = {
        ...currentCallouts[0],
        x: xPct,
        y: yPct,
        anchor: xPct > 50 ? "top-right" : "top-left",
      };
    }

    setSavingPin(true);
    try {
      await onUpdateSceneCallouts(activeScene.id, currentCallouts);
    } finally {
      setSavingPin(false);
    }
  };

  const formatTime = (ms: number) => {
    const totalSec = Math.floor(ms / 1000);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  return (
    <div className="aw-card p-5 space-y-4">
      {/* Header & Safe Zone Switcher */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[14px] font-semibold text-obsidian">
              Preview 9:16
            </p>
            <p className="text-[12px] text-steel tabular-nums-strict">
              1080x1920 ·{" "}
              {activeScene ? `Scene #${activeScene.sceneOrder}` : "Menunggu scene"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPinMode((v) => !v)}
            aria-pressed={pinMode}
            disabled={!activeScene}
            className={`min-h-[38px] px-3 rounded-[12px] text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors ${
              pinMode
                ? "bg-ember text-obsidian font-semibold"
                : "bg-subtle text-graphite border border-cloud hover:bg-paper"
            }`}
          >
            <IconPin className="w-3.5 h-3.5" />
            <span>{pinMode ? "Pin aktif" : "Geser pin"}</span>
          </button>
        </div>

        <div
          className="flex flex-wrap gap-1"
          role="group"
          aria-label="Pilih overlay Safe Zone platform"
        >
          {SAFE_ZONE_OPTIONS.map((opt) => {
            const active = safeZone === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSafeZone(opt.id)}
                aria-pressed={active}
                className={`min-h-[34px] px-2.5 rounded-[12px] text-[12px] font-medium transition-colors ${
                  active
                    ? "bg-obsidian text-snow"
                    : "bg-subtle text-steel border border-cloud hover:text-obsidian"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 9:16 Vertical Canvas */}
      <div className="max-w-[332px] mx-auto w-full">
        <div
          ref={stageRef}
          onClick={handleStageClick}
          className={`relative w-full aspect-[9/16] rounded-[28px] border border-cloud overflow-hidden bg-paper select-none ${
            pinMode ? "cursor-crosshair" : ""
          }`}
        >
          {activeScene?.keyframeUrl ? (
            <img
              src={activeScene.keyframeUrl}
              alt={`Keyframe 3D Cutaway Scene ${activeScene.sceneOrder}: ${activeScene.title}`}
              width={1080}
              height={1920}
              className="w-full h-full object-cover transition-transform duration-700"
              style={{
                transform: isPlaying
                  ? activeScene.cameraMotion === "push_in"
                    ? "scale(1.07)"
                    : activeScene.cameraMotion === "pull_out"
                    ? "scale(1.0)"
                    : "scale(1.04) translateX(-1.5%)"
                  : "scale(1.0)",
              }}
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-subtle">
              <p className="text-[18px] font-semibold text-obsidian">
                Belum ada keyframe
              </p>
              <p className="text-[13px] mt-1.5 text-steel">
                Setujui Gate 1 untuk menjalankan Agent 4A (3D Cutaway Director).
              </p>
            </div>
          )}

          {/* Educational Disclaimer Chip */}
          {requiresEduDisclaimer && (
            <div className="absolute top-[10.5%] left-3 right-3 flex justify-center pointer-events-none z-20">
              <span className="bg-ember text-obsidian rounded-[12px] px-2.5 py-1 text-[10px] font-semibold tracking-tight">
                Simulasi Edukasi Mekanikal 3D
              </span>
            </div>
          )}

          {/* Programmatic Callout Pins */}
          {activeScene && activeScene.callouts.length > 0 && (
            <div className="absolute inset-0 pointer-events-none z-20">
              {activeScene.callouts.map((pin) => (
                <div
                  key={pin.id}
                  style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-1.5"
                >
                  <span className="w-3 h-3 rounded-full bg-ember border-2 border-obsidian shrink-0" />
                  <span className="w-3.5 h-[1.5px] bg-obsidian shrink-0" />
                  <div className="bg-snow/95 border border-mist rounded-[12px] px-2.5 py-1 whitespace-nowrap">
                    <p className="text-[9px] font-semibold leading-tight text-obsidian">
                      {pin.label}
                    </p>
                    {pin.sublabel && (
                      <p className="text-[8px] text-steel leading-tight">
                        {pin.sublabel}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Kinetic Indonesian Subtitle Layer */}
          {activeScene && (
            <div className="absolute left-[6%] right-[20%] bottom-[24%] z-20 pointer-events-none">
              <div className="bg-obsidian/90 text-snow rounded-[14px] px-3 py-2">
                <p className="text-[12px] leading-[1.35] font-medium">
                  {subtitleWords.map((w, idx) => (
                    <span
                      key={`${w}-${idx}`}
                      className={
                        idx === activeWordIdx
                          ? "bg-ember text-obsidian font-semibold px-1 rounded-[4px] mx-0.5"
                          : "mx-0.5"
                      }
                    >
                      {w}
                    </span>
                  ))}
                </p>
              </div>
            </div>
          )}

          {/* Safe Zone Overlays */}
          {safeZone !== "off" && (
            <div className="absolute inset-0 pointer-events-none z-30">
              <div className="absolute top-0 left-0 right-0 h-[9.4%] bg-obsidian/12 border-b border-dashed border-iron flex items-end justify-center pb-1">
                <span className="bg-snow/95 border border-cloud rounded-[10px] px-2 py-0.5 text-[8px] font-medium text-graphite">
                  Zona atas ({safeZone})
                </span>
              </div>
              <div className="absolute top-[9.4%] right-0 bottom-[21.8%] w-[14.8%] bg-obsidian/12 border-l border-dashed border-iron flex flex-col items-center justify-end gap-2 pb-4">
                <span className="w-5 h-5 rounded-full bg-snow/85 border border-mist" />
                <span className="w-5 h-5 rounded-full bg-snow/85 border border-mist" />
                <span className="w-5 h-5 rounded-full bg-snow/85 border border-mist" />
              </div>
              <div className="absolute bottom-0 left-0 right-0 h-[21.8%] bg-obsidian/12 border-t border-dashed border-iron flex items-start justify-center pt-1.5">
                <span className="bg-snow/95 border border-cloud rounded-[10px] px-2 py-0.5 text-[8px] font-medium text-graphite">
                  Zona caption {safeZone}
                </span>
              </div>
            </div>
          )}

          {/* Pin Mode Hint */}
          {pinMode && (
            <div className="absolute top-3 left-3 right-3 z-40 pointer-events-none">
              <div className="bg-obsidian text-snow rounded-[12px] px-3 py-1.5 text-center text-[11px] font-medium">
                {savingPin
                  ? "Menyimpan koordinat pin..."
                  : "Klik titik pada frame 3D untuk memindahkan pin"}
              </div>
            </div>
          )}
        </div>

        {/* Transport Bar */}
        <div className="mt-4 pt-3 border-t border-cloud flex items-center gap-3">
          <button
            type="button"
            onClick={togglePlay}
            disabled={scenes.length === 0}
            aria-label={isPlaying ? "Jeda preview video" : "Putar preview video"}
            className="aw-btn-primary min-h-[42px] px-4 inline-flex items-center gap-1.5 shrink-0"
          >
            {isPlaying ? (
              <IconPause className="w-3.5 h-3.5" />
            ) : (
              <IconPlay className="w-3.5 h-3.5" />
            )}
            <span>{isPlaying ? "Jeda" : "Putar"}</span>
          </button>

          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between text-[11px] font-medium text-steel tabular-nums-strict mb-1">
              <span>{formatTime(elapsedMs)}</span>
              <span>
                {formatTime(totalDurationMs)} ·{" "}
                {masterVoUrl ? "VO siap" : "VO di Gate 2"}
              </span>
            </div>
            <input
              type="range"
              aria-label="Geser posisi waktu preview video"
              min={0}
              max={Math.max(1000, totalDurationMs)}
              step={250}
              value={elapsedMs}
              onChange={(e) => {
                const val = Number(e.target.value);
                setElapsedMs(val);
                if (audioRef.current && masterVoUrl) {
                  audioRef.current.currentTime = val / 1000;
                }
              }}
              className="w-full accent-obsidian"
            />
          </div>
        </div>

        {masterVoUrl && (
          <audio
            ref={audioRef}
            src={masterVoUrl}
            preload="metadata"
            className="hidden"
          />
        )}
      </div>
    </div>
  );
}
