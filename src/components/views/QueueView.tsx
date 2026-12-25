"use client";

import React, { useMemo, useState } from "react";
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
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-16">
      {/* Editorial Split Hero (DESIGN_(3).md) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-end">
        <div className="lg:col-span-8 space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="aw-badge-ember">9:16 3D Cutaway</span>
            <span className="aw-badge-outline bg-snow">
              TikTok · Reels · YouTube Shorts
            </span>
            <span className="aw-badge-outline bg-snow">Bahasa Indonesia</span>
          </div>

          <h1 className="text-[clamp(36px,5.2vw,58px)] font-semibold leading-[1.12] tracking-[-0.02em] text-obsidian">
            Studio multi-agent untuk konten cara kerja dunia.
          </h1>

          <p className="text-[16px] leading-[1.55] text-steel max-w-2xl">
            Satu riset mekanis terstruktur diolah oleh 6 AI agent dengan 3 titik approval untuk menghasilkan video 3D cutaway vertikal yang akurat, hemat kredit, dan siap tayang.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenNewTopic}
              className="aw-btn-primary min-h-[46px] px-6"
            >
              Buat proyek topik baru
            </button>
            <button
              type="button"
              onClick={onRunScout}
              disabled={scouting}
              className="aw-btn-snow min-h-[46px] px-5"
            >
              {scouting
                ? "Agent Scout mencari ide..."
                : "Cari ide via Agent Scout"}
            </button>
          </div>
        </div>

        {/* Clean Awesomic Stats Block (Real SQLite counts) */}
        <div className="lg:col-span-4 aw-card p-7 space-y-5">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-steel">
              Ringkasan studio
            </span>
            <span className="aw-badge-paper">
              {isMockMode ? "Dry-Run $0" : "Live API"}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-[40px] font-semibold leading-[1.1] text-obsidian tabular-nums-strict">
                {projects.length}
              </p>
              <p className="text-[13px] text-steel mt-1">Proyek aktif</p>
            </div>
            <div>
              <p className="text-[40px] font-semibold leading-[1.1] text-obsidian tabular-nums-strict">
                {topics.length}
              </p>
              <p className="text-[13px] text-steel mt-1">Bank topik</p>
            </div>
          </div>
          <p className="text-[13px] text-steel pt-3 border-t border-cloud">
            {isMockMode
              ? "Mode Dry-Run aktif: seluruh alur Gate 1 sampai Export Pack dapat diuji gratis."
              : "Mode Live API aktif sesuai konfigurasi BYOK di halaman Settings."}
          </p>
        </div>
      </section>

      {/* Active Projects Grid (Awesomic 36px Snow Cards) */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[13px] font-medium text-steel">
              Layer 2 · Format Adapter 9:16
            </p>
            <h2 className="text-[32px] sm:text-[38px] font-semibold leading-[1.2] text-obsidian mt-1">
              Proyek dalam pipeline
            </h2>
          </div>
          <span className="aw-badge-outline bg-snow tabular-nums-strict">
            {projects.length} proyek tersimpan
          </span>
        </div>

        {projects.length === 0 ? (
          <div className="aw-card p-10 text-center">
            <p className="text-[22px] font-semibold text-obsidian">
              Belum ada proyek di antrean
            </p>
            <p className="text-[14px] text-steel mt-2 max-w-md mx-auto">
              Pilih topik dari Bank Topik di bawah atau buat topik baru untuk menjalankan Agent 2 & Agent 3.
            </p>
            <button
              type="button"
              onClick={onOpenNewTopic}
              className="aw-btn-primary min-h-[44px] px-6 mt-5"
            >
              Buat proyek pertama
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {projects.map((proj) => {
              const isDone = proj.currentStage === "done";
              return (
                <article
                  key={proj.id}
                  className="aw-card overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    {/* Flush Top Visual Preview Band (Category Card pattern in DESIGN_(3).md) */}
                    <div className="h-[176px] bg-subtle border-b border-cloud px-6 py-4 flex items-center justify-between gap-4">
                      {proj.anchorUrl ? (
                        <img
                          src={proj.anchorUrl}
                          alt={`Master anchor ${proj.title}`}
                          width={82}
                          height={146}
                          className="w-[82px] h-[146px] object-cover rounded-[16px] border border-cloud bg-snow shrink-0"
                        />
                      ) : (
                        <div className="w-[82px] h-[146px] rounded-[16px] border border-cloud bg-snow flex items-center justify-center text-[11px] text-steel text-center p-2 shrink-0">
                          Menunggu Gate 1
                        </div>
                      )}
                      <div className="flex-1 min-w-0 space-y-2">
                        <span
                          className={
                            isDone ? "aw-badge-ember inline-block" : "aw-badge-filled inline-block"
                          }
                        >
                          {STAGE_LABELS[proj.currentStage]}
                        </span>
                        <div className="grid grid-cols-2 gap-2 pt-1 text-[12px] tabular-nums-strict">
                          <div>
                            <p className="text-steel">Durasi</p>
                            <p className="font-semibold text-obsidian">
                              {proj.targetDurationSec} dtk
                            </p>
                          </div>
                          <div>
                            <p className="text-steel">Hybrid</p>
                            <p className="font-semibold text-obsidian">
                              {proj.i2vCount} I2V / {proj.sceneCount}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Card Body (28px padding) */}
                    <div className="p-7 pb-5 space-y-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="aw-badge-outline">
                          {CATEGORY_LABELS[proj.category] || proj.category}
                        </span>
                        <span className="aw-badge-outline tabular-nums-strict">
                          Est. ${proj.estimatedCostUsd.toFixed(2)}
                        </span>
                        {proj.sensitivityLevel === "high_scrutiny" && (
                          <span className="aw-badge-ember">Compliance</span>
                        )}
                      </div>

                      <h3 className="text-[18px] font-semibold leading-[1.35] text-obsidian">
                        {proj.title}
                      </h3>
                    </div>
                  </div>

                  <div className="px-7 pb-7">
                    <button
                      type="button"
                      onClick={() => onOpenProject(proj.id)}
                      className="aw-btn-primary w-full min-h-[44px] px-4"
                    >
                      Buka di Studio
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Dark Feature Block (Awesomic #18181b rhythm band for 6-Agent Pipeline) */}
      <section className="aw-dark-card p-7 sm:p-10 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[13px] font-medium text-ash">
              Arsitektur otomasi semi-auto
            </p>
            <h2 className="text-[28px] sm:text-[34px] font-semibold leading-[1.2] text-snow mt-1">
              Pembagian tugas 6 AI Agent
            </h2>
          </div>
          <span className="aw-badge-ember">3 Approval Gates</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {AGENT_ROSTER.map((ag) => (
            <div
              key={ag.role}
              className="aw-dark-panel p-5 flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between text-[12px] text-ash">
                <span className="tabular-nums-strict font-medium">
                  Agent {ag.code}
                </span>
                <span>{ag.stageOwner}</span>
              </div>
              <p className="text-[17px] font-semibold text-snow">{ag.name}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Bank Topik Section */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[13px] font-medium text-steel">
              Agent 1 · Topic Scout Bank
            </p>
            <h2 className="text-[32px] sm:text-[38px] font-semibold leading-[1.2] text-obsidian mt-1">
              Bank topik siap produksi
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
              className={`min-h-[38px] px-3.5 rounded-[12px] text-[13px] font-medium transition-colors ${
                categoryFilter === "all"
                  ? "bg-obsidian text-snow"
                  : "bg-snow text-graphite border border-cloud hover:border-mist"
              }`}
            >
              Semua ({topics.length})
            </button>
            {(Object.keys(CATEGORY_LABELS) as TopicCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                aria-pressed={categoryFilter === cat}
                className={`min-h-[38px] px-3.5 rounded-[12px] text-[13px] font-medium transition-colors ${
                  categoryFilter === cat
                    ? "bg-obsidian text-snow"
                    : "bg-snow text-graphite border border-cloud hover:border-mist"
                }`}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>
        </div>

        {filteredTopics.length === 0 ? (
          <div className="aw-card p-8 text-center">
            <p className="text-[16px] font-medium text-obsidian">
              Tidak ada topik pada kategori ini.
            </p>
            <button
              type="button"
              onClick={() => setCategoryFilter("all")}
              className="aw-btn-neutral min-h-[42px] px-5 mt-4"
            >
              Tampilkan semua topik
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredTopics.map((topic) => {
              const isLaunching = launchingTopicId === topic.id;
              return (
                <div
                  key={topic.id}
                  className="aw-card p-7 flex flex-col justify-between gap-5"
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="aw-badge-outline">
                        {CATEGORY_LABELS[topic.category] || topic.category}
                      </span>
                      {topic.sensitivityLevel === "high_scrutiny" && (
                        <span className="aw-badge-ember">Edukasi Ketat</span>
                      )}
                    </div>

                    <h3 className="text-[17px] font-semibold leading-[1.35] text-obsidian">
                      {topic.title}
                    </h3>

                    {topic.hookOptions[0] && (
                      <p className="text-[13px] text-steel aw-subtle-panel p-3.5">
                        <span className="block text-[11px] font-medium text-graphite mb-1">
                          Hook 3 detik
                        </span>
                        &ldquo;{topic.hookOptions[0]}&rdquo;
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onLaunchFromTopic(topic.id)}
                    disabled={Boolean(launchingTopicId)}
                    className="aw-btn-neutral w-full min-h-[44px] px-4"
                  >
                    {isLaunching
                      ? "Menjalankan Riset & Script..."
                      : "Mulai produksi 9:16"}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
