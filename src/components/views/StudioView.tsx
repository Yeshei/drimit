"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CheckStampSticker,
  IconCopy,
  IconDownload,
  IconRefresh,
  IconShield,
  SlushRibbon,
} from "../SlushArtwork";
import {
  VerticalPreviewPlayer,
  type PreviewSceneItem,
} from "../VerticalPreviewPlayer";
import { PreFlightCostModal } from "../PreFlightCostModal";
import type { PreFlightCostEstimate } from "@/lib/pipeline/cost";
import {
  AGENT_ROSTER,
  STAGE_LABELS,
  type CalloutPin,
  type ComplianceReportData,
  type ExportMetadata,
  type KnowledgePackData,
  type ProjectStage,
} from "@/types/studio";
import type { StudioEvent } from "@/lib/events";

export interface DetailedScene extends PreviewSceneItem {
  beatType: string;
  ttsText: string;
  visualPrompt: string;
  sfxCuePrompt: string;
  approvalStatus: string;
  activeKeyframeVersionId: string | null;
  keyframeVersions: Array<{
    id: string;
    versionNum: number;
    publicUrl: string;
    createdAt: string;
  }>;
}

export interface ProjectDetailBundle {
  project: {
    id: string;
    title: string;
    selectedHook: string;
    formatType: string;
    targetDurationSec: number;
    currentStage: ProjectStage;
    bgmTrack: string;
    estimatedCostUsd: number;
    actualCostUsd: number;
    exportMetadata: ExportMetadata;
    masterAnchorUrl: string | null;
    masterVoUrl: string | null;
    coverUrl: string | null;
    finalRenderUrl: string | null;
  };
  topic: {
    id: string;
    title: string;
    category: string;
    sensitivityLevel: string;
    hookOptions: string[];
  } | null;
  knowledgePack: KnowledgePackData | null;
  styleBible: {
    id: string;
    name: string;
    lightingPrompt: string;
    negativePrompt: string;
  } | null;
  scenes: DetailedScene[];
  compliance: ComplianceReportData | null;
  jobs: Array<{
    id: string;
    agentRole: string;
    jobType: string;
    status: string;
    progressPct: number;
    costUsd: number;
    errorMessage: string | null;
    createdAt: string;
  }>;
  preFlightCosts: {
    gate1: PreFlightCostEstimate;
    gate2: PreFlightCostEstimate;
    gate3: PreFlightCostEstimate;
  };
}

interface StudioViewProps {
  bundle: ProjectDetailBundle | null;
  loading: boolean;
  error: string | null;
  allProjects: Array<{ id: string; title: string; currentStage: ProjectStage }>;
  liveEvents: StudioEvent[];
  onSwitchProject: (projectId: string) => void;
  onRefresh: () => Promise<void>;
  onOpenQueue: () => void;
}

type WorkspaceTab = "research" | "script" | "keyframes" | "callouts";

function getStageIndex(stage: ProjectStage): number {
  const order: ProjectStage[] = [
    "scout",
    "research",
    "script",
    "gate_1",
    "keyframe",
    "gate_2",
    "production",
    "assembly",
    "gate_3",
    "done",
  ];
  return order.indexOf(stage);
}

