"use client";

import React, { useMemo, useState } from "react";
import {
  CheckStampSticker,
  CutawayCubeSticker,
  SlushRibbon,
} from "../SlushArtwork";
import {
  AGENT_ROSTER,
  CATEGORY_LABELS,
  STAGE_LABELS,
  type ProjectStage,
  type TopicCategory,
} from "@/types/studio";

export interface QueueProjectItem {
  id: string;
  title: string;
  formatType: string;
  currentStage: ProjectStage;
  targetDurationSec: number;
  estimatedCostUsd: number;
  actualCostUsd: number;
  category: TopicCategory;
  sensitivityLevel: string;
  sceneCount: number;
  i2vCount: number;
  anchorUrl: string | null;
  updatedAt: string;
}

export interface QueueTopicItem {
  id: string;
  title: string;
  slug: string;
  category: TopicCategory;
  sensitivityLevel: string;
  hookOptions: string[];
  status: string;
}

interface QueueViewProps {
  projects: QueueProjectItem[];
  topics: QueueTopicItem[];
  isMockMode: boolean;
  scouting: boolean;
  launchingTopicId: string | null;
  onRunScout: () => Promise<void>;
  onOpenProject: (projectId: string) => void;
  onLaunchFromTopic: (topicId: string) => Promise<void>;
  onOpenNewTopic: () => void;
}

function getAgentForStage(stage: ProjectStage) {
  if (stage === "scout") return AGENT_ROSTER[0];
  if (stage === "research") return AGENT_ROSTER[1];
  if (stage === "script" || stage === "gate_1") return AGENT_ROSTER[2];
  if (stage === "keyframe" || stage === "gate_2") return AGENT_ROSTER[3];
  if (stage === "production") return AGENT_ROSTER[4];
  return AGENT_ROSTER[5];
}

