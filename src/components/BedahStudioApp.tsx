"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import {
  auth,
  db,
  signInWithGooglePopup,
  signOutUser,
} from "@/lib/firebase";
import {
  advanceGateFirestore,
  saveResearchFirestore,
  reopenResearchFirestore,
  buildShowcaseSeed,
  calculatePreFlightCostClient,
  createStyleBibleFirestore,
  DEFAULT_PROVIDERS,
  ensureUserWorkspaceSeeded,
  hydrateProjectAssets,
  launchProjectFirestore,
  regenerateSceneFirestore,
  runScoutDiscoveryFirestore,
  setDefaultStyleBibleFirestore,
  editProjectFirestore,
  editSceneFirestore,
  simulatedSpend,
  updateProviderSettingsFirestore,
  type FirestoreProjectDoc,
  type FirestoreProviderSettingsDoc,
  type FirestoreStyleBibleDoc,
  type FirestoreTopicDoc,
  type ProviderEntry,
  type StoredJobLog,
  type StoredScene,
} from "@/lib/firestore-studio";
import { TopShell, type StudioTab } from "./TopShell";
import { GeminiSession } from "./GeminiSession";
import { EditorDrafts } from "./EditorDrafts";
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
import type {
  ComplianceReportData,
  ExportMetadata,
  KnowledgePackData,
  TopicCategory,
} from "@/types/studio";

