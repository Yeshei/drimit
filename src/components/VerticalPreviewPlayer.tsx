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
  { id: "off", label: "OFF" },
  { id: "universal", label: "UNIVERSAL" },
  { id: "tiktok", label: "TIKTOK" },
  { id: "reels", label: "REELS" },
  { id: "shorts", label: "SHORTS" },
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

  // Scene time ranges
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

  // Playback timer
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

  // Sync highlighted scene card while playing
  useEffect(() => {
    if (isPlaying && activeScene && activeScene.id !== activeSceneId) {
      onSelectScene(activeScene.id);
    }
  }, [isPlaying, activeScene, activeSceneId, onSelectScene]);

  const togglePlay = () => {
    if (scenes.length === 0) return;
    if (!isPlaying) {
      // Start from active scene if paused
      const startOffset =
        sceneTimeline.find((item) => item.scene.id === activeSceneId)?.start || 0;
      const startAt = elapsedMs > 0 && elapsedMs < totalDurationMs ? elapsedMs : startOffset;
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

  // Word highlight index inside active scene
  const subtitleWords = useMemo(() => {
    if (!activeScene) return [];
    return activeScene.displayText.trim().split(/\s+/).filter(Boolean);
  }, [activeScene]);

  const activeWordIdx = useMemo(() => {
    if (!activeScene || subtitleWords.length === 0) return -1;
    if (!isPlaying) return Math.min(2, subtitleWords.length - 1);
    const ratio = Math.min(0.99, localSceneMs / Math.max(1, activeScene.targetDurationMs));
    return Math.floor(ratio * subtitleWords.length);
  }, [activeScene, subtitleWords, isPlaying, localSceneMs]);

  const handleStageClick = async (e: React.MouseEvent<HTMLDivElement>) => {
    if (!pinMode || !activeScene || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const xPct = Math.max(10, Math.min(90, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
    const yPct = Math.max(14, Math.min(76, Math.round(((e.clientY - rect.top) / rect.height) * 100)));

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

  const progressPct = totalDurationMs > 0 ? Math.min(100, (elapsedMs / totalDurationMs) * 100) : 0;

  return (
    <div className="space-y-3">
      {/* Header Controls: Safe Zone Toggle */}
      <div className="slush-card p-3 bg-sky-wash">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="font-pill-label text-[11px]">
            LIVE PREVIEW 9:16 (1080x1920)
          </span>
          <span className="slush-pill bg-paper-white px-2.5 py-0.5 font-pill-label text-[10px] tabular-nums-strict">
            {activeScene ? `SCENE #${activeScene.sceneOrder}` : "BELUM ADA SCENE"}
          </span>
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
                className={`slush-pill min-h-[34px] px-2.5 font-pill-label text-[10px] ${
                  active
                    ? "bg-carbon text-paper-white"
                    : "bg-paper-white text-carbon hover:bg-soft-mist"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 9:16 Vertical Frame */}
      <div className="max-w-[360px] mx-auto w-full">
        <div
          ref={stageRef}
          onClick={handleStageClick}
          className={`relative w-full aspect-[9/16] rounded-[30px] border border-carbon overflow-hidden bg-[#eef3f8] select-none ${
            pinMode ? "cursor-crosshair" : ""
          }`}
        >
          {/* Base 3D Cutaway Image */}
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
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-sky-wash">
              <p className="font-sculptural text-[34px] text-carbon">
                BELUM ADA KEYFRAME
              </p>
              <p className="text-[13px] mt-2 text-carbon/80">
                Setujui Gate 1 untuk menjalankan Agent 4A (3D Cutaway Director).
              </p>
            </div>
          )}

          {/* Educational Disclaimer Badge (Auto on sensitive topics like firearms) */}
          {requiresEduDisclaimer && (
            <div className="absolute top-[10.5%] left-3 right-3 flex justify-center pointer-events-none z-20">
              <span className="slush-pill bg-sunburst text-carbon px-3 py-1 font-pill-label text-[9px]">
                SIMULASI EDUKASI MEKANIKAL 3D
              </span>
            </div>
          )}

          {/* Programmatic SVG Callout Leader Lines & Pills */}
          {activeScene && activeScene.callouts.length > 0 && (
            <div className="absolute inset-0 pointer-events-none z-20">
              {activeScene.callouts.map((pin) => (
                <div
                  key={pin.id}
                  style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-1.5"
                >
                  <span className="w-3.5 h-3.5 rounded-full bg-ember border-2 border-carbon shrink-0" />
                  <span className="w-4 h-[2px] bg-carbon shrink-0" />
                  <div className="bg-paper-white border border-carbon rounded-[16px] px-2.5 py-1 whitespace-nowrap">
                    <p className="font-pill-label text-[9px] leading-tight text-carbon">
                      {pin.label}
                    </p>
                    {pin.sublabel && (
                      <p className="text-[8px] font-bold text-carbon/75 leading-tight">
                        {pin.sublabel}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Kinetic Indonesian Subtitle Layer (Strictly inside Universal Safe Zone) */}
          {activeScene && (
            <div className="absolute left-[6%] right-[18%] bottom-[24%] z-20 pointer-events-none">
              <div className="bg-carbon/90 text-paper-white border border-paper-white/30 rounded-[16px] px-3 py-2">
                <p className="text-[12px] leading-[1.35] font-bold">
                  {subtitleWords.map((w, idx) => (
                    <span
                      key={`${w}-${idx}`}
                      className={
                        idx === activeWordIdx
                          ? "bg-sunburst text-carbon px-1 rounded-[4px] mx-0.5"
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
              {/* Top Dead Zone (9.5%) */}
              <div className="absolute top-0 left-0 right-0 h-[9.4%] bg-ember/25 border-b border-dashed border-carbon flex items-end justify-center pb-1">
                <span className="bg-paper-white border border-carbon rounded-full px-2 py-0.5 font-pill-label text-[8px]">
                  ZONA ATAS ({safeZone.toUpperCase()})
                </span>
              </div>
              {/* Right Social Rail Dead Zone (14.8%) */}
              <div className="absolute top-[9.4%] right-0 bottom-[21.8%] w-[14.8%] bg-ember/25 border-l border-dashed border-carbon flex flex-col items-center justify-end gap-2 pb-4">
                <span className="w-6 h-6 rounded-full bg-paper-white/80 border border-carbon" />
                <span className="w-6 h-6 rounded-full bg-paper-white/80 border border-carbon" />
                <span className="w-6 h-6 rounded-full bg-paper-white/80 border border-carbon" />
              </div>
              {/* Bottom Caption Dead Zone (21.8%) */}
              <div className="absolute bottom-0 left-0 right-0 h-[21.8%] bg-ember/25 border-t border-dashed border-carbon flex items-start justify-center pt-1.5">
                <span className="bg-paper-white border border-carbon rounded-full px-2 py-0.5 font-pill-label text-[8px]">
                  ZONA CAPTION {safeZone.toUpperCase()} (HINDARI TEKS)
                </span>
              </div>
            </div>
          )}

          {/* Pin Mode Hint Banner */}
          {pinMode && (
            <div className="absolute top-3 left-3 right-3 z-40 pointer-events-none">
              <div className="bg-carbon text-paper-white rounded-full px-3 py-1.5 text-center font-pill-label text-[10px]">
                {savingPin
                  ? "MENYIMPAN KOORDINAT PIN..."
                  : "KLIK AREA 3D UNTUK MEMINDAHKAN PIN CALLOUT"}
              </div>
            </div>
          )}
        </div>

        {/* Transport & Pin Controls */}
        <div className="mt-3 slush-card p-3 space-y-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={togglePlay}
              disabled={scenes.length === 0}
              aria-label={isPlaying ? "Jeda preview video" : "Putar preview video"}
              className="slush-cta-black min-h-[44px] px-4 font-pill-label text-[11px] inline-flex items-center gap-1.5 shrink-0"
            >
              {isPlaying ? <IconPause className="w-3.5 h-3.5" /> : <IconPlay className="w-3.5 h-3.5" />}
              <span>{isPlaying ? "JEDA" : "PUTAR"}</span>
            </button>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between text-[11px] font-bold tabular-nums-strict mb-1">
                <span>{formatTime(elapsedMs)}</span>
                <span>{formatTime(totalDurationMs)}</span>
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
                className="w-full accent-carbon"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1 border-t border-carbon/20">
            <button
              type="button"
              onClick={() => setPinMode((v) => !v)}
              aria-pressed={pinMode}
              disabled={!activeScene}
              className={`slush-pill min-h-[40px] px-3 font-pill-label text-[11px] inline-flex items-center gap-1.5 ${
                pinMode
                  ? "bg-ember text-carbon"
                  : "bg-paper-white text-carbon hover:bg-soft-mist"
              }`}
            >
              <IconPin className="w-3.5 h-3.5" />
              <span>{pinMode ? "MODE PIN AKTIF" : "GESER PIN CALLOUT"}</span>
            </button>

            <span className="text-[11px] font-bold text-carbon/75">
              {masterVoUrl ? "Audio VO siap" : "VO dibuat di Gate 2"}
            </span>
          </div>

          {masterVoUrl && (
            <audio ref={audioRef} src={masterVoUrl} preload="metadata" className="hidden" />
          )}
        </div>
      </div>
    </div>
  );
}