export function QueueView({
  projects,
  topics,
  isMockMode,
  scouting,
  launchingTopicId,
  onRunScout,
  onOpenProject,
  onLaunchFromTopic,
  onOpenNewTopic,
}: QueueViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  const filteredTopics = useMemo(() => {
    if (categoryFilter === "all") return topics;
    return topics.filter((t) => t.category === categoryFilter);
  }, [topics, categoryFilter]);

  return (
    <div>
      {/* BAND 1: SKY WASH (#dceeff) — Hero Banner + Slush 3D Ribbon + 6-Agent Roster */}
      <section className="w-full bg-sky-wash border-b border-carbon overflow-hidden">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 relative">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
            <div className="lg:col-span-8 relative z-10">
              <div className="flex flex-wrap items-center gap-2 mb-4">
                <span className="slush-pill bg-paper-white px-3.5 py-1.5 font-pill-label text-[11px]">
                  HOW THE WORLD WORKS · BAHASA INDONESIA
                </span>
                <span className="slush-pill bg-lavender px-3.5 py-1.5 font-pill-label text-[11px]">
                  3D CUTAWAY · SEMI-AUTO
                </span>
              </div>

              <div className="relative">
                <SlushRibbon className="hidden sm:block absolute -top-6 right-0 w-[340px] lg:w-[420px] h-auto pointer-events-none opacity-95 -z-10" />
                <h1 className="font-sculptural text-[clamp(52px,9vw,122px)] text-carbon">
                  ANTREAN PRODUKSI
                </h1>
              </div>

              <p className="text-[16px] sm:text-[18px] text-carbon max-w-2xl mt-4 leading-snug">
                Satu topik riset mekanis melahirkan video 3D cutaway 9:16 untuk TikTok, Instagram Reels, dan YouTube Shorts dengan 6 AI agent dan 3 titik approval.
              </p>

              <div className="flex flex-wrap items-center gap-2.5 mt-6">
                <button
                  type="button"
                  onClick={onOpenNewTopic}
                  className="slush-cta-black min-h-[46px] px-6 font-pill-label text-[12px]"
                >
                  + BUAT PROYEK TOPIK BARU
                </button>
                <button
                  type="button"
                  onClick={onRunScout}
                  disabled={scouting}
                  className="slush-cta-ghost min-h-[46px] px-5 font-pill-label text-[12px]"
                >
                  {scouting
                    ? "SCOUT MENCARI IDE..."
                    : "CARI IDE VIA AGENT 1 (SCOUT)"}
                </button>
              </div>
            </div>

            {/* Right: Decorative Sticker Cluster + Real Studio Count Summary */}
            <div className="lg:col-span-4 flex flex-col gap-3">
              <div className="slush-card p-5 bg-paper-white relative">
                <CutawayCubeSticker className="w-12 h-12 absolute -top-5 -right-3 rotate-6" />
                <p className="font-pill-label text-[11px] text-carbon/75">
                  STATUS STUDIO SAAT INI
                </p>
                <div className="grid grid-cols-2 gap-3 mt-3">
                  <div className="bg-sky-wash border border-carbon rounded-[16px] p-3">
                    <p className="font-sculptural text-[38px] tabular-nums-strict">
                      {projects.length}
                    </p>
                    <p className="font-pill-label text-[10px] mt-1">
                      PROYEK AKTIF
                    </p>
                  </div>
                  <div className="bg-lavender border border-carbon rounded-[16px] p-3">
                    <p className="font-sculptural text-[38px] tabular-nums-strict">
                      {topics.length}
                    </p>
                    <p className="font-pill-label text-[10px] mt-1">
                      BANK TOPIK
                    </p>
                  </div>
                </div>
                <p className="text-[12px] font-bold mt-3 text-carbon">
                  {isMockMode
                    ? "Dry-Run aktif: seluruh pipeline dapat dijalankan penuh dengan biaya $0."
                    : "Mode Live API aktif sesuai konfigurasi BYOK di Settings."}
                </p>
              </div>
            </div>
          </div>

          {/* 6-Agent Sticker Roster Strip */}
          <div className="mt-8 pt-6 border-t border-carbon grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {AGENT_ROSTER.map((ag) => (
              <div
                key={ag.role}
                style={{ backgroundColor: ag.bgHex, color: ag.textHex }}
                className="border border-carbon rounded-[20px] px-3.5 py-3 flex flex-col justify-between"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-pill-label text-[10px]">
                    AGENT {ag.code}
                  </span>
                  <span className="text-[10px] font-bold opacity-85">
                    {ag.stageOwner}
                  </span>
                </div>
                <p className="font-bold text-[14px] leading-tight mt-2">
                  {ag.name}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* BAND 2: PAPER WHITE (#ffffff) — Active Production Projects */}
      <section className="w-full bg-paper-white border-b border-carbon">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
            <div>
              <p className="font-pill-label text-[11px] mb-1">
                LAYER 2 · FORMAT ADAPTER 9:16
              </p>
              <h2 className="font-sculptural text-[42px] sm:text-[54px] text-carbon">
                PROYEK DALAM PIPELINE
              </h2>
            </div>
            <span className="slush-pill bg-soft-mist px-4 py-1.5 font-pill-label text-[11px] tabular-nums-strict">
              {projects.length} PROYEK TERCATAT DI SQLITE
            </span>
          </div>

          {projects.length === 0 ? (
            <div className="slush-card p-8 text-center bg-sky-wash">
              <p className="font-sculptural text-[36px] text-carbon">
                BELUM ADA PROYEK DI ANTREAN
              </p>
              <p className="text-[14px] text-carbon/80 mt-2 max-w-md mx-auto">
                Pilih salah satu topik dari Bank Topik di bawah atau buat topik baru untuk memulai Agent 2 & Agent 3.
              </p>
              <button
                type="button"
                onClick={onOpenNewTopic}
                className="slush-cta-black min-h-[44px] px-6 mt-5 font-pill-label text-[12px]"
              >
                + BUAT PROYEK PERTAMA
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {projects.map((proj) => {
                const agent = getAgentForStage(proj.currentStage);
                const isDone = proj.currentStage === "done";
                return (
                  <article
                    key={proj.id}
                    className="slush-card p-5 flex flex-col justify-between gap-4 bg-paper-white"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <span
                          style={{ backgroundColor: agent.bgHex, color: agent.textHex }}
                          className="slush-pill px-3 py-1 font-pill-label text-[10px]"
                        >
                          {STAGE_LABELS[proj.currentStage]}
                        </span>
                        {isDone ? (
                          <CheckStampSticker className="w-8 h-8 shrink-0" />
                        ) : (
                          <span className="slush-pill bg-paper-white px-2.5 py-1 font-pill-label text-[10px]">
                            9:16
                          </span>
                        )}
                      </div>

                      <div className="flex gap-3.5 items-start">
                        {proj.anchorUrl && (
                          <img
                            src={proj.anchorUrl}
                            alt={`Master anchor ${proj.title}`}
                            width={68}
                            height={120}
                            className="w-[68px] h-[120px] object-cover rounded-[16px] border border-carbon shrink-0 bg-sky-wash"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="font-pill-label text-[10px] text-carbon/70">
                            {CATEGORY_LABELS[proj.category] || proj.category}
                          </p>
                          <h3 className="font-bold text-[17px] leading-snug text-carbon mt-1">
                            {proj.title}
                          </h3>
                          {proj.sensitivityLevel === "high_scrutiny" && (
                            <span className="inline-block mt-2 slush-pill bg-sunburst px-2.5 py-0.5 font-pill-label text-[10px]">
                              PERLU AUDIT COMPLIANCE
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-carbon/20 text-[12px] tabular-nums-strict">
                        <div>
                          <p className="text-carbon/70 text-[11px]">Durasi</p>
                          <p className="font-bold">{proj.targetDurationSec} dtk</p>
                        </div>
                        <div>
                          <p className="text-carbon/70 text-[11px]">Scene / I2V</p>
                          <p className="font-bold">
                            {proj.sceneCount} / {proj.i2vCount}
                          </p>
                        </div>
                        <div>
                          <p className="text-carbon/70 text-[11px]">Est. Live</p>
                          <p className="font-bold">
                            ${proj.estimatedCostUsd.toFixed(2)}
                          </p>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenProject(proj.id)}
                      className="slush-cta-black w-full min-h-[44px] px-4 font-pill-label text-[12px]"
                    >
                      BUKA DI STUDIO
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* BAND 3: CONCRETE GRAY (#cccccc) — Bank Topik How The World Works */}
      <section className="w-full bg-concrete-gray">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
            <div>
              <p className="font-pill-label text-[11px] mb-1">
                AGENT 1 · TOPIC SCOUT BANK
              </p>
              <h2 className="font-sculptural text-[42px] sm:text-[54px] text-carbon">
                BANK TOPIK SIAP PRODUKSI
              </h2>
            </div>

            <div
              className="flex flex-wrap gap-1.5"
              role="group"
              aria-label="Filter kategori bank topik"
            >
              <button
                type="button"
                onClick={() => setCategoryFilter("all")}
                aria-pressed={categoryFilter === "all"}
                className={`slush-pill min-h-[40px] px-3.5 font-pill-label text-[11px] ${
                  categoryFilter === "all"
                    ? "bg-carbon text-paper-white"
                    : "bg-paper-white text-carbon hover:bg-soft-mist"
                }`}
              >
                SEMUA ({topics.length})
              </button>
              {(Object.keys(CATEGORY_LABELS) as TopicCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  aria-pressed={categoryFilter === cat}
                  className={`slush-pill min-h-[40px] px-3.5 font-pill-label text-[11px] ${
                    categoryFilter === cat
                      ? "bg-carbon text-paper-white"
                      : "bg-paper-white text-carbon hover:bg-soft-mist"
                  }`}
                >
                  {CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>
          </div>

          {filteredTopics.length === 0 ? (
            <div className="slush-card p-6 bg-paper-white text-center">
              <p className="font-bold text-[15px]">
                Tidak ada topik pada kategori ini.
              </p>
              <button
                type="button"
                onClick={() => setCategoryFilter("all")}
                className="slush-cta-ghost min-h-[44px] px-4 mt-3 font-pill-label text-[11px]"
              >
                TAMPILKAN SEMUA TOPIK
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredTopics.map((topic) => {
                const isLaunching = launchingTopicId === topic.id;
                return (
                  <div
                    key={topic.id}
                    className="slush-card p-5 bg-paper-white flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="slush-pill bg-electric-blue text-carbon px-2.5 py-0.5 font-pill-label text-[10px]">
                          {CATEGORY_LABELS[topic.category] || topic.category}
                        </span>
                        {topic.sensitivityLevel === "high_scrutiny" ? (
                          <span className="slush-pill bg-ember text-carbon px-2.5 py-0.5 font-pill-label text-[10px]">
                            EDUKASI KETAT (COMPLIANCE)
                          </span>
                        ) : (
                          <span className="slush-pill bg-lavender text-carbon px-2.5 py-0.5 font-pill-label text-[10px]">
                            RISIKO STANDAR
                          </span>
                        )}
                      </div>

                      <h3 className="font-bold text-[16px] leading-snug text-carbon">
                        {topic.title}
                      </h3>

                      {topic.hookOptions[0] && (
                        <p className="text-[13px] text-carbon/80 bg-soft-mist border border-carbon rounded-[16px] p-3">
                          <span className="font-pill-label text-[10px] block mb-1">
                            HOOK 3 DETIK:
                          </span>
                          &ldquo;{topic.hookOptions[0]}&rdquo;
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onLaunchFromTopic(topic.id)}
                      disabled={Boolean(launchingTopicId)}
                      className="slush-cta-ghost w-full min-h-[44px] px-4 font-pill-label text-[11px]"
                    >
                      {isLaunching
                        ? "MENJALANKAN RISET & SCRIPT..."
                        : "MULAI PRODUKSI 9:16"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
