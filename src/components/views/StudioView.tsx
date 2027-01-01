"use client";

import Image from "next/image";
import { ProductionPanel } from "../ProductionPanel";
import { ResearchPanel } from "../ResearchPanel";
import { reviewIsCurrent } from "@/lib/review";
import type { ResearchResult } from "@/types/studio";

import { useDraft, usePendingDrafts } from "../EditorDrafts";
import React, { useMemo, useState } from "react";
import {
  IconCopy,
  IconDownload,
  IconRefresh,
  IconShield,
} from "../SlushArtwork";
import {
  VerticalPreviewPlayer,
  type PreviewSceneItem,
} from "../VerticalPreviewPlayer";
import { PreFlightCostModal } from "../PreFlightCostModal";
import { downloadDataFile } from "@/lib/client-assets";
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
    revision: string;
    mediaRevision: string;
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
    hasVoiceover: boolean;
    coverUrl: string | null;
    hasFinalExport: boolean;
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
    cameraRules: string;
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
  canResearch: boolean;
  onSignIn: () => void;
  onOpenSettings: () => void;
  onReopenResearch: () => Promise<void>;
  onSaveResearch: (result: ResearchResult | null, approvals: boolean[]) => Promise<void>;
  bundle: ProjectDetailBundle | null;
  allProjects: Array<{ id: string; title: string; currentStage: ProjectStage }>;
  onSwitchProject: (projectId: string) => void;
  onOpenQueue: () => void;
  onUpdateScene: (sceneId: string, patch: Record<string, unknown>) => Promise<void>;
  onRegenerateScene: (sceneId: string, visualPrompt: string) => Promise<void>;
  onUpdateProject: (patch: Record<string, unknown>) => Promise<void>;
  onAdvanceGate: (gate: "gate_1" | "gate_2" | "gate_3") => Promise<void>;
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
  canResearch,
  onSignIn,
  onOpenSettings,
  onReopenResearch,
  onSaveResearch,
  bundle,
  allProjects,
  onSwitchProject,
  onOpenQueue,
  onUpdateScene,
  onRegenerateScene,
  onUpdateProject,
  onAdvanceGate,
}: StudioViewProps) {
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>(() => {
    switch (bundle?.project.currentStage) {
      case "gate_1": return bundle?.knowledgePack?.research ? "script" : "research";
      case "script": return "script";
      case "gate_2": case "keyframe": return "keyframes";
      case "gate_3": case "done": return "callouts";
      default: return "research";
    }
  });
  const [activeSceneId, setActiveSceneId] = useState<string | null>(null);
  const [savingSceneId, setSavingSceneId] = useState<string | null>(null);
  const [regenSceneId, setRegenSceneId] = useState<string | null>(null);
  const [reviewRevision, setReviewRevision] = useState("");
  const [gateModal, setGateModal] = useState<"gate_1" | "gate_2" | "gate_3" | null>(
    null
  );
  const [advancingGate, setAdvancingGate] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const pendingDrafts = usePendingDrafts(bundle?.project.id ?? "");
  const selectedScene = useMemo(() => {
    if (!bundle || bundle.scenes.length === 0) return null;
    return (
      bundle.scenes.find((s) => s.id === activeSceneId) || bundle.scenes[0]
    );
  }, [bundle, activeSceneId]);

  if (!bundle) {
    return (
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-24 flex justify-center">
        <div className="aw-card p-8 max-w-lg text-center">
          <p className="text-[22px] font-semibold text-obsidian">
            Pilih proyek terlebih dahulu
          </p>
          <p className="text-[14px] mt-2 text-steel">
            Belum ada proyek yang dipilih. Buka Antrean untuk memilih atau membuat topik baru.
          </p>
          <button
            type="button"
            onClick={onOpenQueue}
            className="aw-btn-primary min-h-[44px] px-6 mt-5"
          >
            Buka Antrean
          </button>
        </div>
      </div>
    );
  }

  const { project, knowledgePack, scenes, compliance, jobs, preFlightCosts } =
    bundle;
  const stageIdx = getStageIndex(project.currentStage);
  const i2vCount = scenes.filter((s) => s.motionMode === "i2v").length;
  const stillCount = scenes.filter((s) => s.motionMode === "still_25d").length;
  const pending = scenes.filter(s => s.approvalStatus !== "approved").length;
  const openReview = (gate: NonNullable<typeof gateModal>) => {
    setReviewRevision(project.revision);
    setGateModal(gate);
  };
  const research = knowledgePack?.research;
  const needsReview = research && !reviewIsCurrent(research, scenes);
  const canProduce = project.currentStage === "done" && project.hasFinalExport &&
    canResearch && scenes.length > 0 && !pendingDrafts && !needsReview && !pending;
  const blocked = needsReview ? "Periksa kembali naskah yang berubah di tab Riset."
    : reviewRevision !== project.revision
    ? "Proyek atau tarif berubah. Tutup dan tinjau ulang sebelum konfirmasi."
    : pendingDrafts ? "Simpan atau buang semua draf sebelum melanjutkan."
    : (gateModal === "gate_2" || gateModal === "gate_3") && pending
      ? `Masih ada ${pending} scene yang belum disetujui. Tinjau di tab Keyframes 3D.`
      : undefined;
  const over60s = project.targetDurationSec > 60;

  const handleUpdateScene = async (
    sceneId: string,
    patch: Record<string, unknown>
  ) => {
    setActionError(null);
    setSavingSceneId(sceneId);
    try {
      await onUpdateScene(sceneId, patch);
      return true;
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Gagal menyimpan scene."
      );
      return false;
    } finally {
      setSavingSceneId(null);
    }
  };

  const handleRegenerateScene = async (
    sceneId: string,
    visualPrompt: string
  ) => {
    setActionError(null);
    setRegenSceneId(sceneId);
    try {
      await onRegenerateScene(sceneId, visualPrompt);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Gagal regenerasi scene."
      );
    } finally {
      setRegenSceneId(null);
    }
  };

  const handleUpdateProject = async (patch: Record<string, unknown>) => {
    setActionError(null);
    try {
      await onUpdateProject(patch);
      return true;
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Gagal memperbarui proyek."
      );
      return false;
    }
  };

  const handleConfirmGate = async () => {
    if (!gateModal || blocked) return;
    setActionError(null);
    setAdvancingGate(true);
    try {
      await onAdvanceGate(gateModal);
      if (gateModal === "gate_1") setWorkspaceTab("keyframes");
      if (gateModal === "gate_2") setWorkspaceTab("callouts");
      setGateModal(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Gagal memproses gate."
      );
      setGateModal(null);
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

  const handleDownloadExportPack = () => {
    const manifest = {
      schemaVersion: "drimit-storyboard/1.0",
      simulation: true,
      research: research && {
        model: research.model, generatedAt: research.generatedAt, reviewedAt: research.reviewedAt,
        references: research.sources.map(({ title, url }) => ({ title, url })),
        claims: research.scenes.map(({ claim, evidence, source }, i) => ({ scene: i + 1, claim, evidence, source })),
      },
      editorialReviewRequired: true,
      exportedAt: new Date().toISOString(),
      project: {
        id: project.id,
        title: project.title,
        formatType: project.formatType,
        resolution: "1080x1920",
        fps: 30,
        durationSec: project.targetDurationSec,
      },
      safeZone: { topPx: 180, bottomPx: 420, rightPx: 160, leftPx: 60 },
      disclaimer: compliance?.requiresEduDisclaimer,
      metadata: project.exportMetadata,
      scenes: scenes.map((s) => ({
        order: s.sceneOrder,
        beat: s.beatType,
        durationMs: s.targetDurationMs,
        motionMode: s.motionMode,
        cameraMotion: s.cameraMotion,
        displayText: s.displayText,
        ttsText: s.ttsText,
        callouts: s.callouts,
        sfxCuePrompt: s.sfxCuePrompt,
      })),
    };
    downloadDataFile(
      `drimit-storyboard-${project.id}.json`,
      JSON.stringify(manifest, null, 2),
      "application/json"
    );
  };

  const nextGateButton = (() => {
    if (project.currentStage === "gate_1" || project.currentStage === "script") {
      return {
        gate: "gate_1" as const,
        label: "Gate 1 · Buat ilustrasi",
      };
    }
    if (project.currentStage === "gate_2" || project.currentStage === "keyframe") {
      return {
        gate: "gate_2" as const,
        label: "Gate 2 · Siapkan preview",
      };
    }
    if (project.currentStage === "gate_3" || project.currentStage === "assembly") {
      return {
        gate: "gate_3" as const,
        label: "Gate 3 · Finalisasi storyboard",
      };
    }
    return null;
  })();

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-10">
      {/* Studio Project Header Card */}
      <section className="aw-card p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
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
              className="aw-input min-h-[40px] px-3.5 text-[13px] font-medium max-w-[280px] sm:max-w-[380px]"
            >
              {allProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>

            <span className="aw-badge-ember">
              {STAGE_LABELS[project.currentStage]}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[12px] tabular-nums-strict">
            <span className={over60s ? "aw-badge-ember" : "aw-badge-paper"}>
              Durasi {project.targetDurationSec} / 60 dtk
            </span>
            <span className="aw-badge-paper">
              Hybrid {i2vCount} I2V + {stillCount} 2.5D
            </span>
            <span className="aw-badge-paper">
              Estimasi ${project.estimatedCostUsd.toFixed(2)}
            </span>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="space-y-1.5 max-w-2xl">
            <h1 className="text-[28px] sm:text-[36px] font-semibold leading-[1.2] tracking-[-0.02em] text-obsidian">
              {project.title}
            </h1>
            {bundle.styleBible && (
              <p className="text-[14px] text-steel">
                {research ? "Naskah Gemini · Visual simulasi" : "Simulasi"} · {bundle.styleBible.name} · Format 9:16 (TikTok, Reels, Shorts)
              </p>
            )}
          </div>

          <div className="shrink-0">
            {nextGateButton ? (
              <button
                type="button"
                onClick={() => openReview(nextGateButton.gate)}
                className="aw-btn-primary min-h-[46px] px-6"
              >
                {nextGateButton.label}
              </button>
            ) : (
              <span className="aw-badge-ember inline-flex items-center px-4 py-2.5 text-[13px]">
                {project.hasFinalExport ? "Storyboard selesai" : "Menunggu tinjauan"}
              </span>
            )}
          </div>
        </div>

        {canProduce && (
          <a className="aw-btn-primary px-5 min-h-11" href="#production">Buka produksi MP4</a>
        )}
        {/* 6-Agent Monochrome Progress Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-2 border-t border-cloud">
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
                className={`rounded-[16px] px-3.5 py-2.5 border transition-colors ${
                  isCurrent
                    ? "bg-obsidian text-snow border-obsidian"
                    : isCompleted
                    ? "bg-paper text-obsidian border-cloud"
                    : "bg-subtle text-steel border-cloud"
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[11px]">
                  <span className="tabular-nums-strict font-medium">
                    {ag.code} · {ag.shortName}
                  </span>
                  {isCurrent && (
                    <span className="w-2 h-2 rounded-full bg-ember shrink-0" />
                  )}
                </div>
                <p
                  className={`text-[12px] font-medium mt-1 ${
                    isCurrent ? "text-mist" : "text-steel"
                  }`}
                >
                  {isCurrent ? "Aktif" : isCompleted ? "Selesai" : "Menunggu"}
                </p>
              </div>
            );
          })}
        </div>

        {needsReview && <p role="alert" className="text-sm font-medium">
          Naskah berubah setelah pemeriksaan. <button type="button" className="underline" onClick={()=>setWorkspaceTab("research")}>Tinjau kembali sumber</button>
        </p>}
        {pendingDrafts > 0 && <p role="status" className="text-sm font-medium">
          {pendingDrafts} draf belum tersimpan. Periksa tab Script dan Callout sebelum melanjutkan.
        </p>}
        {over60s && (
          <div
            role="alert"
            className="bg-graphite text-snow rounded-[14px] px-4 py-3 text-[13px]"
          >
            Peringatan durasi: Total {project.targetDurationSec} detik melebihi batas ideal 60 detik Shorts/Reels. Sesuaikan durasi di tab Script & Dual-TTS.
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            className="fixed bottom-4 inset-x-4 mx-auto max-w-xl z-50 bg-graphite text-snow rounded-[14px] px-4 py-3 text-[13px] flex justify-between gap-3"
          >
            {actionError}
            <button type="button" className="underline" onClick={() => setActionError(null)}>Tutup</button>
          </div>
        )}
      </section>

      {/* Main Split Workspace */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 xl:col-span-8 space-y-5 min-w-0">
          <div
            role="tablist"
            aria-label="Panel kerja Studio"
            className="bg-snow border border-cloud rounded-[20px] p-1.5 flex flex-wrap gap-1"
          >
            {[
              { id: "research" as const, label: "1. Riset" },
              { id: "script" as const, label: "2. Script & Dual-TTS" },
              { id: "keyframes" as const, label: "3. Keyframes 3D" },
              { id: "callouts" as const, label: "4. Callout & Caption" },
            ].map((tab) => {
              const active = workspaceTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setWorkspaceTab(tab.id)}
                  className={`flex-1 min-w-[120px] min-h-[42px] px-3.5 rounded-[14px] text-[13px] font-medium transition-colors ${
                    active
                      ? "bg-obsidian text-snow"
                      : "bg-transparent text-steel hover:text-obsidian hover:bg-subtle"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* TAB 1: RESEARCH */}
          <div hidden={workspaceTab !== "research"}>
            <ResearchPanel projectId={project.id} topic={project.title}
              revision={project.revision} saved={research} scripts={scenes}
              canResearch={canResearch} onSignIn={onSignIn} onOpenSettings={onOpenSettings}
              onReopen={canResearch && ["gate_2", "gate_3", "done"].includes(project.currentStage) ? onReopenResearch : undefined}
              canEdit={canResearch && project.currentStage === "gate_1"}
              editorDirty={pendingDrafts > 0} onSave={onSaveResearch}/>
          </div>
          {workspaceTab === "research" && !research && (
            <div className="space-y-5">
              {!knowledgePack ? (
                <div className="aw-card p-7">
                  <p className="text-[15px] font-medium text-obsidian">
                    Knowledge Pack belum tersedia.
                  </p>
                </div>
              ) : (
                <>
                  <div className="aw-card p-7 space-y-2">
                    <span className="aw-badge-paper inline-block">
                      Draf simulasi · Periksa fakta dan sumber
                    </span>
                    <p className="text-[15px] leading-[1.6] text-graphite pt-1">
                      {knowledgePack.summaryId}
                    </p>
                    <p className="text-sm text-steel">
                      {knowledgePack.sources.length ? "Referensi contoh (belum diperiksa): " + knowledgePack.sources.join(" · ") : "Belum ada sumber. Lengkapi riset sebelum publikasi."}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="aw-card p-7 space-y-4">
                      <h2 className="text-[16px] font-semibold text-obsidian">
                        Komponen & material penampang
                      </h2>
                      <ul className="space-y-3">
                        {knowledgePack.components.map((comp, i) => (
                          <li
                            key={i}
                            className="aw-subtle-panel p-3.5 flex items-start gap-3"
                          >
                            <span
                              style={{ backgroundColor: comp.cutawayColor }}
                              className="w-4 h-4 rounded-full border border-mist shrink-0 mt-1"
                              aria-hidden="true"
                            />
                            <div>
                              <p className="text-[14px] font-semibold text-obsidian">
                                {comp.name}
                              </p>
                              <p className="text-[13px] text-steel mt-0.5">
                                {comp.function}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="aw-card p-7 space-y-4">
                      <h2 className="text-[16px] font-semibold text-obsidian">
                        Urutan mekanisme kausal
                      </h2>
                      <ol className="space-y-3">
                        {knowledgePack.mechanismSteps.map((st) => (
                          <li key={st.step} className="aw-subtle-panel p-3.5">
                            <p className="text-[14px] font-semibold text-obsidian">
                              {st.step}. {st.title}
                            </p>
                            <p className="text-[13px] text-steel mt-0.5">
                              {st.explanation}
                            </p>
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="aw-card p-7 space-y-3">
                      <h2 className="text-[16px] font-semibold text-obsidian">
                        Kamus fonetik TTS Indonesia
                      </h2>
                      <ul className="divide-y divide-cloud">
                        {knowledgePack.glossary.map((g, i) => (
                          <li
                            key={i}
                            className="py-2.5 flex items-start justify-between gap-2 text-[13px]"
                          >
                            <div>
                              <p className="font-semibold text-obsidian">
                                {g.term}
                              </p>
                              <p className="text-[12px] text-steel">
                                {g.meaning}
                              </p>
                            </div>
                            <span className="aw-badge-filled shrink-0">
                              {g.phoneticId}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="aw-card p-7 space-y-3">
                      <h2 className="text-[16px] font-semibold text-obsidian">
                        Contoh analogi dan klaim · belum diverifikasi
                      </h2>
                      <ul className="space-y-2 text-[13px] text-graphite list-disc pl-5">
                        {knowledgePack.scaleAnalogies.map((a, i) => (
                          <li
                            key={`an-${i}`}
                            className="font-medium text-obsidian"
                          >
                            {a}
                          </li>
                        ))}
                        {knowledgePack.verifiedFacts.map((f, i) => (
                          <li key={`vf-${i}`} className="text-steel">
                            {f}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 2: SCRIPT & DUAL-TTS */}
          {workspaceTab === "script" && (
            <div className="space-y-5">
              {!research && bundle.topic && bundle.topic.hookOptions.length > 0 && (
                <div className="aw-card p-6 space-y-3">
                  <p className="text-[14px] font-semibold text-obsidian">
                    Pilih hook untuk mengganti teks pembuka dan TTS
                  </p>
                  <div className="space-y-2">
                    {bundle.topic.hookOptions.map((hook, idx) => {
                      const isSelected = project.selectedHook === hook;
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={isSelected || pendingDrafts > 0}
                          onClick={() => {
                            if (window.confirm("Ganti teks layar dan narasi pembuka? Persetujuan kembali ke Gate 1.")) {
                              void handleUpdateProject({ selectedHook: hook });
                            }
                          }}
                          className={`w-full text-left rounded-[14px] px-4 py-3 text-[13px] transition-colors border ${
                            isSelected
                              ? "bg-obsidian text-snow border-obsidian font-medium"
                              : "bg-subtle text-graphite border-cloud hover:border-mist"
                          }`}
                        >
                          {hook}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {scenes.map((sc) => (
                <SceneScriptCard
                  key={sc.id}
                  projectId={project.id}
                  scene={sc}
                  isActive={selectedScene?.id === sc.id}
                  isSaving={savingSceneId === sc.id}
                  onFocus={() => setActiveSceneId(sc.id)}
                  onSave={(patch) => handleUpdateScene(sc.id, patch)}
                />
              ))}
            </div>
          )}

          {/* TAB 3: 3D KEYFRAMES */}
          {workspaceTab === "keyframes" && (
            <div className="space-y-5">
              <div className="aw-card p-6 flex flex-col sm:flex-row items-start sm:items-center gap-5">
                {project.masterAnchorUrl ? (
                  <Image unoptimized
                    src={project.masterAnchorUrl}
                    alt="Master Style Anchor 3D Cutaway"
                    width={76}
                    height={136}
                    className="w-[76px] h-[136px] object-cover rounded-[16px] border border-cloud bg-subtle shrink-0"
                  />
                ) : (
                  <div className="w-[76px] h-[136px] rounded-[16px] border border-cloud bg-subtle flex items-center justify-center text-center p-2 text-[11px] text-steel shrink-0">
                    Menunggu Gate 1
                  </div>
                )}
                <div className="space-y-1.5">
                  <span className="aw-badge-ember inline-block">
                    Master Style Anchor
                  </span>
                  <h2 className="text-[17px] font-semibold text-obsidian">
                    Referensi konsistensi 3D cutaway & kontrol Hybrid Motion
                  </h2>
                  <p className="text-[13px] text-steel">
                    {pending} dari {scenes.length} scene menunggu persetujuan. Regenerasi atau perubahan gerak membutuhkan tinjauan ulang.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {scenes.map((sc) => {
                  const isSelected = selectedScene?.id === sc.id;
                  const isRegening = regenSceneId === sc.id;
                  return (
                    <article
                      key={sc.id}
                      className={`aw-panel p-5 flex flex-col justify-between gap-4 transition-colors ${
                        isSelected ? "border-obsidian" : "border-cloud"
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveSceneId(sc.id)}
                            className="text-left text-[14px] font-semibold text-obsidian hover:underline"
                          >
                            Scene #{sc.sceneOrder}: {sc.title}
                          </button>
                          <span
                            className={`shrink-0 ${
                              sc.motionMode === "i2v"
                                ? "aw-badge-ember"
                                : "aw-badge-paper"
                            }`}
                          >
                            {sc.motionMode === "i2v" ? "I2V Hero" : "2.5D Hemat"}
                          </span>
                        </div>

                        <div className="flex gap-3.5 items-start">
                          <button
                            type="button"
                            onClick={() => setActiveSceneId(sc.id)}
                            aria-label={`Pratinjau Scene ${sc.sceneOrder} di player 9:16`}
                            className="w-[88px] aspect-[9/16] rounded-[16px] border border-cloud overflow-hidden bg-subtle shrink-0"
                          >
                            {sc.keyframeUrl ? (
                              <Image unoptimized
                                src={sc.keyframeUrl}
                                alt={`Keyframe Scene ${sc.sceneOrder}`}
                                width={108}
                                height={192}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="text-[11px] text-steel p-2 block">
                                Belum ada gambar
                              </span>
                            )}
                          </button>

                          <div className="flex-1 min-w-0 space-y-2.5">
                            <p className="text-[13px] text-steel leading-snug line-clamp-3">
                              {sc.displayText}
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateScene(sc.id, {
                                    motionMode:
                                      sc.motionMode === "i2v"
                                        ? "still_25d"
                                        : "i2v",
                                  })
                                }
                                disabled={savingSceneId === sc.id}
                                className="aw-btn-neutral min-h-[34px] px-3 text-[12px]"
                              >
                                Ubah ke{" "}
                                {sc.motionMode === "i2v" ? "2.5D" : "I2V"}
                              </button>

                              {sc.keyframeVersions.length > 1 && (
                                <select
                                  aria-label={`Pilih versi keyframe Scene ${sc.sceneOrder}`}
                                  value={sc.activeKeyframeVersionId || ""}
                                  onChange={(e) =>
                                    handleUpdateScene(sc.id, {
                                      activeKeyframeVersionId: e.target.value,
                                    })
                                  }
                                  className="aw-input min-h-[34px] px-2.5 text-[12px]"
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

                      <div className="flex items-center justify-between gap-2 pt-3 border-t border-cloud">
                        <button
                          type="button"
                          onClick={() =>
                            handleRegenerateScene(sc.id, sc.visualPrompt)
                          }
                          disabled={isRegening || !project.masterAnchorUrl}
                          className="aw-btn-neutral min-h-[38px] px-3 text-[12px] inline-flex items-center gap-1.5"
                        >
                          <IconRefresh className="w-3.5 h-3.5" />
                          <span>
                            {isRegening ? "Regenerasi..." : "Regenerasi scene"}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={project.currentStage === "gate_1" || savingSceneId === sc.id}
                          onClick={() =>
                            handleUpdateScene(sc.id, {
                              approvalStatus:
                                sc.approvalStatus === "approved"
                                  ? "pending"
                                  : "approved",
                            })
                          }
                          className={`min-h-[38px] px-3.5 rounded-[12px] text-[12px] font-medium transition-colors ${
                            sc.approvalStatus === "approved"
                              ? "bg-obsidian text-snow"
                              : "bg-subtle text-graphite border border-cloud hover:bg-paper"
                          }`}
                        >
                          {sc.approvalStatus === "approved"
                            ? "Disetujui"
                            : "Setujui"}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: CALLOUTS & METADATA */}
          {workspaceTab === "callouts" && selectedScene && (
            <CalloutAndMetadataPanel
              projectId={project.id}
              key={selectedScene.id}
              scene={selectedScene}
              exportMetadata={project.exportMetadata}
              onUpdateCallouts={(callouts) =>
                handleUpdateScene(selectedScene.id, { callouts })
              }
              onUpdateMetadata={(meta) =>
                handleUpdateProject({ exportMetadata: meta })
              }
            />
          )}
        </div>

        {/* Right Sticky 9:16 Preview Player */}
        <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-[96px]">
          <VerticalPreviewPlayer
            scenes={scenes}
            activeSceneId={selectedScene?.id || null}
            onSelectScene={setActiveSceneId}
            requiresEduDisclaimer={Boolean(compliance?.requiresEduDisclaimer)}
            onUpdateSceneCallouts={async (sceneId, callouts) => { await handleUpdateScene(sceneId, { callouts }); }}
          />
        </div>
      </section>

      {canProduce && (
        <ProductionPanel key={project.id + project.mediaRevision} bundle={bundle} />
      )}

      {/* Bottom Operations Deck */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Card 1: Agent Activity Log */}
        <div className="lg:col-span-4 aw-card p-7 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="text-[16px] font-semibold text-obsidian">
                Log simulasi
              </h2>
              <span className="aw-badge-paper tabular-nums-strict">
                {jobs.length} job
              </span>
            </div>

            <ul className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
              {jobs.map((job) => (
                <li
                  key={job.id}
                  className="border border-cloud rounded-[14px] p-3 text-[12px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-obsidian">
                      {job.agentRole} · {job.jobType}
                    </span>
                    <span
                      className={
                        job.status === "succeeded"
                          ? "aw-badge-paper"
                          : "aw-badge-ember"
                      }
                    >
                      {job.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-steel mt-1 tabular-nums-strict">
                    Simulasi {job.progressPct}% · $0
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Card 2: Compliance & Policy Guard */}
        <div className="lg:col-span-4 aw-card p-7 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[16px] font-semibold text-obsidian inline-flex items-center gap-2">
                <IconShield className="w-4 h-4 text-steel" />
                <span>Pemeriksaan kata</span>
              </h2>
              <span
                className={
                  compliance?.overallRisk === "safe"
                    ? "aw-badge-paper"
                    : "aw-badge-ember"
                }
              >
                {compliance?.overallRisk === "safe" ? "Tanpa tanda" : "Perlu ulasan"}
              </span>
            </div>

            {compliance ? (
              <>
                <div className="space-y-2.5">
                  {compliance.platformScores.map((ps) => (
                    <div key={ps.platform} className="aw-subtle-panel p-3">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[13px] text-obsidian">
                          {ps.label}
                        </span>
                        <span
                          className={
                            ps.risk === "safe"
                              ? "aw-badge-outline bg-snow"
                              : "aw-badge-ember"
                          }
                        >
                          {ps.risk === "safe" ? "Cek manual" : "Hati-hati"}
                        </span>
                      </div>
                      <p className="text-[12px] text-steel mt-1">Tinjau materi dan kebijakan platform sebelum publikasi.</p>
                    </div>
                  ))}
                </div>

                {compliance.flaggedPhrases.length > 0 && (
                  <div className="border border-cloud rounded-[16px] p-3.5 space-y-1.5">
                    <p className="text-[12px] font-semibold text-obsidian">
                      Saran revisi frasa pemicu
                    </p>
                    {compliance.flaggedPhrases.map((fp, i) => (
                      <p key={i} className="text-[12px] text-steel">
                        <strong className="text-obsidian">{fp.original}</strong>{" "}
                        -&gt; {fp.suggestion}
                      </p>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="text-[13px] text-steel">
                Audit otomatis berjalan saat masuk Gate 1 dan diperbarui di Gate 3.
              </p>
            )}
          </div>

          <label className="flex items-center justify-between gap-3 aw-subtle-panel p-3.5">
            <span className="text-[13px] font-medium text-obsidian">
              Badge Simulasi Edukasi Mekanikal
            </span>
            <input
              type="checkbox"
              disabled={compliance?.overallRisk === "caution"}
              checked={Boolean(compliance?.requiresEduDisclaimer)}
              onChange={(e) =>
                handleUpdateProject({
                  requiresEduDisclaimer: e.target.checked,
                })
              }
              className="w-5 h-5 accent-obsidian"
            />
          </label>
        </div>

        {/* Card 3: Dark Export Pack Card */}
        <div className="lg:col-span-4 aw-dark-card p-7 flex flex-col justify-between gap-5">
          <div className="flex gap-4 items-start">
            <div className="w-[82px] aspect-[9/16] bg-snow rounded-[14px] p-1 shrink-0 overflow-hidden">
              {project.coverUrl || project.masterAnchorUrl ? (
                <Image unoptimized
                  src={project.coverUrl || project.masterAnchorUrl || ""}
                  alt="Preview cover 9:16"
                  width={82}
                  height={146}
                  className="w-full h-full object-cover rounded-[10px]"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[10px] text-steel text-center">
                  Cover 9:16
                </div>
              )}
            </div>

            <div className="space-y-2 min-w-0">
              <span className="aw-badge-ember inline-block">Storyboard JSON</span>
              <h2 className="text-[22px] font-semibold leading-[1.2] text-snow">
                Draf publikasi
              </h2>
              <p className="text-[13px] text-mist leading-snug">
                JSON berisi storyboard. Buat video terpisah di panel produksi setelah Gate 3.
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="grid grid-cols-3 gap-2">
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
                className="focus-on-dark min-h-[40px] px-2 rounded-[12px] bg-slate text-snow border border-iron text-[12px] font-medium inline-flex items-center justify-center gap-1 hover:bg-iron"
              >
                <IconCopy className="w-3.5 h-3.5" />
                <span>{copiedKey === "tiktok" ? "Tersalin" : "TikTok"}</span>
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
                className="focus-on-dark min-h-[40px] px-2 rounded-[12px] bg-slate text-snow border border-iron text-[12px] font-medium inline-flex items-center justify-center gap-1 hover:bg-iron"
              >
                <IconCopy className="w-3.5 h-3.5" />
                <span>{copiedKey === "reels" ? "Tersalin" : "Reels"}</span>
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
                className="focus-on-dark min-h-[40px] px-2 rounded-[12px] bg-slate text-snow border border-iron text-[12px] font-medium inline-flex items-center justify-center gap-1 hover:bg-iron"
              >
                <IconCopy className="w-3.5 h-3.5" />
                <span>{copiedKey === "shorts" ? "Tersalin" : "Shorts"}</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {project.hasFinalExport ? (
                <button
                  type="button"
                  disabled={pendingDrafts > 0}
                  onClick={handleDownloadExportPack}
                  className="focus-on-dark flex-1 min-h-[44px] px-4 rounded-[14px] bg-snow text-obsidian font-medium text-[13px] inline-flex items-center justify-center gap-1.5 hover:bg-paper"
                >
                  <IconDownload className="w-4 h-4" />
                  <span>Unduh storyboard JSON</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!nextGateButton}
                  onClick={() =>
                    nextGateButton && openReview(nextGateButton.gate)
                  }
                  className="focus-on-dark flex-1 min-h-[44px] px-4 rounded-[14px] bg-snow text-obsidian font-medium text-[13px] hover:bg-paper"
                >
                  {nextGateButton?.label ?? "Menunggu tinjauan"}
                </button>
              )}

              {project.coverUrl && (
                <a
                  href={project.coverUrl}
                  download={`drimit-cover-${project.id}.svg`}
                  className="focus-on-dark min-h-[44px] px-4 rounded-[14px] bg-slate text-snow border border-iron font-medium text-[13px] inline-flex items-center justify-center hover:bg-iron"
                >
                  Cover
                </a>
              )}
            </div>
          </div>
        </div>
      </section>

      <PreFlightCostModal
        open={gateModal !== null}
        title={
          gateModal === "gate_1"
            ? "Gate 1 · Simulasi ilustrasi"
            : gateModal === "gate_2"
            ? "Gate 2 · Siapkan preview"
            : "Gate 3 · Finalisasi storyboard"
        }
        description={
          gateModal === "gate_1"
            ? "Buat ilustrasi SVG untuk setiap scene. Tinjau dan setujui masing-masing di Gate 2."
            : gateModal === "gate_2"
            ? `Simulasikan ${i2vCount} klip I2V dan ${stillCount} gambar 2.5D. Preview tanpa suara. Tidak ada tagihan.`
            : "Finalisasi storyboard JSON, caption dan sampul SVG. Setelah ini kamu bisa menyiapkan media dan merender MP4."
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
        blocked={blocked}
        confirmLabel="Konfirmasi simulasi"
        loading={advancingGate}
        onClose={() => setGateModal(null)}
        onConfirm={handleConfirmGate}
      />
    </div>
  );
}

function SceneScriptCard({
  projectId,
  scene,
  isActive,
  isSaving,
  onFocus,
  onSave,
}: {
  projectId: string;
  scene: DetailedScene;
  isActive: boolean;
  isSaving: boolean;
  onFocus: () => void;
  onSave: (patch: Record<string, unknown>) => Promise<boolean>;
}) {
  const draft = useDraft(`${projectId}/script/${scene.id}`, {
    displayText: scene.displayText, ttsText: scene.ttsText, visualPrompt: scene.visualPrompt,
    durationSec: scene.targetDurationMs / 1000, motionMode: scene.motionMode,
  });
  const { displayText, ttsText, visualPrompt, durationSec, motionMode } = draft.value;
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSave = async () => {
    setSavedNotice(false);
    const saved = await onSave({
      displayText,
      ttsText,
      visualPrompt,
      targetDurationMs: Math.round(durationSec * 1000),
      motionMode,
    });
    if (!saved) return;
    draft.reset();
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <div
      className={`aw-panel p-6 space-y-4 transition-colors ${
        isActive ? "border-obsidian" : "border-cloud"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onFocus}
          className="text-left text-[15px] font-semibold text-obsidian hover:underline"
        >
          Scene #{scene.sceneOrder}: {scene.title}
        </button>
        <div className="flex items-center gap-1.5">
          <span className="aw-badge-paper">{scene.beatType}</span>
          <span className="aw-badge-outline tabular-nums-strict">
            {durationSec} dtk
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <div>
          <label
            htmlFor={`display-${scene.id}`}
            className="block text-[12px] font-medium text-steel mb-1.5"
          >
            Display text (subtitle layar)
          </label>
          <textarea
            id={`display-${scene.id}`}
            rows={3}
            value={displayText}
            onFocus={onFocus}
            onChange={(e) => draft.update({ displayText: e.target.value })}
            className="aw-input w-full p-3 text-[13px]"
          />
        </div>
        <div>
          <label
            htmlFor={`tts-${scene.id}`}
            className="block text-[12px] font-medium text-steel mb-1.5"
          >
            TTS fonetik (lafal voiceover Indonesia)
          </label>
          <textarea
            id={`tts-${scene.id}`}
            rows={3}
            value={ttsText}
            onFocus={onFocus}
            onChange={(e) => draft.update({ ttsText: e.target.value })}
            className="aw-input w-full p-3 text-[13px]"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor={`vprompt-${scene.id}`}
          className="block text-[12px] font-medium text-steel mb-1.5"
        >
          Prompt 3D cutaway (tanpa teks di dalam gambar)
        </label>
        <input
          id={`vprompt-${scene.id}`}
          type="text"
          value={visualPrompt}
          onFocus={onFocus}
          onChange={(e) => draft.update({ visualPrompt: e.target.value })}
          className="aw-input w-full min-h-[42px] px-3.5 text-[13px]"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-cloud">
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-[13px] text-steel">
            <span>Durasi (dtk)</span>
            <input
              type="number"
              min={3}
              step={0.001}
              max={15}
              value={durationSec}
              onChange={(e) => draft.update({ durationSec: Number(e.target.value) })}
              className="aw-input w-16 min-h-[38px] px-2.5 text-obsidian font-medium tabular-nums-strict"
            />
          </label>

          <label className="inline-flex items-center gap-2 text-[13px] text-steel">
            <span>Gerak</span>
            <select
              value={motionMode}
              onChange={(e) => draft.update({ motionMode: e.target.value })}
              className="aw-input min-h-[38px] px-3 text-[13px] text-obsidian"
            >
              <option value="i2v">I2V Hero (AI Video)</option>
              <option value="still_25d">2.5D Still (Hemat $0)</option>
            </select>
          </label>
        </div>

        {draft.dirty && <button type="button" onClick={draft.reset} className="text-sm underline">
          {draft.conflict ? "Scene berubah. Buang draf dan muat versi terbaru" : "Buang draf"}
        </button>}
        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving || draft.conflict || !draft.dirty || durationSec < 3 || durationSec > 15}
          className="aw-btn-primary min-h-[40px] px-4 text-[13px]"
        >
          {isSaving ? "Menyimpan..." : savedNotice && !draft.dirty ? "Tersimpan" : "Simpan scene"}
        </button>
      </div>
    </div>
  );
}

function CalloutAndMetadataPanel({
  projectId,
  scene,
  exportMetadata,
  onUpdateCallouts,
  onUpdateMetadata,
}: {
  projectId: string;
  scene: DetailedScene;
  exportMetadata: ExportMetadata;
  onUpdateCallouts: (callouts: CalloutPin[]) => Promise<boolean>;
  onUpdateMetadata: (meta: ExportMetadata) => Promise<boolean>;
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

  const pin = useDraft(`${projectId}/pin/${scene.id}`, {
    label: firstPin.label, sublabel: firstPin.sublabel ?? "", x: firstPin.x, y: firstPin.y,
  });
  const { label, sublabel, x, y } = pin.value;
  const metadata = useDraft(`${projectId}/metadata`, {
    tiktokCaption: exportMetadata.tiktokCaption, shortsTitle: exportMetadata.shortsTitle,
  });
  const { tiktokCaption, shortsTitle } = metadata.value;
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
      if (await onUpdateCallouts(updated)) pin.reset();
    } finally {
      setSaving(false);
    }
  };

  const saveMeta = async () => {
    setSaving(true);
    try {
      if (await onUpdateMetadata({
        ...exportMetadata,
        tiktokCaption,
        shortsTitle,
      })) metadata.reset();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="aw-card p-7 space-y-4">
        <div>
          <span className="aw-badge-paper inline-block mb-2">
            Scene #{scene.sceneOrder}
          </span>
          <h2 className="text-[18px] font-semibold text-obsidian">
            Programmatic 3D Callout
          </h2>
          <p className="text-[13px] text-steel mt-1">
            Atur label dan koordinat panah komponen via slider di bawah atau klik tombol &quot;Geser pin&quot; pada preview kanan.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="callout-label-input"
              className="block text-[12px] font-medium text-steel mb-1.5"
            >
              Label komponen
            </label>
            <input
              id="callout-label-input"
              type="text"
              value={label}
              onChange={(e) => pin.update({ label: e.target.value })}
              className="aw-input w-full min-h-[42px] px-3.5 font-medium"
            />
          </div>
          <div>
            <label
              htmlFor="callout-sublabel-input"
              className="block text-[12px] font-medium text-steel mb-1.5"
            >
              Sublabel / angka skala
            </label>
            <input
              id="callout-sublabel-input"
              type="text"
              value={sublabel}
              onChange={(e) => pin.update({ sublabel: e.target.value })}
              className="aw-input w-full min-h-[42px] px-3.5"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block text-[13px] font-medium text-graphite tabular-nums-strict">
            Posisi Horizontal (X: {x}%)
            <input
              type="range"
              min={12}
              max={85}
              value={x}
              onChange={(e) => pin.update({ x: Number(e.target.value) })}
              className="w-full mt-1.5 accent-obsidian"
            />
          </label>
          <label className="block text-[13px] font-medium text-graphite tabular-nums-strict">
            Posisi Vertikal (Y: {y}%)
            <input
              type="range"
              min={15}
              max={74}
              value={y}
              onChange={(e) => pin.update({ y: Number(e.target.value) })}
              className="w-full mt-1.5 accent-obsidian"
            />
          </label>
        </div>

        {pin.dirty && <button type="button" className="text-sm underline" onClick={pin.reset}>
          {pin.conflict ? "Data berubah. Buang draf dan muat versi terbaru" : "Buang draf"}
        </button>}
        <button
          type="button"
          onClick={savePin}
          disabled={saving || pin.conflict || !pin.dirty}
          className="aw-btn-primary min-h-[42px] px-5"
        >
          {saving ? "Menyimpan..." : "Simpan callout scene"}
        </button>
      </div>

      <div className="aw-card p-7 space-y-4">
        <h2 className="text-[18px] font-semibold text-obsidian">
          Metadata caption & judul 3 platform
        </h2>
        <div>
          <label
            htmlFor="meta-tiktok-caption"
            className="block text-[12px] font-medium text-steel mb-1.5"
          >
            Caption TikTok
          </label>
          <textarea
            id="meta-tiktok-caption"
            rows={2}
            value={tiktokCaption}
            onChange={(e) => metadata.update({ tiktokCaption: e.target.value })}
            className="aw-input w-full p-3"
          />
        </div>
        <div>
          <label
            htmlFor="meta-shorts-title"
            className="block text-[12px] font-medium text-steel mb-1.5"
          >
            Judul YouTube Shorts
          </label>
          <input
            id="meta-shorts-title"
            type="text"
            value={shortsTitle}
            onChange={(e) => metadata.update({ shortsTitle: e.target.value })}
            className="aw-input w-full min-h-[42px] px-3.5"
          />
        </div>
        {metadata.dirty && <button type="button" className="text-sm underline" onClick={metadata.reset}>
          {metadata.conflict ? "Data berubah. Buang draf dan muat versi terbaru" : "Buang draf"}
        </button>}
        <button
          type="button"
          onClick={saveMeta}
          disabled={saving || metadata.conflict || !metadata.dirty}
          className="aw-btn-neutral min-h-[42px] px-5"
        >
          Perbarui metadata export
        </button>
      </div>
    </div>
  );
}