export function BedahStudioApp() {
  const [activeTab, setActiveTab] = useState<StudioTab>("queue");
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authNotice, setAuthNotice] = useState<{
    message: string;
    standaloneUrl?: string;
  } | null>(null);

  const showcaseSeed = useMemo(() => buildShowcaseSeed("preview-guest"), []);

  const [topics, setTopics] = useState<FirestoreTopicDoc[]>(showcaseSeed.topics);
  const [projects, setProjects] = useState<FirestoreProjectDoc[]>(
    showcaseSeed.projects
  );
  const [styleBibles, setStyleBibles] = useState<FirestoreStyleBibleDoc[]>(
    showcaseSeed.styleBibles
  );
  const [providerSettings, setProviderSettings] =
    useState<FirestoreProviderSettingsDoc>(showcaseSeed.providerSettings);

  const [activeProjectId, setActiveProjectId] = useState<string | null>(
    showcaseSeed.projects[0]?.id || null
  );
  const [newTopicOpen, setNewTopicOpen] = useState(false);
  const [scouting, setScouting] = useState(false);
  const [launchingTopicId, setLaunchingTopicId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);

  // Firebase Auth listener + scoped Firestore onSnapshot listeners
  useEffect(() => {
    let generation = 0;
    let unsubs: Unsubscribe[] = [];
    const clearSubs = () => {
      unsubs.forEach((u) => u());
      unsubs = [];
    };

    const unsubAuth = onAuthStateChanged(auth, async (currentUser) => {
      const session = ++generation;
      clearSubs();
      setUser(currentUser);
      setAuthReady(true);
      setFirestoreError(null);

      if (!currentUser) {
        const guest = buildShowcaseSeed("preview-guest");
        setTopics(guest.topics);
        setProjects(guest.projects);
        setStyleBibles(guest.styleBibles);
        setProviderSettings(guest.providerSettings);
        setActiveProjectId(guest.projects[0]?.id || null);
        setStatusMessage(
          "Mode preview aktif. Masuk dengan Google untuk menyimpan proyekmu ke Firestore."
        );
        return;
      }

      try {
        setStatusMessage("Menyinkronkan workspace DRIMIT ke Firestore...");
        setProjects([]);
        setTopics([]);
        setStyleBibles([]);
        await ensureUserWorkspaceSeeded(currentUser.uid);

        if (session !== generation) return;
        const qTopics = query(
          collection(db, "topics"),
          where("ownerId", "==", currentUser.uid)
        );
        const qProjects = query(
          collection(db, "projects"),
          where("ownerId", "==", currentUser.uid)
        );
        const qStyles = query(
          collection(db, "styleBibles"),
          where("ownerId", "==", currentUser.uid)
        );
        const settingsRef = doc(db, "providerSettings", currentUser.uid);

        unsubs.push(
          onSnapshot(
            qTopics,
            (snap) => {
              const rows = snap.docs
                .map((d) => ({
                  id: d.id,
                  ...(d.data() as Omit<FirestoreTopicDoc, "id">),
                }))
                .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
              setTopics(rows);
            },
            () => {
              setFirestoreError("Gagal membaca koleksi topics dari Firestore.");
            }
          ),
          onSnapshot(
            qProjects,
            (snap) => {
              const rows = snap.docs
                .map((d) => ({
                  id: d.id,
                  ...(d.data() as Omit<FirestoreProjectDoc, "id">),
                }))
                .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
              const valid = rows.filter(project => {
                try {
                  return Array.isArray(JSON.parse(project.scenesJson)) &&
                    Array.isArray(JSON.parse(project.jobsJson)) &&
                    JSON.parse(project.exportMetadataJson) &&
                    JSON.parse(project.knowledgePackJson) &&
                    JSON.parse(project.complianceJson);
                } catch {
                  return false;
                }
              });
              if (valid.length !== rows.length) setFirestoreError("Sebagian data proyek tidak bisa dibaca. Proyek lain tetap tersedia.");
              setProjects(valid);
              setActiveProjectId((prev) =>
                prev && valid.some((r) => r.id === prev)
                  ? prev
                  : valid[0]?.id || null
              );
            },
            () => {
              setFirestoreError("Gagal membaca koleksi projects dari Firestore.");
            }
          ),
          onSnapshot(
            qStyles,
            (snap) => {
              const rows = snap.docs
                .map((d) => ({
                  id: d.id,
                  ...(d.data() as Omit<FirestoreStyleBibleDoc, "id">),
                }))
                .sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
              setStyleBibles(rows);
            },
            () => {
              setFirestoreError("Gagal membaca Style Bible dari Firestore.");
            }
          ),
          onSnapshot(
            settingsRef,
            (snap) => {
              if (snap.exists()) {
                setStatusMessage("Workspace terhubung ke Firestore.");
                setProviderSettings(
                  { ...snap.data(), isMockMode: true } as FirestoreProviderSettingsDoc
                );
              }
            },
            () => {
              setFirestoreError("Gagal membaca pengaturan dari Firestore.");
            }
          )
        );


      } catch (err) {
        if (session !== generation) return;
        const msg =
          err instanceof Error
            ? err.message
            : "Gagal menyambungkan Firestore.";
        setFirestoreError(msg);
      }
    });

    return () => {
      generation++;
      clearSubs();
      unsubAuth();
    };
  }, []);

  const handleSignIn = useCallback(async (): Promise<User | null> => {
    setAuthLoading(true);
    setAuthNotice(null);
    try {
      const result = await signInWithGooglePopup();
      if (result.user) {
        return result.user;
      }
      if (result.errorMessage) {
        setAuthNotice({
          message: result.errorMessage,
          standaloneUrl: result.needsStandaloneWindow
            ? result.standaloneUrl
            : undefined,
        });
      }
      return null;
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const requireSignedInUser = async (): Promise<User> => {
    setFirestoreError(null);
    if (!auth.currentUser && activeTab === "studio" && !newTopicOpen) {
      throw new Error("Proyek contoh hanya untuk pratinjau. Masuk melalui menu utama untuk mengedit proyek akun.");
    }
    if (!auth.currentUser) {
      const signedIn = await handleSignIn();
      throw new Error(signedIn
        ? "Akun terhubung. Tinjau workspace dan ulangi tindakan."
        : "Masuk dengan Google untuk menyimpan perubahan.");
    }
    if (providerSettings.ownerId !== auth.currentUser.uid || !styleBibles.length ||
        styleBibles.some(style => style.ownerId !== auth.currentUser?.uid)) {
      throw new Error("Tunggu hingga workspace selesai dimuat.");
    }
    return auth.currentUser;
  };

  const handleSignOut = async () => {
    if (!window.confirm("Keluar dari akun? Draf yang belum disimpan akan hilang.")) return;
    setAuthLoading(true);
    setAuthNotice(null);
    try {
      await signOutUser();
    } finally {
      setAuthLoading(false);
    }
  };

  // Derived View Models
  const queueProjects: QueueProjectItem[] = useMemo(() => {
    return projects.map((p) => {
      const scenes: StoredScene[] = JSON.parse(p.scenesJson || "[]");
      const { masterAnchorUrl } = hydrateProjectAssets({ ...p, scenesJson: "[]", hasCover: false });
      return {
        id: p.id,
        title: p.title,
        formatType: p.formatType,
        currentStage: p.currentStage,
        targetDurationSec: p.targetDurationSec,
        estimatedCostUsd: simulatedSpend(p),
        actualCostUsd: 0,
        category: p.category,
        sensitivityLevel: p.sensitivityLevel,
        sceneCount: scenes.length,
        i2vCount: scenes.filter((s) => s.motionMode === "i2v").length,
        anchorUrl: masterAnchorUrl,
        updatedAt: p.updatedAt,
      };
    });
  }, [projects]);

  const queueTopics: QueueTopicItem[] = useMemo(
    () =>
      topics.map((t) => ({
        id: t.id,
        title: t.title,
        slug: t.slug,
        category: t.category,
        sensitivityLevel: t.sensitivityLevel,
        hookOptions: t.hookOptions || [],
        status: t.status,
      })),
    [topics]
  );

  const styleBibleItems: StyleBibleItem[] = useMemo(
    () =>
      styleBibles.map((sb) => ({
        id: sb.id,
        name: sb.name,
        description: sb.description,
        lightingPrompt: sb.lightingPrompt,
        materialRules: JSON.parse(sb.materialRulesJson || "{}"),
        cameraRules: sb.cameraRules,
        negativePrompt: sb.negativePrompt,
        defaultVoiceId: sb.defaultVoiceId,
        isDefault: sb.isDefault,
      })),
    [styleBibles]
  );

  const providerConfigItems: ProviderConfigItem[] = useMemo(() => {
    const entries: ProviderEntry[] = JSON.parse(
      providerSettings.providersJson || "[]"
    );
    const list = entries.length > 0 ? entries : DEFAULT_PROVIDERS;
    return list.map((entry) => ({
      ...entry,
      hasApiKey: false,
      isMockMode: providerSettings.isMockMode,
      hardBudgetCapUsd: providerSettings.hardBudgetCapUsd,
    }));
  }, [providerSettings]);

  const activeProjectDoc = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || projects[0] || null,
    [projects, activeProjectId]
  );

  const projectBundle: ProjectDetailBundle | null = useMemo(() => {
    if (!activeProjectDoc) return null;
    const { masterAnchorUrl, coverUrl, hydratedScenes } =
      hydrateProjectAssets(activeProjectDoc);
    const rawScenes: StoredScene[] = JSON.parse(
      activeProjectDoc.scenesJson || "[]"
    );
    const kp: KnowledgePackData | null = activeProjectDoc.knowledgePackJson
      ? JSON.parse(activeProjectDoc.knowledgePackJson)
      : null;
    const compliance: ComplianceReportData | null =
      activeProjectDoc.complianceJson
        ? JSON.parse(activeProjectDoc.complianceJson)
        : null;
    const exportMeta: ExportMetadata = JSON.parse(
      activeProjectDoc.exportMetadataJson || "{}"
    );
    const jobs: StoredJobLog[] = JSON.parse(activeProjectDoc.jobsJson || "[]");
    const topic = topics.find((t) => t.id === activeProjectDoc.topicId) || null;
    const sb =
      styleBibles.find((s) => s.id === activeProjectDoc.styleBibleId) ||
      styleBibles[0] ||
      null;

    return {
      project: {
        id: activeProjectDoc.id,
        mediaRevision: activeProjectDoc.updatedAt,
        revision: activeProjectDoc.updatedAt + "/" + providerSettings.updatedAt,
        title: activeProjectDoc.title,
        selectedHook: activeProjectDoc.selectedHook,
        formatType: activeProjectDoc.formatType,
        targetDurationSec: activeProjectDoc.targetDurationSec,
        currentStage: activeProjectDoc.currentStage,
        bgmTrack: activeProjectDoc.bgmTrack,
        estimatedCostUsd: simulatedSpend(activeProjectDoc),
        actualCostUsd: 0,
        exportMetadata: exportMeta,
        masterAnchorUrl,
        hasVoiceover: activeProjectDoc.hasVoiceover,
        coverUrl,
        hasFinalExport: activeProjectDoc.hasFinalExport,
      },
      topic: topic
        ? {
            id: topic.id,
            title: topic.title,
            category: topic.category,
            sensitivityLevel: topic.sensitivityLevel,
            hookOptions: topic.hookOptions || [],
          }
        : null,
      knowledgePack: kp,
      styleBible: sb
        ? {
            id: sb.id,
            name: sb.name,
            lightingPrompt: sb.lightingPrompt,
            cameraRules: sb.cameraRules,
            negativePrompt: sb.negativePrompt,
          }
        : null,
      scenes: hydratedScenes,
      compliance,
      jobs,
      preFlightCosts: {
        gate1: calculatePreFlightCostClient(
          rawScenes,
          providerSettings,
          "gate_1_to_keyframes", simulatedSpend(activeProjectDoc)
        ),
        gate2: calculatePreFlightCostClient(
          rawScenes,
          providerSettings,
          "gate_2_to_production", simulatedSpend(activeProjectDoc)
        ),
        gate3: calculatePreFlightCostClient(
          rawScenes,
          providerSettings,
          "gate_3_to_export", simulatedSpend(activeProjectDoc)
        ),
      },
    };
  }, [activeProjectDoc, topics, styleBibles, providerSettings]);

  const galleryAssets: AssetVersionItem[] = useMemo(() => {
    if (activeTab !== "assets") return [];
    const items: AssetVersionItem[] = [];
    for (const p of projects) {
      const { masterAnchorUrl, coverUrl, hydratedScenes } =
        hydrateProjectAssets(p);
      if (masterAnchorUrl) {
        items.push({
          id: `${p.id}-anchor`,
          projectId: p.id,
          projectTitle: p.title,
          assetType: "master_anchor",
          versionNum: 1,
          label: "Master Style Anchor",
          mimeType: "image/svg+xml",
          providerId: "drimit-cutaway",
          modelId: "cutaway-svg-v1",
          costUsd: 0,
          createdAt: p.createdAt,
          publicUrl: masterAnchorUrl,
        });
      }
      if (coverUrl) {
        items.push({
          id: `${p.id}-cover`,
          projectId: p.id,
          projectTitle: p.title,
          assetType: "cover_png",
          versionNum: 1,
          label: "Cover 9:16",
          mimeType: "image/svg+xml",
          providerId: "drimit-cover",
          modelId: "cover-9x16-v1",
          costUsd: 0,
          createdAt: p.updatedAt,
          publicUrl: coverUrl,
        });
      }
      for (const sc of hydratedScenes) {
        for (const v of sc.keyframeVersions) {
          items.push({
            id: v.id,
            projectId: p.id,
            projectTitle: p.title,
            assetType: "keyframe_image",
            versionNum: v.versionNum,
            label: `Scene #${sc.sceneOrder}: ${sc.title}`,
            mimeType: "image/svg+xml",
            providerId: "drimit-cutaway",
            modelId: "cutaway-svg-v1",
            costUsd: 0,
            createdAt: v.createdAt,
            publicUrl: v.publicUrl,
          });
        }
      }
    }
    return items;
  }, [projects, activeTab]);

  const reportError = (error: unknown) => setFirestoreError(
    error instanceof Error ? error.message : "Perubahan belum tersimpan."
  );
  const handleRunScout = async () => {
    const u = await requireSignedInUser();
    setScouting(true);
    try {
      const added = await runScoutDiscoveryFirestore(u.uid, topics);
      setStatusMessage(`Topic Scout menambahkan ${added} ide baru ke Firestore.`);
    } finally {
      setScouting(false);
    }
  };

  const handleLaunchFromTopic = async (topicId: string) => {
    const u = await requireSignedInUser();
    const existing = projects.find(p => p.topicId === topicId && p.ownerId === u.uid);
    if (existing) {
      setActiveProjectId(existing.id);
      setActiveTab("studio");
      return;
    }
    setLaunchingTopicId(topicId);
    try {
      const topic = topics.find((t) => t.id === topicId);
      const defaultStyle =
        styleBibles.find((s) => s.isDefault)?.id ||
        styleBibles[0]?.id ||
        `style-clay-${u.uid}`;
      const pid = await launchProjectFirestore({
        uid: u.uid,
        topic: topic && topic.ownerId === u.uid ? topic : undefined,
        customTitle: topic?.title,
        customCategory: topic?.category,
        styleBibleId: defaultStyle,
        settings: providerSettings,
      });
      setActiveProjectId(pid);
      setActiveTab("studio");
      setStatusMessage("Draf simulasi tersimpan. Menunggu review di Gate 1.");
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
    const u = await requireSignedInUser();
    if (!styleBibles.some(style => style.id === payload.styleBibleId)) throw new Error("Pilih ulang preset.");
    const pid = await launchProjectFirestore({
      uid: u.uid,
      customTitle: payload.title,
      customCategory: payload.category,
      styleBibleId: payload.styleBibleId,
      settings: providerSettings,
    });
    setActiveProjectId(pid);
    setActiveTab("studio");
    setStatusMessage("Proyek baru tersimpan ke Firestore (Gate 1).");
  };

  const handleUpdateScene = async (
    sceneId: string,
    patch: Record<string, unknown>
  ) => {
    const u = await requireSignedInUser();
    if (!activeProjectDoc || activeProjectDoc.ownerId !== u.uid) throw new Error("Pilih proyek milik akun ini.");
    await editSceneFirestore(activeProjectDoc, sceneId, patch);
    setStatusMessage("Perubahan scene tersimpan ke Firestore.");
  };

  const handleRegenerateScene = async (
    sceneId: string,
    visualPrompt: string
  ) => {
    const u = await requireSignedInUser();
    if (!activeProjectDoc || activeProjectDoc.ownerId !== u.uid) throw new Error("Pilih proyek milik akun ini.");
    await regenerateSceneFirestore(activeProjectDoc, sceneId, visualPrompt);
    setStatusMessage("Keyframe versi baru dibuat untuk scene tersebut.");
  };

  const handleUpdateProject = async (patch: Record<string, unknown>) => {
    const u = await requireSignedInUser();
    if (!activeProjectDoc || activeProjectDoc.ownerId !== u.uid) throw new Error("Pilih proyek milik akun ini.");

    await editProjectFirestore(activeProjectDoc, patch);
    setStatusMessage("Proyek diperbarui di Firestore.");
  };

  const handleAdvanceGate = async (gate: "gate_1" | "gate_2" | "gate_3") => {
    const u = await requireSignedInUser();
    if (!activeProjectDoc || activeProjectDoc.ownerId !== u.uid) throw new Error("Pilih proyek milik akun ini.");
    await advanceGateFirestore({
      project: activeProjectDoc,
      gate,
      settings: providerSettings,
    });
    setStatusMessage(
      gate === "gate_1"
        ? "Gate 1 disetujui. Ilustrasi SVG siap ditinjau di Gate 2."
        : gate === "gate_2"
        ? "Gate 2 disetujui. Preview simulasi siap di Gate 3."
        : "Gate 3 selesai. Storyboard JSON siap diunduh."
    );
  };

  return (
    <div className="min-h-dvh flex flex-col bg-paper text-graphite">
      <TopShell
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        latestEventMessage={statusMessage}
        onOpenNewTopic={() => setNewTopicOpen(true)}
        activeProjectCount={projects.length}
        userEmail={user?.email ?? null}
        authLoading={authLoading || !authReady}
        authNotice={authNotice}
        onSignIn={async () => {
          await handleSignIn();
        }}
        onSignOut={handleSignOut}
      />

      <EditorDrafts key={user?.uid ?? "guest"}>
      <GeminiSession uid={user?.uid}>
      <main id="main-content" className="flex-1">
        {firestoreError && (
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-6">
            <div
              role="alert"
              className="bg-graphite text-snow rounded-[16px] px-5 py-3.5 text-[13px]"
            >
              {firestoreError}
            </div>
          </div>
        )}

        {activeTab === "queue" && (
          <QueueView
            projects={queueProjects}
            topics={queueTopics}
            scouting={scouting}
            launchingTopicId={launchingTopicId}
            onRunScout={() => handleRunScout().catch(reportError)}
            onOpenProject={(pid) => {
              setActiveProjectId(pid);
              setActiveTab("studio");
            }}
            onLaunchFromTopic={id => handleLaunchFromTopic(id).catch(reportError)}
            onOpenNewTopic={() => setNewTopicOpen(true)}
          />
        )}

        {activeTab === "studio" && (
          <StudioView
            key={activeProjectDoc?.id}
            bundle={projectBundle}
            canResearch={!!user && activeProjectDoc?.ownerId === user.uid}
            onOpenSettings={() => setActiveTab("settings")}
            onSignIn={() => void handleSignIn()}
            onReopenResearch={async () => {
              const u = await requireSignedInUser();
              if (!activeProjectDoc || activeProjectDoc.ownerId !== u.uid) throw new Error("Pilih proyek milik akun ini.");
              await reopenResearchFirestore(activeProjectDoc);
              setStatusMessage("Kembali ke Gate 1. Naskah lama tetap tersimpan.");
            }}
            onSaveResearch={async (result, approvals) => {
              const u = await requireSignedInUser();
              if (!activeProjectDoc || activeProjectDoc.ownerId !== u.uid) throw new Error("Pilih proyek milik akun ini.");
              await saveResearchFirestore(activeProjectDoc, result, approvals);
              setStatusMessage("Riset dan naskah tersimpan. Tinjau di Gate 1.");
            }}
            allProjects={projects.map((p) => ({
              id: p.id,
              title: p.title,
              currentStage: p.currentStage,
            }))}
            onSwitchProject={(pid) => setActiveProjectId(pid)}
            onOpenQueue={() => setActiveTab("queue")}
            onUpdateScene={handleUpdateScene}
            onRegenerateScene={handleRegenerateScene}
            onUpdateProject={handleUpdateProject}
            onAdvanceGate={handleAdvanceGate}
          />
        )}

        {activeTab === "style_bible" && (
          <StyleBibleView
            styleBibles={styleBibleItems}
            onSetDefault={async (id) => {
              const u = await requireSignedInUser();
              await setDefaultStyleBibleFirestore(u.uid, id);
            }}
            onCreateStyleBible={async (input) => {
              const u = await requireSignedInUser();
              await createStyleBibleFirestore(u.uid, input);
            }}
          />
        )}

        {activeTab === "assets" && <AssetsView assets={galleryAssets} />}

        {activeTab === "settings" && (
          <SettingsView
            key={providerSettings.ownerId}
            configs={providerConfigItems}
            onSaveBudgetCap={async (capUsd) => {
              const u = await requireSignedInUser();
              await updateProviderSettingsFirestore(u.uid, {
                hardBudgetCapUsd: capUsd,
              });
            }}
            onSaveProvider={async (updatedEntry) => {
              const u = await requireSignedInUser();
              const current: ProviderEntry[] = JSON.parse(
                providerSettings.providersJson || "[]"
              );
              const nextList = (
                current.length > 0 ? current : DEFAULT_PROVIDERS
              ).map((item) =>
                item.capability === updatedEntry.capability
                  ? updatedEntry
                  : item
              );
              await updateProviderSettingsFirestore(u.uid, {
                providersJson: JSON.stringify(nextList),
              });
            }}
          />
        )}
      </main>
      </GeminiSession>
      </EditorDrafts>

      <footer className="w-full bg-snow border-t border-cloud mt-16">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-6 flex flex-wrap items-center justify-between gap-3 text-[13px] text-steel">
          <p className="font-medium text-obsidian">
            drimit · Studio Multi-Agent 3D Cutaway
          </p>
          <p>
            Cloud Run + Firestore ({user ? "Tersinkron" : "Preview"}) · 9:16 Bahasa Indonesia
          </p>
        </div>
      </footer>

      <NewTopicModal
        open={newTopicOpen}
        onClose={() => setNewTopicOpen(false)}
        styleBibles={styleBibleItems}
        onSubmit={handleCreateCustomTopic}
      />
    </div>
  );
}
