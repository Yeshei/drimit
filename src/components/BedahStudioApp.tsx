"use client";

import React, { useCallback, useEffect, useState } from "react";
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

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  useEffect(() => {
    if (activeProjectId) {
      fetchProjectDetail(activeProjectId);
    }
  }, [activeProjectId, fetchProjectDetail]);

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

  const latestEventMessage = liveEvents[0]
    ? `${liveEvents[0].agentRole}: ${liveEvents[0].message}`
    : null;

  return (
    <div className="min-h-dvh flex flex-col bg-paper text-graphite">
      <TopShell
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        isMockMode={overview?.isMockMode ?? true}
        latestEventMessage={latestEventMessage}
        onOpenNewTopic={() => setNewTopicOpen(true)}
        activeProjectCount={overview?.projects.length ?? 0}
      />

      <main id="main-content" className="flex-1">
        {overviewLoading && !overview ? (
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-24 flex justify-center">
            <div className="aw-card p-8 max-w-md text-center">
              <p className="text-[22px] font-semibold text-obsidian">
                Menyiapkan drimit...
              </p>
              <p className="text-[14px] text-steel mt-2">
                Membuka database lokal, preset 3D cutaway, dan antrean agent.
              </p>
            </div>
          </div>
        ) : overviewError || !overview ? (
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-24 flex justify-center">
            <div className="aw-card p-8 max-w-md text-center">
              <p className="text-[22px] font-semibold text-obsidian">
                Koneksi studio terganggu
              </p>
              <p className="text-[14px] text-steel mt-2">
                {overviewError || "Tidak dapat membaca state studio."}
              </p>
              <button
                type="button"
                onClick={fetchOverview}
                className="aw-btn-primary min-h-[44px] px-6 mt-5"
              >
                Coba muat ulang
              </button>
            </div>
          </div>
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

      <footer className="w-full bg-snow border-t border-cloud mt-16">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-6 flex flex-wrap items-center justify-between gap-3 text-[13px] text-steel">
          <p className="font-medium text-obsidian">
            drimit · Studio Multi-Agent 3D Cutaway
          </p>
          <p>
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