export function StudioView({
  bundle,
  loading,
  error,
  allProjects,
  liveEvents,
  onSwitchProject,
  onRefresh,
  onOpenQueue,
}: StudioViewProps) {
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>("keyframes");
  const [activeSceneId, setActiveSceneId] = useState<string | null>(null);
  const [savingSceneId, setSavingSceneId] = useState<string | null>(null);
  const [regenSceneId, setRegenSceneId] = useState<string | null>(null);
  const [gateModal, setGateModal] = useState<"gate_1" | "gate_2" | "gate_3" | null>(
    null
  );
  const [advancingGate, setAdvancingGate] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadedProjectId = bundle?.project.id ?? null;
  const loadedStage = bundle?.project.currentStage ?? null;

  useEffect(() => {
    if (!loadedProjectId || !loadedStage) return;
    if (loadedStage === "scout" || loadedStage === "research") {
      setWorkspaceTab("research");
    } else if (loadedStage === "script" || loadedStage === "gate_1") {
      setWorkspaceTab("script");
    } else if (loadedStage === "keyframe" || loadedStage === "gate_2") {
      setWorkspaceTab("keyframes");
    } else {
      setWorkspaceTab("callouts");
    }
  }, [loadedProjectId, loadedStage]);

  const selectedScene = useMemo(() => {
    if (!bundle || bundle.scenes.length === 0) return null;
    return (
      bundle.scenes.find((s) => s.id === activeSceneId) || bundle.scenes[0]
    );
  }, [bundle, activeSceneId]);

  if (loading && !bundle) {
    return (
      <section className="w-full bg-sky-wash min-h-[60vh] flex items-center justify-center p-8">
        <div className="slush-card p-8 max-w-md text-center">
          <p className="font-sculptural text-[36px]">MEMUAT STUDIO...</p>
          <p className="text-[14px] mt-2 text-carbon/80">
            Mengambil Knowledge Pack, storyboard 9:16, dan aset versi terakhir dari SQLite.
          </p>
        </div>
      </section>
    );
  }

  if (error || !bundle) {
    return (
      <section className="w-full bg-sky-wash min-h-[60vh] flex items-center justify-center p-8">
        <div className="slush-card p-8 max-w-lg text-center">
          <p className="font-sculptural text-[38px]">
            {error ? "GAGAL MEMUAT PROYEK" : "PILIH PROYEK DULU"}
          </p>
          <p className="text-[14px] mt-2 text-carbon/80">
            {error ||
              "Belum ada proyek yang dipilih di Studio. Buka Antrean untuk memilih atau membuat topik baru."}
          </p>
          <button
            type="button"
            onClick={onOpenQueue}
            className="slush-cta-black min-h-[44px] px-6 mt-5 font-pill-label text-[12px]"
          >
            BUKA ANTREAN PRODUKSI
          </button>
        </div>
      </section>
    );
  }

  const { project, knowledgePack, scenes, compliance, jobs, preFlightCosts } = bundle;
  const stageIdx = getStageIndex(project.currentStage);
  const i2vCount = scenes.filter((s) => s.motionMode === "i2v").length;
  const stillCount = scenes.filter((s) => s.motionMode === "still_25d").length;
  const over60s = project.targetDurationSec > 60;

  const updateScene = async (sceneId: string, patch: Record<string, unknown>) => {
    setActionError(null);
    setSavingSceneId(sceneId);
    try {
      const res = await fetch(`/api/scenes/${sceneId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "Gagal menyimpan perubahan scene.");
      }
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Gagal menyimpan scene.");
    } finally {
      setSavingSceneId(null);
    }
  };

  const regenerateScene = async (sceneId: string, visualPrompt: string) => {
    setActionError(null);
    setRegenSceneId(sceneId);
    try {
      const res = await fetch(`/api/scenes/${sceneId}/regenerate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visualPrompt }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "Gagal regenerasi keyframe scene.");
      }
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Gagal regenerasi scene.");
    } finally {
      setRegenSceneId(null);
    }
  };

  const updateProject = async (patch: Record<string, unknown>) => {
    setActionError(null);
    try {
      const res = await fetch(`/api/projects/${project.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error("Gagal memperbarui proyek.");
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Gagal memperbarui proyek.");
    }
  };

  const handleConfirmGate = async () => {
    if (!gateModal) return;
    setActionError(null);
    setAdvancingGate(true);
    try {
      const res = await fetch(`/api/projects/${project.id}/advance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gate: gateModal }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Gagal menjalankan tahap berikutnya.");
      }
      if (gateModal === "gate_1") setWorkspaceTab("keyframes");
      if (gateModal === "gate_2") setWorkspaceTab("callouts");
      setGateModal(null);
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Gagal memproses gate.");
    } finally {
      setAdvancingGate(false);
    }
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setActionError("Clipboard browser tidak tersedia.");
    }
  };

  const nextGateButton = (() => {
    if (project.currentStage === "gate_1" || project.currentStage === "script") {
      return {
        gate: "gate_1" as const,
        label: "APPROVE GATE 1: GENERATE 3D KEYFRAMES",
        modalTitle: "APPROVE GATE 1 -> AGENT 4A",
        modalDesc:
          "Agent 4A akan membuat 1 Master Style Anchor dan Keyframe 3D Cutaway untuk setiap scene. Kamu masih bisa inspeksi & regenerasi satuan di Gate 2 sebelum render video.",
        estimate: preFlightCosts.gate1,
      };
    }
    if (project.currentStage === "gate_2" || project.currentStage === "keyframe") {
      return {
        gate: "gate_2" as const,
        label: "APPROVE GATE 2: PRODUKSI VIDEO & AUDIO ID",
        modalTitle: "APPROVE GATE 2 -> AGENT 4B, 5 & 6",
        modalDesc: `Pipeline akan memproses ${i2vCount} klip I2V Hero, ${stillCount} animasi 2.5D hemat, Voiceover Bahasa Indonesia + Word Sync, dan Audit Compliance 3 platform.`,
        estimate: preFlightCosts.gate2,
      };
    }
    if (project.currentStage === "gate_3" || project.currentStage === "assembly") {
      return {
        gate: "gate_3" as const,
        label: "APPROVE GATE 3: FINALISASI EXPORT PACK",
        modalTitle: "APPROVE GATE 3 -> EXPORT PACK FINAL",
        modalDesc:
          "Mengemas komposisi akhir 1080x1920, Cover 9:16, dan Metadata siap upload untuk TikTok, Instagram Reels, dan YouTube Shorts.",
        estimate: preFlightCosts.gate3,
      };
    }
    return null;
  })();

  const projectLiveEvents = liveEvents.filter(
    (e) => e.projectId === project.id || e.projectId === "global"
  );

  return (
    <div>
      {/* BAND 1: SKY WASH (#dceeff) */}
      <section className="w-full bg-sky-wash border-b border-carbon overflow-hidden">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 relative">
          <SlushRibbon className="hidden lg:block absolute top-16 right-8 w-[300px] h-auto pointer-events-none opacity-85" />

          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 relative z-10">
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="studio-project-switcher" className="sr-only">
                Ganti proyek aktif di Studio
              </label>
              <select
                id="studio-project-switcher"
                value={project.id}
                onChange={(e) => {
                  setActiveSceneId(null);
                  onSwitchProject(e.target.value);
                }}
                className="slush-pill min-h-[42px] px-4 bg-paper-white text-[12px] font-bold text-carbon max-w-[300px] sm:max-w-[420px]"
              >
                {allProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>

              <span className="slush-pill bg-lavender px-3 py-1.5 font-pill-label text-[11px]">
                {STAGE_LABELS[project.currentStage]}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`slush-pill px-3.5 py-1.5 font-pill-label text-[11px] tabular-nums-strict ${
                  over60s ? "bg-ember text-carbon" : "bg-paper-white text-carbon"
                }`}
              >
                DURASI: {project.targetDurationSec} / 60 DTK
              </span>
              <span className="slush-pill bg-paper-white px-3.5 py-1.5 font-pill-label text-[11px] tabular-nums-strict">
                HYBRID: {i2vCount} I2V + {stillCount} 2.5D
              </span>
              <span className="slush-pill bg-paper-white px-3.5 py-1.5 font-pill-label text-[11px] tabular-nums-strict">
                BIAYA AKTUAL: ${project.actualCostUsd.toFixed(2)}
              </span>
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 relative z-10">
            <div className="max-w-3xl">
              <h1 className="font-sculptural-title text-[clamp(32px,4.6vw,58px)] text-carbon">
                {project.title}
              </h1>
              {bundle.styleBible && (
                <p className="text-[13px] font-bold text-carbon/80 mt-2">
                  Style Lock: {bundle.styleBible.name} · Format 9:16 (TikTok / Reels / Shorts)
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {nextGateButton ? (
                <button
                  type="button"
                  onClick={() => setGateModal(nextGateButton.gate)}
                  className="slush-cta-black min-h-[48px] px-6 font-pill-label text-[12px]"
                >
                  {nextGateButton.label}
                </button>
              ) : (
                <div className="slush-pill bg-mint-pop text-carbon px-4 py-2.5 inline-flex items-center gap-2">
                  <CheckStampSticker className="w-6 h-6" />
                  <span className="font-pill-label text-[12px]">
                    EXPORT PACK SIAP TAYANG
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* 6-Agent Sticker Stepper */}
          <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {AGENT_ROSTER.map((ag, idx) => {
              const agentDoneThreshold = [0, 2, 4, 6, 7, 9][idx];
              const isCompleted = stageIdx >= agentDoneThreshold;
              const isCurrent =
                (idx === 0 && stageIdx === 0) ||
                (idx === 1 && stageIdx === 1) ||
                (idx === 2 && (stageIdx === 2 || stageIdx === 3)) ||
                (idx === 3 && (stageIdx === 4 || stageIdx === 5)) ||
                (idx === 4 && stageIdx === 6) ||
                (idx === 5 && stageIdx >= 7);

              return (
                <div
                  key={ag.role}
                  style={{
                    backgroundColor: isCurrent || isCompleted ? ag.bgHex : "#ffffff",
                    color: isCurrent || isCompleted ? ag.textHex : "#000000",
                  }}
                  className="border border-carbon rounded-[16px] px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="font-pill-label text-[9px] truncate">
                      {ag.code} · {ag.shortName}
                    </p>
                    <p className="text-[11px] font-bold truncate">
                      {isCurrent
                        ? "AKTIF"
                        : isCompleted
                        ? "SELESAI"
                        : "MENUNGGU"}
                    </p>
                  </div>
                  {isCurrent && (
                    <span className="slush-pill bg-paper-white text-carbon px-2 py-0.5 font-pill-label text-[9px] shrink-0">
                      NOW
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {over60s && (
            <div
              role="alert"
              className="mt-4 bg-ember text-carbon border border-carbon rounded-[16px] px-4 py-2.5 text-[13px] font-bold"
            >
              Peringatan Durasi: Total estimasi {project.targetDurationSec} detik melebihi batas ideal 60 detik Shorts/Reels. Kurangi durasi di tab Script & Dual-TTS.
            </div>
          )}

          {actionError && (
            <div
              role="alert"
              className="mt-4 bg-ember text-carbon border border-carbon rounded-[16px] px-4 py-2.5 text-[13px] font-bold"
            >
              {actionError}
            </div>
          )}
        </div>
      </section>

      {/* BAND 2: PAPER WHITE (#ffffff) — Asymmetric 62/38 Split Studio Workspace */}
      <section className="w-full bg-paper-white border-b border-carbon">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* LEFT 62% (7 cols): Stage Tabs + Editors */}
            <div className="lg:col-span-7 xl:col-span-8 space-y-5 min-w-0">
              {/* Workspace Tab Pills */}
              <div
                role="tablist"
                aria-label="Panel kerja Studio"
                className="flex flex-wrap gap-2"
              >
                {[
                  { id: "research" as const, label: "1. RISET (KNOWLEDGE PACK)" },
                  { id: "script" as const, label: "2. SCRIPT & DUAL-TTS" },
                  { id: "keyframes" as const, label: "3. 3D KEYFRAMES (GATE 2)" },
                  { id: "callouts" as const, label: "4. CALLOUT & CAPTION" },
                ].map((tab) => {
                  const active = workspaceTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setWorkspaceTab(tab.id)}
                      className={`slush-pill min-h-[44px] px-4 font-pill-label text-[11px] ${
                        active
                          ? "bg-carbon text-paper-white"
                          : "bg-paper-white text-carbon hover:bg-soft-mist"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* TAB 1: RESEARCH (KNOWLEDGE PACK) */}
              {workspaceTab === "research" && (
                <div className="space-y-4">
                  {!knowledgePack ? (
                    <div className="slush-card p-6 bg-soft-mist">
                      <p className="font-bold">Knowledge Pack belum dibuat.</p>
                    </div>
                  ) : (
                    <>
                      <div className="slush-card p-5 bg-lavender">
                        <p className="font-pill-label text-[11px] mb-1">
                          LAYER 1 · CANONICAL KNOWLEDGE PACK (FORMAT-AGNOSTIC)
                        </p>
                        <p className="text-[15px] font-medium leading-relaxed text-carbon">
                          {knowledgePack.summaryId}
                        </p>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="slush-card p-5">
                          <h2 className="font-pill-label text-[12px] mb-3">
                            KOMPONEN & WARNA PENAMPANG 3D
                          </h2>
                          <ul className="space-y-2.5">
                            {knowledgePack.components.map((comp, i) => (
                              <li
                                key={i}
                                className="border border-carbon rounded-[16px] p-3 flex items-start gap-3"
                              >
                                <span
                                  style={{ backgroundColor: comp.cutawayColor }}
                                  className="w-5 h-5 rounded-full border border-carbon shrink-0 mt-0.5"
                                  aria-hidden="true"
                                />
                                <div>
                                  <p className="font-bold text-[14px]">{comp.name}</p>
                                  <p className="text-[12px] text-carbon/80 mt-0.5">
                                    {comp.function}
                                  </p>
                                </div>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="slush-card p-5">
                          <h2 className="font-pill-label text-[12px] mb-3">
                            URUTAN MEKANISME KAUSAL
                          </h2>
                          <ol className="space-y-2.5">
                            {knowledgePack.mechanismSteps.map((st) => (
                              <li
                                key={st.step}
                                className="border border-carbon rounded-[16px] p-3 bg-sky-wash/50"
                              >
                                <p className="font-bold text-[13px]">
                                  {st.step}. {st.title}
                                </p>
                                <p className="text-[12px] text-carbon/80 mt-0.5">
                                  {st.explanation}
                                </p>
                              </li>
                            ))}
                          </ol>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="slush-card p-5">
                          <h2 className="font-pill-label text-[12px] mb-3">
                            KAMUS FONETIK TTS INDONESIA
                          </h2>
                          <ul className="space-y-2">
                            {knowledgePack.glossary.map((g, i) => (
                              <li
                                key={i}
                                className="flex items-start justify-between gap-2 text-[13px] border-b border-carbon/20 pb-2 last:border-b-0"
                              >
                                <div>
                                  <p className="font-bold">{g.term}</p>
                                  <p className="text-[12px] text-carbon/75">{g.meaning}</p>
                                </div>
                                <span className="slush-pill bg-sunburst px-2.5 py-0.5 font-pill-label text-[10px] shrink-0">
                                  {g.phoneticId}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="slush-card p-5">
                          <h2 className="font-pill-label text-[12px] mb-3">
                            ANALOGI SKALA & FAKTA TERVERIFIKASI
                          </h2>
                          <ul className="space-y-2 text-[13px] list-disc pl-5">
                            {knowledgePack.scaleAnalogies.map((a, i) => (
                              <li key={`an-${i}`} className="font-bold">
                                {a}
                              </li>
                            ))}
                            {knowledgePack.verifiedFacts.map((f, i) => (
                              <li key={`vf-${i}`}>{f}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* TAB 2: SCRIPT & DUAL-TTS EDITOR (GATE 1) */}
              {workspaceTab === "script" && (
                <div className="space-y-4">
                  {/* Hook Selector */}
                  {bundle.topic && bundle.topic.hookOptions.length > 0 && (
                    <div className="slush-card p-5 bg-sky-wash">
                      <p className="font-pill-label text-[11px] mb-2">
                        PILIH HOOK 3 DETIK (AGENT 1 SCOUT)
                      </p>
                      <div className="space-y-2">
                        {bundle.topic.hookOptions.map((hook, idx) => {
                          const isSelected = project.selectedHook === hook;
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => updateProject({ selectedHook: hook })}
                              className={`w-full text-left border border-carbon rounded-[16px] px-4 py-3 text-[13px] font-medium transition-colors ${
                                isSelected
                                  ? "bg-carbon text-paper-white"
                                  : "bg-paper-white text-carbon hover:bg-soft-mist"
                              }`}
                            >
                              {hook}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Scene Dual-Script Cards */}
                  {scenes.map((sc) => (
                    <SceneScriptCard
                      key={sc.id}
                      scene={sc}
                      isActive={selectedScene?.id === sc.id}
                      isSaving={savingSceneId === sc.id}
                      onFocus={() => setActiveSceneId(sc.id)}
                      onSave={(patch) => updateScene(sc.id, patch)}
                    />
                  ))}
                </div>
              )}

              {/* TAB 3: 3D KEYFRAMES & HYBRID MOTION (GATE 2) */}
              {workspaceTab === "keyframes" && (
                <div className="space-y-5">
                  {/* Master Style Anchor Card */}
                  <div className="slush-card p-4 bg-sky-wash flex flex-col sm:flex-row items-start sm:items-center gap-4">
                    {project.masterAnchorUrl ? (
                      <img
                        src={project.masterAnchorUrl}
                        alt="Master Style Anchor 3D Cutaway"
                        width={84}
                        height={148}
                        className="w-[84px] h-[148px] object-cover rounded-[16px] border border-carbon bg-paper-white shrink-0"
                      />
                    ) : (
                      <div className="w-[84px] h-[148px] rounded-[16px] border border-carbon bg-paper-white flex items-center justify-center text-center p-2 text-[10px] font-bold shrink-0">
                        ANCHOR BELUM DIBUAT
                      </div>
                    )}
                    <div className="space-y-1.5">
                      <span className="slush-pill bg-ember text-carbon px-2.5 py-0.5 font-pill-label text-[10px]">
                        MASTER STYLE ANCHOR · ANTI-HALUSINASI
                      </span>
                      <h2 className="font-bold text-[16px]">
                        Referensi Konsistensi Material & Sudut 3D Cutaway
                      </h2>
                      <p className="text-[13px] text-carbon/80">
                        Inspeksi seluruh gambar statis di bawah. Jika 1 scene anatominya meleset, klik <strong>Regenerasi Scene</strong> tanpa mengulang scene lain. Pilih <strong>I2V (Hero)</strong> hanya untuk momen gerak mekanis kunci agar hemat 50-70%.
                      </p>
                    </div>
                  </div>

                  {/* Scene Keyframe Inspection Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {scenes.map((sc) => {
                      const isSelected = selectedScene?.id === sc.id;
                      const isRegening = regenSceneId === sc.id;
                      return (
                        <article
                          key={sc.id}
                          className={`slush-card p-4 flex flex-col justify-between gap-3 ${
                            isSelected ? "bg-sky-wash/60" : "bg-paper-white"
                          }`}
                        >
                          <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => setActiveSceneId(sc.id)}
                                className="text-left font-bold text-[14px] hover:underline"
                              >
                                Scene #{sc.sceneOrder}: {sc.title}
                              </button>
                              <span
                                className={`slush-pill px-2.5 py-0.5 font-pill-label text-[10px] shrink-0 ${
                                  sc.motionMode === "i2v"
                                    ? "bg-ember text-carbon"
                                    : "bg-lavender text-carbon"
                                }`}
                              >
                                {sc.motionMode === "i2v" ? "I2V HERO" : "2.5D HEMAT"}
                              </span>
                            </div>

                            <div className="flex gap-3 items-start">
                              <button
                                type="button"
                                onClick={() => setActiveSceneId(sc.id)}
                                aria-label={`Pratinjau Scene ${sc.sceneOrder} di player 9:16`}
                                className="w-[96px] aspect-[9/16] rounded-[16px] border border-carbon overflow-hidden bg-soft-mist shrink-0"
                              >
                                {sc.keyframeUrl ? (
                                  <img
                                    src={sc.keyframeUrl}
                                    alt={`Keyframe Scene ${sc.sceneOrder}`}
                                    width={108}
                                    height={192}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <span className="text-[10px] font-bold p-2 block">
                                    Belum ada gambar
                                  </span>
                                )}
                              </button>

                              <div className="flex-1 min-w-0 space-y-2">
                                <p className="text-[12px] text-carbon leading-snug line-clamp-3">
                                  {sc.displayText}
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateScene(sc.id, {
                                        motionMode:
                                          sc.motionMode === "i2v"
                                            ? "still_25d"
                                            : "i2v",
                                      })
                                    }
                                    disabled={savingSceneId === sc.id}
                                    className="slush-cta-ghost min-h-[36px] px-2.5 font-pill-label text-[10px]"
                                  >
                                    UBAH KE{" "}
                                    {sc.motionMode === "i2v" ? "2.5D STILL" : "I2V"}
                                  </button>

                                  {sc.keyframeVersions.length > 1 && (
                                    <select
                                      aria-label={`Pilih versi keyframe Scene ${sc.sceneOrder}`}
                                      value={sc.activeKeyframeVersionId || ""}
                                      onChange={(e) =>
                                        updateScene(sc.id, {
                                          activeKeyframeVersionId: e.target.value,
                                        })
                                      }
                                      className="slush-pill min-h-[36px] px-2.5 bg-paper-white text-[10px] font-bold"
                                    >
                                      {sc.keyframeVersions.map((v) => (
                                        <option key={v.id} value={v.id}>
                                          Versi v{v.versionNum}
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-carbon/20">
                            <button
                              type="button"
                              onClick={() => regenerateScene(sc.id, sc.visualPrompt)}
                              disabled={isRegening}
                              className="slush-cta-ghost min-h-[40px] px-3 font-pill-label text-[10px] inline-flex items-center gap-1.5"
                            >
                              <IconRefresh className="w-3.5 h-3.5" />
                              <span>
                                {isRegening
                                  ? "REGENERASI..."
                                  : "REGENERASI SCENE INI"}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                updateScene(sc.id, {
                                  approvalStatus:
                                    sc.approvalStatus === "approved"
                                      ? "pending"
                                      : "approved",
                                })
                              }
                              className={`slush-pill min-h-[40px] px-3 font-pill-label text-[10px] ${
                                sc.approvalStatus === "approved"
                                  ? "bg-mint-pop text-carbon"
                                  : "bg-paper-white text-carbon hover:bg-soft-mist"
                              }`}
                            >
                              {sc.approvalStatus === "approved"
                                ? "DISETUJUI"
                                : "SETUJUI"}
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TAB 4: CALLOUT PIN & MULTI-PLATFORM METADATA */}
              {workspaceTab === "callouts" && selectedScene && (
                <CalloutAndMetadataPanel
                  scene={selectedScene}
                  exportMetadata={project.exportMetadata}
                  onUpdateCallouts={(callouts) =>
                    updateScene(selectedScene.id, { callouts })
                  }
                  onUpdateMetadata={(meta) =>
                    updateProject({ exportMetadata: meta })
                  }
                />
              )}
            </div>

            {/* RIGHT 38% (5 cols): Sticky 9:16 Live Preview Player */}
            <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-[132px]">
              <VerticalPreviewPlayer
                scenes={scenes}
                activeSceneId={selectedScene?.id || null}
                onSelectScene={setActiveSceneId}
                masterVoUrl={project.masterVoUrl}
                requiresEduDisclaimer={Boolean(compliance?.requiresEduDisclaimer)}
                onUpdateSceneCallouts={(sceneId, callouts) =>
                  updateScene(sceneId, { callouts })
                }
              />
            </div>
          </div>
        </div>
      </section>

      {/* BAND 3: CONCRETE GRAY (#cccccc) — Live Logs + Compliance Guard + Voltage Violet Export Pack */}
      <section className="w-full bg-concrete-gray">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Card 1: Live Agent Activity Log (4 cols) */}
            <div className="lg:col-span-4 slush-card p-5 flex flex-col justify-between bg-paper-white">
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h2 className="font-pill-label text-[12px]">
                    LOG AKTIVITAS AGENT (LIVE SSE)
                  </h2>
                  <span className="slush-pill bg-sky-wash px-2.5 py-0.5 font-pill-label text-[10px] tabular-nums-strict">
                    {jobs.length} JOB
                  </span>
                </div>

                <ul className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                  {projectLiveEvents.slice(0, 6).map((evt) => (
                    <li
                      key={evt.id}
                      className="border border-carbon rounded-[16px] p-2.5 bg-sky-wash/50 text-[12px]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-pill-label text-[10px]">
                          {evt.agentRole.toUpperCase()}
                        </span>
                        <span className="text-[10px] font-bold tabular-nums-strict">
                          {new Date(evt.timestamp).toLocaleTimeString("id-ID")}
                        </span>
                      </div>
                      <p className="mt-1 font-medium">{evt.message}</p>
                    </li>
                  ))}
                  {jobs.map((job) => (
                    <li
                      key={job.id}
                      className="border border-carbon rounded-[16px] p-2.5 bg-paper-white text-[12px]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-pill-label text-[10px]">
                          {job.agentRole} · {job.jobType}
                        </span>
                        <span
                          className={`slush-pill px-2 py-0.5 font-pill-label text-[9px] ${
                            job.status === "succeeded"
                              ? "bg-mint-pop text-carbon"
                              : job.status === "failed"
                              ? "bg-ember text-carbon"
                              : "bg-sunburst text-carbon"
                          }`}
                        >
                          {job.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-carbon/75 mt-1 tabular-nums-strict">
                        Progres {job.progressPct}% · Biaya ${job.costUsd.toFixed(2)}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Card 2: Compliance & Policy Guard (4 cols) */}
            <div className="lg:col-span-4 slush-card p-5 bg-paper-white flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-pill-label text-[12px] inline-flex items-center gap-1.5">
                    <IconShield className="w-4 h-4" />
                    <span>POLICY & COMPLIANCE GUARD</span>
                  </h2>
                  <span
                    className={`slush-pill px-2.5 py-0.5 font-pill-label text-[10px] ${
                      compliance?.overallRisk === "safe"
                        ? "bg-mint-pop text-carbon"
                        : "bg-sunburst text-carbon"
                    }`}
                  >
                    {compliance?.overallRisk === "safe"
                      ? "AMAN 3 PLATFORM"
                      : "PERLU FRAMING EDUKASI"}
                  </span>
                </div>

                {compliance ? (
                  <>
                    <div className="space-y-2">
                      {compliance.platformScores.map((ps) => (
                        <div
                          key={ps.platform}
                          className="border border-carbon rounded-[16px] p-2.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-[13px]">{ps.label}</span>
                            <span
                              className={`slush-pill px-2 py-0.5 font-pill-label text-[9px] ${
                                ps.risk === "safe"
                                  ? "bg-mint-pop text-carbon"
                                  : "bg-sunburst text-carbon"
                              }`}
                            >
                              {ps.risk === "safe" ? "AMAN" : "HATI-HATI"}
                            </span>
                          </div>
                          <p className="text-[11px] text-carbon/80 mt-1">{ps.notes}</p>
                        </div>
                      ))}
                    </div>

                    {compliance.flaggedPhrases.length > 0 && (
                      <div className="bg-lavender border border-carbon rounded-[16px] p-3 space-y-1.5">
                        <p className="font-pill-label text-[10px]">
                          SARAN REVISI KATA PEMICU:
                        </p>
                        {compliance.flaggedPhrases.map((fp, i) => (
                          <p key={i} className="text-[11px]">
                            <strong>{fp.original}</strong> -&gt;{" "}
                            <span className="underline">{fp.suggestion}</span>
                          </p>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-[13px] text-carbon/75">
                    Audit compliance otomatis dijalankan saat masuk Gate 1 dan diperbarui di Gate 3.
                  </p>
                )}
              </div>

              <label className="flex items-center justify-between gap-3 border border-carbon rounded-[16px] p-3 bg-soft-mist">
                <span className="text-[12px] font-bold">
                  Tampilkan Badge &quot;Simulasi Edukasi Mekanikal&quot;
                </span>
                <input
                  type="checkbox"
                  checked={Boolean(compliance?.requiresEduDisclaimer)}
                  onChange={(e) =>
                    updateProject({ requiresEduDisclaimer: e.target.checked })
                  }
                  className="w-5 h-5 accent-carbon"
                />
              </label>
            </div>

            {/* Card 3: Signature Slush Voltage Violet (#5c4ade) Split Export Pack Card (4 cols) */}
            <div className="lg:col-span-4 border border-carbon rounded-[20px] bg-voltage-violet text-paper-white overflow-hidden flex flex-col justify-between">
              <div className="p-5 flex gap-4 items-start">
                {/* White-framed Cover Panel (inspired by QR Download Card in DESIGN_(2).md) */}
                <div className="w-[92px] aspect-[9/16] bg-paper-white border border-carbon rounded-[16px] p-1.5 shrink-0 flex items-center justify-center overflow-hidden">
                  {project.coverUrl || project.masterAnchorUrl ? (
                    <img
                      src={project.coverUrl || project.masterAnchorUrl || ""}
                      alt="Preview cover 9:16"
                      width={92}
                      height={164}
                      className="w-full h-full object-cover rounded-[10px]"
                    />
                  ) : (
                    <span className="text-carbon font-pill-label text-[9px] text-center">
                      COVER 9:16
                    </span>
                  )}
                </div>

                <div className="space-y-2 min-w-0">
                  <p className="font-pill-label text-[11px] text-paper-white/90">
                    FASE 1 · EXPORT PACK
                  </p>
                  <h2 className="font-sculptural text-[34px] text-paper-white">
                    SIAP UPLOAD 3 PLATFORM
                  </h2>
                  <p className="text-[12px] text-paper-white/90 leading-snug">
                    1 klik salin caption, hashtag, dan judul yang sudah disesuaikan untuk TikTok, Reels, dan YouTube Shorts.
                  </p>
                </div>
              </div>

              <div className="px-5 pb-5 space-y-2">
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        "tiktok",
                        `${project.exportMetadata.tiktokCaption || ""}\n\n${(
                          project.exportMetadata.tiktokHashtags || []
                        ).join(" ")}`
                      )
                    }
                    className="focus-on-dark slush-pill min-h-[42px] px-2 bg-paper-white text-carbon font-pill-label text-[10px] inline-flex items-center justify-center gap-1 hover:bg-soft-mist"
                  >
                    <IconCopy className="w-3 h-3" />
                    <span>{copiedKey === "tiktok" ? "TERSALIN" : "TIKTOK"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        "reels",
                        `${project.exportMetadata.reelsCaption || ""}\n\n${(
                          project.exportMetadata.reelsHashtags || []
                        ).join(" ")}`
                      )
                    }
                    className="focus-on-dark slush-pill min-h-[42px] px-2 bg-paper-white text-carbon font-pill-label text-[10px] inline-flex items-center justify-center gap-1 hover:bg-soft-mist"
                  >
                    <IconCopy className="w-3 h-3" />
                    <span>{copiedKey === "reels" ? "TERSALIN" : "REELS"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        "shorts",
                        `${project.exportMetadata.shortsTitle || ""}\n\n${
                          project.exportMetadata.shortsDescription || ""
                        }`
                      )
                    }
                    className="focus-on-dark slush-pill min-h-[42px] px-2 bg-paper-white text-carbon font-pill-label text-[10px] inline-flex items-center justify-center gap-1 hover:bg-soft-mist"
                  >
                    <IconCopy className="w-3 h-3" />
                    <span>{copiedKey === "shorts" ? "TERSALIN" : "SHORTS"}</span>
                  </button>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  {project.finalRenderUrl ? (
                    <a
                      href={`${project.finalRenderUrl}?download=1`}
                      className="focus-on-dark slush-pill flex-1 min-h-[44px] px-4 bg-carbon text-paper-white font-pill-label text-[11px] inline-flex items-center justify-center gap-1.5 hover:bg-[#222222]"
                    >
                      <IconDownload className="w-3.5 h-3.5" />
                      <span>UNDUH EXPORT PACK</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setGateModal(nextGateButton?.gate || "gate_3")
                      }
                      className="focus-on-dark slush-pill flex-1 min-h-[44px] px-4 bg-carbon text-paper-white font-pill-label text-[11px] hover:bg-[#222222]"
                    >
                      SELESAIKAN PIPELINE KE EXPORT
                    </button>
                  )}

                  {project.coverUrl && (
                    <a
                      href={`${project.coverUrl}?download=1`}
                      className="focus-on-dark slush-pill min-h-[44px] px-3.5 bg-paper-white text-carbon font-pill-label text-[11px] inline-flex items-center justify-center hover:bg-soft-mist"
                    >
                      COVER
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pre-Flight Cost Approval Modal */}
      <PreFlightCostModal
        open={gateModal !== null}
        title={
          gateModal === "gate_1"
            ? "APPROVE GATE 1 -> 3D KEYFRAMES"
            : gateModal === "gate_2"
            ? "APPROVE GATE 2 -> PRODUKSI HYBRID"
            : "APPROVE GATE 3 -> EXPORT PACK"
        }
        description={
          gateModal === "gate_1"
            ? "Agent 4A akan membuat Master Style Anchor dan Keyframe 3D Cutaway untuk semua scene. Kamu bisa inspeksi dan regenerasi 1 scene di Gate 2."
            : gateModal === "gate_2"
            ? `Agent 4B & 5 akan memproses ${i2vCount} klip Hero I2V, ${stillCount} scene 2.5D hemat, Voiceover Bahasa Indonesia, dan Compliance Guard.`
            : "Agent 6 akan merakit Export Pack final 1080x1920 beserta Cover 9:16 dan Metadata untuk TikTok, Reels, dan Shorts."
        }
        estimate={
          gateModal === "gate_1"
            ? preFlightCosts.gate1
            : gateModal === "gate_2"
            ? preFlightCosts.gate2
            : gateModal === "gate_3"
            ? preFlightCosts.gate3
            : null
        }
        confirmLabel="KONFIRMASI & JALANKAN AGENT"
        loading={advancingGate}
        onClose={() => setGateModal(null)}
        onConfirm={handleConfirmGate}
      />
    </div>
  );
}

function SceneScriptCard({
  scene,
  isActive,
  isSaving,
  onFocus,
  onSave,
}: {
  scene: DetailedScene;
  isActive: boolean;
  isSaving: boolean;
  onFocus: () => void;
  onSave: (patch: Record<string, unknown>) => Promise<void>;
}) {
  const [displayText, setDisplayText] = useState(scene.displayText);
  const [ttsText, setTtsText] = useState(scene.ttsText);
  const [visualPrompt, setVisualPrompt] = useState(scene.visualPrompt);
  const [durationSec, setDurationSec] = useState(
    Math.round(scene.targetDurationMs / 1000)
  );
  const [motionMode, setMotionMode] = useState(scene.motionMode);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSave = async () => {
    await onSave({
      displayText,
      ttsText,
      visualPrompt,
      targetDurationMs: durationSec * 1000,
      motionMode,
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <div
      className={`slush-card p-5 space-y-4 ${
        isActive ? "bg-sky-wash/45" : "bg-paper-white"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onFocus}
          className="text-left font-bold text-[15px] hover:underline"
        >
          Scene #{scene.sceneOrder}: {scene.title}
        </button>
        <div className="flex items-center gap-1.5">
          <span className="slush-pill bg-sunburst px-2.5 py-0.5 font-pill-label text-[10px]">
            {scene.beatType}
          </span>
          <span className="slush-pill bg-paper-white px-2.5 py-0.5 font-pill-label text-[10px] tabular-nums-strict">
            {durationSec} DTK
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor={`display-${scene.id}`}
            className="block font-pill-label text-[10px] mb-1"
          >
            DISPLAY TEXT (SUBTITLE LAYAR)
          </label>
          <textarea
            id={`display-${scene.id}`}
            rows={3}
            value={displayText}
            onFocus={onFocus}
            onChange={(e) => setDisplayText(e.target.value)}
            className="w-full p-3 bg-paper-white border border-carbon rounded-[16px] text-[13px]"
          />
        </div>
        <div>
          <label
            htmlFor={`tts-${scene.id}`}
            className="block font-pill-label text-[10px] mb-1"
          >
            TTS FONETIK (LAFAL VOICEOVER INDONESIA)
          </label>
          <textarea
            id={`tts-${scene.id}`}
            rows={3}
            value={ttsText}
            onFocus={onFocus}
            onChange={(e) => setTtsText(e.target.value)}
            className="w-full p-3 bg-paper-white border border-carbon rounded-[16px] text-[13px]"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor={`vprompt-${scene.id}`}
          className="block font-pill-label text-[10px] mb-1"
        >
          PROMPT 3D CUTAWAY (ZERO TEXT DI DALAM GAMBAR)
        </label>
        <input
          id={`vprompt-${scene.id}`}
          type="text"
          value={visualPrompt}
          onFocus={onFocus}
          onChange={(e) => setVisualPrompt(e.target.value)}
          className="w-full min-h-[42px] px-3.5 bg-paper-white border border-carbon rounded-[16px] text-[12px]"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-[12px] font-bold">
            <span>Durasi (dtk):</span>
            <input
              type="number"
              min={3}
              max={15}
              value={durationSec}
              onChange={(e) => setDurationSec(Number(e.target.value) || 6)}
              className="w-16 min-h-[38px] px-2.5 bg-paper-white border border-carbon rounded-[16px] tabular-nums-strict"
            />
          </label>

          <label className="inline-flex items-center gap-2 text-[12px] font-bold">
            <span>Mode Gerak:</span>
            <select
              value={motionMode}
              onChange={(e) => setMotionMode(e.target.value)}
              className="min-h-[38px] px-3 bg-paper-white border border-carbon rounded-[16px] text-[12px]"
            >
              <option value="i2v">I2V Hero (AI Video)</option>
              <option value="still_25d">2.5D Still (Hemat $0)</option>
            </select>
          </label>
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving}
          className="slush-cta-black min-h-[42px] px-4 font-pill-label text-[11px]"
        >
          {isSaving
            ? "MENYIMPAN..."
            : savedNotice
            ? "TERSIMPAN"
            : "SIMPAN SCENE"}
        </button>
      </div>
    </div>
  );
}

function CalloutAndMetadataPanel({
  scene,
  exportMetadata,
  onUpdateCallouts,
  onUpdateMetadata,
}: {
  scene: DetailedScene;
  exportMetadata: ExportMetadata;
  onUpdateCallouts: (callouts: CalloutPin[]) => Promise<void>;
  onUpdateMetadata: (meta: ExportMetadata) => Promise<void>;
}) {
  const firstPin: CalloutPin = scene.callouts[0] || {
    id: `c-${scene.id}`,
    label: scene.title.toUpperCase().slice(0, 22),
    sublabel: "KOMPONEN 3D",
    x: 56,
    y: 48,
    anchor: "top-right",
    appearAtMs: 1000,
  };

  const [label, setLabel] = useState(firstPin.label);
  const [sublabel, setSublabel] = useState(firstPin.sublabel || "");
  const [x, setX] = useState(firstPin.x);
  const [y, setY] = useState(firstPin.y);
  const [tiktokCaption, setTiktokCaption] = useState(
    exportMetadata.tiktokCaption || ""
  );
  const [shortsTitle, setShortsTitle] = useState(
    exportMetadata.shortsTitle || ""
  );
  const [saving, setSaving] = useState(false);

  const savePin = async () => {
    setSaving(true);
    try {
      const updated = [...scene.callouts];
      const nextPin: CalloutPin = {
        ...firstPin,
        label: label.trim() || "KOMPONEN",
        sublabel: sublabel.trim(),
        x,
        y,
      };
      if (updated.length === 0) updated.push(nextPin);
      else updated[0] = nextPin;
      await onUpdateCallouts(updated);
    } finally {
      setSaving(false);
    }
  };

  const saveMeta = async () => {
    setSaving(true);
    try {
      await onUpdateMetadata({
        ...exportMetadata,
        tiktokCaption,
        shortsTitle,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="slush-card p-5 space-y-4">
        <div>
          <p className="font-pill-label text-[11px] mb-1">
            PROGRAMMATIC 3D CALLOUT · SCENE #{scene.sceneOrder}
          </p>
          <p className="text-[13px] text-carbon/80">
            Atur label dan koordinat panah komponen via slider di bawah (keyboard friendly) atau klik tombol &quot;Geser Pin Callout&quot; di preview kanan.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="callout-label-input"
              className="block font-pill-label text-[10px] mb-1"
            >
              LABEL KOMPONEN
            </label>
            <input
              id="callout-label-input"
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="w-full min-h-[42px] px-3.5 bg-paper-white border border-carbon rounded-[16px] text-[13px] font-bold"
            />
          </div>
          <div>
            <label
              htmlFor="callout-sublabel-input"
              className="block font-pill-label text-[10px] mb-1"
            >
              SUBLABEL / ANGKA SKALA
            </label>
            <input
              id="callout-sublabel-input"
              type="text"
              value={sublabel}
              onChange={(e) => setSublabel(e.target.value)}
              className="w-full min-h-[42px] px-3.5 bg-paper-white border border-carbon rounded-[16px] text-[13px]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block text-[12px] font-bold tabular-nums-strict">
            Posisi Horizontal (X: {x}%)
            <input
              type="range"
              min={12}
              max={85}
              value={x}
              onChange={(e) => setX(Number(e.target.value))}
              className="w-full mt-1 accent-carbon"
            />
          </label>
          <label className="block text-[12px] font-bold tabular-nums-strict">
            Posisi Vertikal (Y: {y}%)
            <input
              type="range"
              min={15}
              max={74}
              value={y}
              onChange={(e) => setY(Number(e.target.value))}
              className="w-full mt-1 accent-carbon"
            />
          </label>
        </div>

        <button
          type="button"
          onClick={savePin}
          disabled={saving}
          className="slush-cta-black min-h-[42px] px-5 font-pill-label text-[11px]"
        >
          {saving ? "MENYIMPAN..." : "SIMPAN CALLOUT SCENE"}
        </button>
      </div>

      <div className="slush-card p-5 space-y-4">
        <p className="font-pill-label text-[11px]">
          METADATA CAPTION & JUDUL MULTI-PLATFORM
        </p>
        <div>
          <label
            htmlFor="meta-tiktok-caption"
            className="block font-pill-label text-[10px] mb-1"
          >
            CAPTION TIKTOK
          </label>
          <textarea
            id="meta-tiktok-caption"
            rows={2}
            value={tiktokCaption}
            onChange={(e) => setTiktokCaption(e.target.value)}
            className="w-full p-3 bg-paper-white border border-carbon rounded-[16px] text-[13px]"
          />
        </div>
        <div>
          <label
            htmlFor="meta-shorts-title"
            className="block font-pill-label text-[10px] mb-1"
          >
            JUDUL YOUTUBE SHORTS
          </label>
          <input
            id="meta-shorts-title"
            type="text"
            value={shortsTitle}
            onChange={(e) => setShortsTitle(e.target.value)}
            className="w-full min-h-[42px] px-3.5 bg-paper-white border border-carbon rounded-[16px] text-[13px]"
          />
        </div>
        <button
          type="button"
          onClick={saveMeta}
          disabled={saving}
          className="slush-cta-ghost min-h-[42px] px-5 font-pill-label text-[11px]"
        >
          PERBARUI METADATA EXPORT
        </button>
      </div>
    </div>
  );
}
