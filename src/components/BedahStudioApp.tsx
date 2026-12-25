"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { TopShell, type StudioTab } from "./TopShell";
import { NewTopicModal } from "./NewTopicModal";
import {
  QueueView,
  type QueueProjectItem,
  type QueueTopicItem,
} from "./views/QueueView";
import { StudioView, type ProjectDetailBundle } from "./views/StudioView";
import {
  StyleBibleView,
  type StyleBibleItem,
} from "./views/StyleBibleView";
import { AssetsView, type AssetVersionItem } from "./views/AssetsView";
import {
  SettingsView,
  type ProviderConfigItem,
} from "./views/SettingsView";
import type { StudioEvent } from "@/lib/events";
import type { TopicCategory } from "@/types/studio";

interface StudioOverviewResponse {
  isMockMode: boolean;
  projects: QueueProjectItem[];
  topics: QueueTopicItem[];
  styleBibles: StyleBibleItem[];
  providerConfigs: ProviderConfigItem[];
  assets: AssetVersionItem[];
}

export function BedahStudioApp() {
  const [activeTab, setActiveTab] = useState<StudioTab>("queue");
  const [overview, setOverview] = useState<StudioOverviewResponse | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [projectBundle, setProjectBundle] = useState<ProjectDetailBundle | null>(null);
  const [projectLoading, setProjectLoading] = useState(false);
  const [projectError, setProjectError] = useState<string | null>(null);

  const [newTopicOpen, setNewTopicOpen] = useState(false);
  const [scouting, setScouting] = useState(false);
  const [launchingTopicId, setLaunchingTopicId] = useState<string | null>(null);
  const [liveEvents, setLiveEvents] = useState<StudioEvent[]>([]);

  const fetchOverview = useCallback(async () => {
    try {
      setOverviewError(null);
      const res = await fetch("/api/studio", { cache: "no-store" });
      if (!res.ok) throw new Error("Gagal mengambil data studio dari server.");
      const data: StudioOverviewResponse = await res.json();
      setOverview(data);
      setActiveProjectId((prev) => prev || data.projects[0]?.id || null);
    } catch (err) {
      setOverviewError(
        err instanceof Error ? err.message : "Gagal memuat data studio."
      );
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  const fetchProjectDetail = useCallback(async (projectId: string) => {
    setProjectLoading(true);
    setProjectError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Proyek tidak ditemukan.");
      const data: ProjectDetailBundle = await res.json();
      setProjectBundle(data);
    } catch (err) {
      setProjectError(
        err instanceof Error ? err.message : "Gagal memuat detail proyek."
      );
    } finally {
      setProjectLoading(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  // Load selected project detail whenever activeProjectId changes
  useEffect(() => {
    if (activeProjectId) {
      fetchProjectDetail(activeProjectId);
    }
  }, [activeProjectId, fetchProjectDetail]);

  // Real-time SSE connection for Top Marquee & Live Logs
  useEffect(() => {
    const es = new EventSource("/api/events");
    es.onmessage = (msg) => {
      try {
        const parsed = JSON.parse(msg.data);
        if (parsed.type === "snapshot" && Array.isArray(parsed.events)) {
          setLiveEvents(parsed.events);
        } else if (parsed.type === "event" && parsed.event) {
          setLiveEvents((prev) => [parsed.event, ...prev].slice(0, 40));
        }
      } catch {
        // Ignore malformed SSE chunks
      }
    };
    return () => es.close();
  }, []);

  const refreshAll = useCallback(async () => {
    await fetchOverview();
    if (activeProjectId) {
      await fetchProjectDetail(activeProjectId);
    }
  }, [fetchOverview, fetchProjectDetail, activeProjectId]);

  const handleRunScout = async () => {
    setScouting(true);
    try {
      await fetch("/api/studio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "scout" }),
      });
      await fetchOverview();
    } finally {
      setScouting(false);
    }
  };

  const handleLaunchFromTopic = async (topicId: string) => {
    setLaunchingTopicId(topicId);
    try {
      const res = await fetch("/api/studio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "launch_project",
          topicId,
          formatType: "short_9_16",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memulai proyek.");
      await fetchOverview();
      setActiveProjectId(data.projectId);
      setActiveTab("studio");
    } finally {
      setLaunchingTopicId(null);
    }
  };

  const handleCreateCustomTopic = async (payload: {
    title: string;
    category: TopicCategory;
    styleBibleId: string;
    formatType: "short_9_16";
  }) => {
    const res = await fetch("/api/studio", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "launch_project",
        ...payload,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Gagal memulai topik baru.");
    await fetchOverview();
    setActiveProjectId(data.projectId);
    setActiveTab("studio");
  };

  const marqueeItems = useMemo(() => {
    const items: string[] = [];
    if (liveEvents.length > 0) {
      liveEvents.slice(0, 3).forEach((ev) => {
        items.push(`${ev.agentRole.toUpperCase()}: ${ev.message.toUpperCase()}`);
      });
    }
    if (overview) {
      items.push(
        overview.isMockMode
          ? "MODE DRY-RUN AKTIF: $0.00 BIAYA API"
          : "MODE LIVE API AKTIF (BYOK)"
      );
      items.push(
        `${overview.projects.length} PROYEK · ${overview.topics.length} BANK TOPIK · 9:16 TIKTOK / REELS / SHORTS`
      );
    }
    return items;
  }, [liveEvents, overview]);

  return (
    <div className="min-h-dvh flex flex-col bg-paper-white text-carbon">
      <TopShell
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        isMockMode={overview?.isMockMode ?? true}
        marqueeItems={marqueeItems}
        onOpenNewTopic={() => setNewTopicOpen(true)}
        activeProjectCount={overview?.projects.length ?? 0}
      />

      <main id="main-content" className="flex-1">
        {overviewLoading && !overview ? (
          <section className="w-full bg-sky-wash min-h-[65vh] flex items-center justify-center p-8">
            <div className="slush-card p-8 max-w-md text-center">
              <p className="font-sculptural text-[40px] text-carbon">
                MENYIAPKAN DRIMIT...
              </p>
              <p className="text-[14px] text-carbon/80 mt-2">
                Membuka SQLite lokal, Style Bible 3D Cutaway, dan antrean agent.
              </p>
            </div>
          </section>
        ) : overviewError || !overview ? (
          <section className="w-full bg-sky-wash min-h-[65vh] flex items-center justify-center p-8">
            <div className="slush-card p-8 max-w-md text-center">
              <p className="font-sculptural text-[38px] text-carbon">
                KONEKSI STUDIO TERGANGGU
              </p>
              <p className="text-[14px] text-carbon/80 mt-2">
                {overviewError || "Tidak dapat membaca state studio."}
              </p>
              <button
                type="button"
                onClick={fetchOverview}
                className="slush-cta-black min-h-[44px] px-6 mt-5 font-pill-label text-[12px]"
              >
                COBA MUAT ULANG
              </button>
            </div>
          </section>
        ) : (
          <>
            {activeTab === "queue" && (
              <QueueView
                projects={overview.projects}
                topics={overview.topics}
                isMockMode={overview.isMockMode}
                scouting={scouting}
                launchingTopicId={launchingTopicId}
                onRunScout={handleRunScout}
                onOpenProject={(pid) => {
                  setActiveProjectId(pid);
                  setActiveTab("studio");
                }}
                onLaunchFromTopic={handleLaunchFromTopic}
                onOpenNewTopic={() => setNewTopicOpen(true)}
              />
            )}

            {activeTab === "studio" && (
              <StudioView
                bundle={projectBundle}
                loading={projectLoading}
                error={projectError}
                allProjects={overview.projects.map((p) => ({
                  id: p.id,
                  title: p.title,
                  currentStage: p.currentStage,
                }))}
                liveEvents={liveEvents}
                onSwitchProject={(pid) => setActiveProjectId(pid)}
                onRefresh={refreshAll}
                onOpenQueue={() => setActiveTab("queue")}
              />
            )}

            {activeTab === "style_bible" && (
              <StyleBibleView
                styleBibles={overview.styleBibles}
                onRefresh={refreshAll}
              />
            )}

            {activeTab === "assets" && (
              <AssetsView assets={overview.assets} onRefresh={refreshAll} />
            )}

            {activeTab === "settings" && (
              <SettingsView
                configs={overview.providerConfigs}
                onRefresh={refreshAll}
              />
            )}
          </>
        )}
      </main>

      <footer className="w-full bg-paper-white border-t border-carbon">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-wrap items-center justify-between gap-3 text-[12px]">
          <p className="font-pill-label text-[11px]">
            DRIMIT · MULTI-AGENT 3D CUTAWAY AUTOMATION
          </p>
          <p className="text-carbon/75">
            Fase 1: TikTok, Instagram Reels & YouTube Shorts (9:16 Bahasa Indonesia)
          </p>
        </div>
      </footer>

      <NewTopicModal
        open={newTopicOpen}
        onClose={() => setNewTopicOpen(false)}
        styleBibles={overview?.styleBibles || []}
        onSubmit={handleCreateCustomTopic}
      />
    </div>
  );
}
