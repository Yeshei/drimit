import crypto from "node:crypto";
import { eq, asc, desc } from "drizzle-orm";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import { getEventBus } from "@/lib/events";
import {
  generateCoverSvg,
  generateCutawayMockSvg,
  generateMockWavBuffer,
  localStorageAdapter,
} from "@/lib/storage";
import {
  detectSensitivity,
  mockBuildKnowledgePack,
  mockBuildWordAlignment,
  mockGenerateExportMetadata,
  mockGenerateStoryboard,
  mockRunComplianceAudit,
  mockScoutIdeas,
  slugifyIndonesian,
} from "./mock-providers";
import { calculatePreFlightCost } from "./cost";
import type { AgentRole, TopicCategory } from "@/types/studio";

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(5).toString("hex")}`;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runTrackedJob<T>(params: {
  projectId: string;
  sceneId?: string | null;
  agentRole: AgentRole;
  jobType: string;
  startMsg: string;
  costUsd?: number;
  work: (updateProgress: (pct: number, msg: string) => void) => Promise<T>;
}): Promise<T> {
  const db = getDb();
  const bus = getEventBus();
  const jobId = uid("job");
  const now = new Date().toISOString();

  db.insert(schema.jobs)
    .values({
      id: jobId,
      projectId: params.projectId,
      sceneId: params.sceneId ?? null,
      agentRole: params.agentRole,
      jobType: params.jobType,
      status: "running",
      progressPct: 10,
      idempotencyKey: `${params.projectId}:${params.jobType}:${Date.now()}`,
      attempts: 1,
      maxAttempts: 3,
      costUsd: params.costUsd ?? 0,
      startedAt: now,
      createdAt: now,
    })
    .run();

  bus.publish({
    projectId: params.projectId,
    agentRole: params.agentRole,
    status: "running",
    progressPct: 10,
    message: params.startMsg,
  });

  const updateProgress = (pct: number, msg: string) => {
    db.update(schema.jobs)
      .set({ progressPct: pct })
      .where(eq(schema.jobs.id, jobId))
      .run();
    bus.publish({
      projectId: params.projectId,
      agentRole: params.agentRole,
      status: "running",
      progressPct: pct,
      message: msg,
    });
  };

  try {
    const result = await params.work(updateProgress);
    const doneAt = new Date().toISOString();
    db.update(schema.jobs)
      .set({
        status: "succeeded",
        progressPct: 100,
        resultJson: JSON.stringify(result ?? {}),
        finishedAt: doneAt,
      })
      .where(eq(schema.jobs.id, jobId))
      .run();

    bus.publish({
      projectId: params.projectId,
      agentRole: params.agentRole,
      status: "succeeded",
      progressPct: 100,
      costUsd: params.costUsd ?? 0,
      message: `${params.startMsg} selesai.`,
    });
    return result;
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Job gagal dieksekusi";
    db.update(schema.jobs)
      .set({
        status: "failed",
        errorMessage: errMsg,
        finishedAt: new Date().toISOString(),
      })
      .where(eq(schema.jobs.id, jobId))
      .run();

    bus.publish({
      projectId: params.projectId,
      agentRole: params.agentRole,
      status: "failed",
      message: `Gagal: ${errMsg}`,
    });
    throw err;
  }
}

export async function runScoutDiscovery() {
  const db = getDb();
  const bus = getEventBus();
  const existing = db.select().from(schema.topics).all();
  const existingSlugs = existing.map((t) => t.slug);
  const ideas = mockScoutIdeas(existingSlugs);
  const now = new Date().toISOString();
  const created = [];

  for (const idea of ideas) {
    const id = uid("topic");
    db.insert(schema.topics)
      .values({
        id,
        title: idea.title,
        slug: idea.slug,
        category: idea.category,
        sensitivityLevel: idea.sensitivityLevel,
        hookOptionsJson: JSON.stringify(idea.hookOptions),
        status: "idea",
        createdAt: now,
      })
      .run();
    created.push({ id, ...idea });
  }

  bus.publish({
    projectId: "global",
    agentRole: "scout",
    status: "succeeded",
    progressPct: 100,
    message: `Topic Scout menambahkan ${created.length} ide How the World Works baru ke Bank Topik.`,
  });

  return created;
}

export async function createTopicAndLaunchProject(input: {
  topicId?: string;
  title?: string;
  category?: TopicCategory;
  styleBibleId?: string;
  formatType?: "short_9_16" | "long_16_9" | "carousel_4_5";
}) {
  const db = getDb();
  const now = new Date().toISOString();

  let topicRow = input.topicId
    ? db.select().from(schema.topics).where(eq(schema.topics.id, input.topicId)).get()
    : undefined;

  if (!topicRow) {
    const rawTitle = (input.title || "").trim();
    if (!rawTitle) {
      throw new Error("Judul topik wajib diisi.");
    }
    const category = input.category || "mekanik";
    const baseSlug = slugifyIndonesian(rawTitle) || `topik-${Date.now()}`;
    const existingSlug = db
      .select()
      .from(schema.topics)
      .where(eq(schema.topics.slug, baseSlug))
      .get();
    const slug = existingSlug ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;
    const sensitivityLevel = detectSensitivity(rawTitle, category);
    const topicId = uid("topic");
    const defaultHooks = [
      `Pernah penasaran bagaimana isi dalam dari ${rawTitle}?`,
      `Kalau dibelah secara 3D cutaway, inilah rahasia mekanis di balik ${rawTitle}.`,
      `Dalam 60 detik, kita bongkar cara kerja nyata ${rawTitle}.`,
    ];

    db.insert(schema.topics)
      .values({
        id: topicId,
        title: rawTitle,
        slug,
        category,
        sensitivityLevel,
        hookOptionsJson: JSON.stringify(defaultHooks),
        status: "in_production",
        createdAt: now,
      })
      .run();

    topicRow = db.select().from(schema.topics).where(eq(schema.topics.id, topicId)).get()!;
  } else {
    db.update(schema.topics)
      .set({ status: "in_production" })
      .where(eq(schema.topics.id, topicRow.id))
      .run();
  }

  const styleRow =
    (input.styleBibleId
      ? db.select().from(schema.styleBibles).where(eq(schema.styleBibles.id, input.styleBibleId)).get()
      : undefined) ||
    db.select().from(schema.styleBibles).where(eq(schema.styleBibles.isDefault, true)).get() ||
    db.select().from(schema.styleBibles).all()[0];

  if (!styleRow) {
    throw new Error("Style Bible default tidak ditemukan.");
  }

  const hooks: string[] = JSON.parse(topicRow.hookOptionsJson || "[]");
  const projectId = uid("proj");

  db.insert(schema.projects)
    .values({
      id: projectId,
      topicId: topicRow.id,
      styleBibleId: styleRow.id,
      formatType: input.formatType || "short_9_16",
      title: topicRow.title,
      selectedHook: hooks[0] || `Bedah 3D cutaway: ${topicRow.title}`,
      targetDurationSec: 55,
      currentStage: "research",
      bgmTrack: "mechanical-pulse-110bpm",
      estimatedCostUsd: 0.92,
      actualCostUsd: 0,
      version: 1,
      createdAt: now,
      updatedAt: now,
    })
    .run();

  // Execute Agent 2 (Tech Researcher) -> Agent 3 (Script & Storyboard) -> Gate 1
  const kpData = await runTrackedJob({
    projectId,
    agentRole: "researcher",
    jobType: "build_knowledge_pack",
    startMsg: `Tech Researcher membedah fakta mekanis "${topicRow.title.slice(0, 42)}"`,
    work: async (progress) => {
      await sleep(220);
      progress(55, "Menyusun komponen, langkah mekanis & glosarium fonetik Indonesia");
      const built = mockBuildKnowledgePack({
        title: topicRow!.title,
        category: topicRow!.category as TopicCategory,
      });
      await sleep(180);
      const kpId = uid("kp");
      db.insert(schema.knowledgePacks)
        .values({
          id: kpId,
          topicId: topicRow!.id,
          summaryId: built.summaryId,
          componentsJson: JSON.stringify(built.components),
          mechanismStepsJson: JSON.stringify(built.mechanismSteps),
          scaleAnalogiesJson: JSON.stringify(built.scaleAnalogies),
          glossaryJson: JSON.stringify(built.glossary),
          verifiedFactsJson: JSON.stringify(built.verifiedFacts),
          sourcesJson: JSON.stringify(built.sources),
          version: 1,
          createdAt: new Date().toISOString(),
        })
        .run();

      db.update(schema.projects)
        .set({
          knowledgePackId: kpId,
          currentStage: "script",
          updatedAt: new Date().toISOString(),
        })
        .where(eq(schema.projects.id, projectId))
        .run();

      return { kpId, built };
    },
  });

  await runTrackedJob({
    projectId,
    agentRole: "scriptwriter",
    jobType: "generate_storyboard",
    startMsg: "Scriptwriter menyusun Dual-Script Indonesia & Storyboard 9:16",
    work: async (progress) => {
      await sleep(220);
      progress(60, "Memecah naskah ke beat 3-9 detik & mode gerak Hybrid I2V/2.5D");
      const generatedScenes = mockGenerateStoryboard({
        title: topicRow!.title,
        selectedHook: hooks[0] || "",
        category: topicRow!.category as TopicCategory,
        knowledge: kpData.built,
      });
      await sleep(180);

      for (const sc of generatedScenes) {
        db.insert(schema.scenes)
          .values({
            id: uid("scene"),
            projectId,
            sceneOrder: sc.sceneOrder,
            beatType: sc.beatType,
            title: sc.title,
            displayText: sc.displayText,
            ttsText: sc.ttsText,
            targetDurationMs: sc.targetDurationMs,
            visualPrompt: sc.visualPrompt,
            cameraMotion: sc.cameraMotion,
            motionMode: sc.motionMode,
            calloutsJson: JSON.stringify(sc.callouts),
            sfxCuePrompt: sc.sfxCuePrompt,
            approvalStatus: "pending",
          })
          .run();
      }

      const totalSec = Math.round(
        generatedScenes.reduce((acc, s) => acc + s.targetDurationMs, 0) / 1000
      );

      // Run early Compliance preview so user sees risk warnings right at Gate 1
      const allScript = generatedScenes.map((s) => s.displayText).join(" ");
      const audit = mockRunComplianceAudit({
        projectId,
        title: topicRow!.title,
        category: topicRow!.category as TopicCategory,
        sensitivityLevel: topicRow!.sensitivityLevel as "standard" | "cautious" | "high_scrutiny",
        allScriptText: allScript,
      });

      db.insert(schema.complianceReports)
        .values({
          id: uid("comp"),
          projectId,
          overallRisk: audit.overallRisk,
          platformScoresJson: JSON.stringify(audit.platformScores),
          flaggedPhrasesJson: JSON.stringify(audit.flaggedPhrases),
          requiresEduDisclaimer: audit.requiresEduDisclaimer,
          visualSafetyNotes: audit.visualSafetyNotes,
          createdAt: new Date().toISOString(),
        })
        .run();

      const exportMeta = mockGenerateExportMetadata({
        title: topicRow!.title,
        selectedHook: hooks[0] || "",
        category: topicRow!.category as TopicCategory,
        requiresDisclaimer: audit.requiresEduDisclaimer,
      });

      const costEst = calculatePreFlightCost(projectId, "gate_2_to_production");

      db.update(schema.projects)
        .set({
          targetDurationSec: totalSec,
          currentStage: "gate_1",
          estimatedCostUsd: costEst.estimatedLiveUsd,
          exportMetadataJson: JSON.stringify(exportMeta),
          updatedAt: new Date().toISOString(),
        })
        .where(eq(schema.projects.id, projectId))
        .run();

      return { sceneCount: generatedScenes.length, totalSec };
    },
  });

  return { projectId };
}

export async function approveGate1AndGenerateKeyframes(projectId: string) {
  const db = getDb();
  const project = db.select().from(schema.projects).where(eq(schema.projects.id, projectId)).get();
  if (!project) throw new Error("Proyek tidak ditemukan.");

  const topic = db.select().from(schema.topics).where(eq(schema.topics.id, project.topicId)).get();
  const projectScenes = db
    .select()
    .from(schema.scenes)
    .where(eq(schema.scenes.projectId, projectId))
    .orderBy(asc(schema.scenes.sceneOrder))
    .all();

  const cost = calculatePreFlightCost(projectId, "gate_1_to_keyframes");
  if (cost.exceedsCap) {
    throw new Error(
      `Estimasi biaya ($${cost.actualChargedUsd}) melewati Hard Budget Cap ($${cost.hardBudgetCapUsd}).`
    );
  }

  db.update(schema.projects)
    .set({ currentStage: "keyframe", updatedAt: new Date().toISOString() })
    .where(eq(schema.projects.id, projectId))
    .run();

  const palettePairs: Array<[string, string]> = [
    ["#fb4903", "#4da2ff"],
    ["#ffd731", "#5c4ade"],
    ["#55db9c", "#4da2ff"],
    ["#4da2ff", "#fb4903"],
    ["#e9ccff", "#5c4ade"],
    ["#55db9c", "#ffd731"],
  ];

  await runTrackedJob({
    projectId,
    agentRole: "cutaway_director",
    jobType: "generate_keyframes",
    startMsg: `3D Cutaway Director membuat Master Anchor & ${projectScenes.length} Keyframe 9:16`,
    costUsd: cost.actualChargedUsd,
    work: async (progress) => {
      const now = new Date().toISOString();
      const category = topic?.category || "mekanik";

      // Master Style Anchor
      const anchorKey = `projects/${projectId}/master_anchor/v1.svg`;
      localStorageAdapter.saveFile(
        anchorKey,
        generateCutawayMockSvg({
          sceneOrder: 0,
          category,
          variantSeed: 1,
          accentHex: "#fb4903",
          secondaryHex: "#4da2ff",
          isMasterAnchor: true,
        })
      );
      const anchorAssetId = uid("asset");
      db.insert(schema.assetVersions)
        .values({
          id: anchorAssetId,
          projectId,
          sceneId: null,
          assetType: "master_anchor",
          versionNum: 1,
          storageKey: anchorKey,
          mimeType: "image/svg+xml",
          providerId: cost.isMockMode ? "mock-cutaway" : "fal-flux-kontext",
          modelId: cost.isMockMode ? "cutaway-svg-v1" : "flux-pro-kontext",
          promptSnapshotJson: JSON.stringify({ role: "master_anchor", category }),
          costUsd: 0,
          createdAt: now,
        })
        .run();

      for (let i = 0; i < projectScenes.length; i++) {
        const sc = projectScenes[i];
        await sleep(160);
        const pct = Math.round(((i + 1) / projectScenes.length) * 90);
        progress(pct, `Render keyframe 3D Cutaway Scene ${sc.sceneOrder}/${projectScenes.length}`);

        const [accentHex, secondaryHex] = palettePairs[i % palettePairs.length];
        const existingVersions = db
          .select()
          .from(schema.assetVersions)
          .where(eq(schema.assetVersions.sceneId, sc.id))
          .all()
          .filter((v) => v.assetType === "keyframe_image");
        const nextVersion = existingVersions.length + 1;

        const key = `projects/${projectId}/keyframes/scene-${sc.sceneOrder}-v${nextVersion}.svg`;
        localStorageAdapter.saveFile(
          key,
          generateCutawayMockSvg({
            sceneOrder: sc.sceneOrder,
            category,
            variantSeed: sc.sceneOrder * 11 + nextVersion * 5,
            accentHex,
            secondaryHex,
          })
        );

        const assetId = uid("asset");
        db.insert(schema.assetVersions)
          .values({
            id: assetId,
            projectId,
            sceneId: sc.id,
            assetType: "keyframe_image",
            versionNum: nextVersion,
            storageKey: key,
            mimeType: "image/svg+xml",
            providerId: cost.isMockMode ? "mock-cutaway" : "fal-flux-kontext",
            modelId: cost.isMockMode ? "cutaway-svg-v1" : "flux-pro-kontext",
            promptSnapshotJson: JSON.stringify({ visualPrompt: sc.visualPrompt }),
            costUsd: cost.isMockMode ? 0 : 0.04,
            createdAt: new Date().toISOString(),
          })
          .run();

        db.update(schema.scenes)
          .set({ activeKeyframeVersionId: assetId, approvalStatus: "pending" })
          .where(eq(schema.scenes.id, sc.id))
          .run();
      }

      db.update(schema.projects)
        .set({
          masterAnchorAssetId: anchorAssetId,
          currentStage: "gate_2",
          actualCostUsd: Number((project.actualCostUsd + cost.actualChargedUsd).toFixed(3)),
          updatedAt: new Date().toISOString(),
        })
        .where(eq(schema.projects.id, projectId))
        .run();

      return { generatedKeyframes: projectScenes.length };
    },
  });
}

export async function regenerateSingleSceneKeyframe(
  sceneId: string,
  revisedPrompt?: string
) {
  const db = getDb();
  const sc = db.select().from(schema.scenes).where(eq(schema.scenes.id, sceneId)).get();
  if (!sc) throw new Error("Scene tidak ditemukan.");

  const project = db
    .select()
    .from(schema.projects)
    .where(eq(schema.projects.id, sc.projectId))
    .get();
  if (!project) throw new Error("Proyek tidak ditemukan.");
  const topic = db.select().from(schema.topics).where(eq(schema.topics.id, project.topicId)).get();

  const nextPrompt = revisedPrompt?.trim() || sc.visualPrompt;

  return runTrackedJob({
    projectId: sc.projectId,
    sceneId: sc.id,
    agentRole: "cutaway_director",
    jobType: "regenerate_scene_keyframe",
    startMsg: `Regenerasi parsial Keyframe 3D Scene #${sc.sceneOrder}`,
    costUsd: 0,
    work: async (progress) => {
      await sleep(240);
      progress(65, `Membuat versi baru penampang 3D Scene #${sc.sceneOrder}`);

      const existing = db
        .select()
        .from(schema.assetVersions)
        .where(eq(schema.assetVersions.sceneId, sc.id))
        .all()
        .filter((v) => v.assetType === "keyframe_image");
      const nextVersion = existing.length + 1;

      const accents = ["#fb4903", "#4da2ff", "#55db9c", "#ffd731", "#5c4ade"];
      const accentHex = accents[nextVersion % accents.length];
      const secondaryHex = accents[(nextVersion + 2) % accents.length];

      const key = `projects/${sc.projectId}/keyframes/scene-${sc.sceneOrder}-v${nextVersion}.svg`;
      localStorageAdapter.saveFile(
        key,
        generateCutawayMockSvg({
          sceneOrder: sc.sceneOrder,
          category: topic?.category || "mekanik",
          variantSeed: sc.sceneOrder * 17 + nextVersion * 19,
          accentHex,
          secondaryHex,
        })
      );

      const assetId = uid("asset");
      db.insert(schema.assetVersions)
        .values({
          id: assetId,
          projectId: sc.projectId,
          sceneId: sc.id,
          assetType: "keyframe_image",
          versionNum: nextVersion,
          storageKey: key,
          mimeType: "image/svg+xml",
          providerId: "mock-cutaway",
          modelId: "cutaway-svg-v1",
          promptSnapshotJson: JSON.stringify({ visualPrompt: nextPrompt }),
          costUsd: 0,
          createdAt: new Date().toISOString(),
        })
        .run();

      db.update(schema.scenes)
        .set({
          visualPrompt: nextPrompt,
          activeKeyframeVersionId: assetId,
          approvalStatus: "pending",
        })
        .where(eq(schema.scenes.id, sc.id))
        .run();

      return { assetId, versionNum: nextVersion };
    },
  });
}

export async function approveGate2AndRunProduction(projectId: string) {
  const db = getDb();
  const project = db.select().from(schema.projects).where(eq(schema.projects.id, projectId)).get();
  if (!project) throw new Error("Proyek tidak ditemukan.");

  const topic = db.select().from(schema.topics).where(eq(schema.topics.id, project.topicId)).get();
  const projectScenes = db
    .select()
    .from(schema.scenes)
    .where(eq(schema.scenes.projectId, projectId))
    .orderBy(asc(schema.scenes.sceneOrder))
    .all();

  const cost = calculatePreFlightCost(projectId, "gate_2_to_production");
  if (cost.exceedsCap) {
    throw new Error(
      `Estimasi produksi ($${cost.actualChargedUsd}) melewati Hard Budget Cap ($${cost.hardBudgetCapUsd}).`
    );
  }

  db.update(schema.projects)
    .set({ currentStage: "production", updatedAt: new Date().toISOString() })
    .where(eq(schema.projects.id, projectId))
    .run();

  // Approve all scenes at Gate 2
  for (const sc of projectScenes) {
    db.update(schema.scenes)
      .set({ approvalStatus: "approved" })
      .where(eq(schema.scenes.id, sc.id))
      .run();
  }

  // Agent 4B: Hero I2V Clips + 2.5D still motion validation
  await runTrackedJob({
    projectId,
    agentRole: "cutaway_director",
    jobType: "generate_motion_clips",
    startMsg: "3D Cutaway Director merakit gerak Hybrid (I2V Hero + 2.5D Detail)",
    costUsd: 0,
    work: async (progress) => {
      const heroScenes = projectScenes.filter((s) => s.motionMode === "i2v");
      for (let i = 0; i < heroScenes.length; i++) {
        const sc = heroScenes[i];
        await sleep(180);
        progress(
          Math.round(((i + 1) / Math.max(1, heroScenes.length)) * 90),
          `Memproses klip I2V Scene #${sc.sceneOrder} (${sc.cameraMotion})`
        );
        const clipKey = `projects/${projectId}/clips/scene-${sc.sceneOrder}-v1.json`;
        localStorageAdapter.saveFile(
          clipKey,
          JSON.stringify({
            sceneOrder: sc.sceneOrder,
            mode: "i2v",
            cameraMotion: sc.cameraMotion,
            durationMs: sc.targetDurationMs,
            sourceKeyframeId: sc.activeKeyframeVersionId,
          })
        );
        const clipAssetId = uid("asset");
        db.insert(schema.assetVersions)
          .values({
            id: clipAssetId,
            projectId,
            sceneId: sc.id,
            assetType: "i2v_clip",
            versionNum: 1,
            storageKey: clipKey,
            mimeType: "application/json",
            durationMs: sc.targetDurationMs,
            providerId: cost.isMockMode ? "mock-i2v" : "fal-kling",
            modelId: cost.isMockMode ? "hybrid-motion-v1" : "kling-2.1-pro",
            costUsd: 0,
            createdAt: new Date().toISOString(),
          })
          .run();

        db.update(schema.scenes)
          .set({ activeClipVersionId: clipAssetId })
          .where(eq(schema.scenes.id, sc.id))
          .run();
      }
      return { heroClips: heroScenes.length };
    },
  });

  // Agent 5: Indonesian Voiceover + Word-Level Timestamp Alignment + SFX
  const audioResult = await runTrackedJob({
    projectId,
    agentRole: "audio_engineer",
    jobType: "generate_voiceover_and_sync",
    startMsg: "Audio Engineer merekam Voiceover Bahasa Indonesia & Word-Level Sync",
    costUsd: 0,
    work: async (progress) => {
      await sleep(220);
      progress(45, "Menyelaraskan durasi narasi per kata dengan transisi scene");

      const alignment = mockBuildWordAlignment(projectScenes);
      const totalSec = Math.round(alignment.totalDurationMs / 1000);
      const wavBuffer = generateMockWavBuffer(totalSec);

      const voKey = `projects/${projectId}/audio/master-vo-v1.wav`;
      localStorageAdapter.saveFile(voKey, wavBuffer);
      const voAssetId = uid("asset");
      db.insert(schema.assetVersions)
        .values({
          id: voAssetId,
          projectId,
          sceneId: null,
          assetType: "voiceover_audio",
          versionNum: 1,
          storageKey: voKey,
          mimeType: "audio/wav",
          durationMs: alignment.totalDurationMs,
          providerId: cost.isMockMode ? "mock-tts-id" : "elevenlabs",
          modelId: cost.isMockMode ? "pcm-doc-id-v1" : "eleven_multilingual_v2",
          costUsd: 0,
          createdAt: new Date().toISOString(),
        })
        .run();

      const alignKey = `projects/${projectId}/audio/alignment-v1.json`;
      localStorageAdapter.saveFile(alignKey, JSON.stringify(alignment, null, 2));
      const alignAssetId = uid("asset");
      db.insert(schema.assetVersions)
        .values({
          id: alignAssetId,
          projectId,
          sceneId: null,
          assetType: "alignment_json",
          versionNum: 1,
          storageKey: alignKey,
          mimeType: "application/json",
          durationMs: alignment.totalDurationMs,
          providerId: cost.isMockMode ? "mock-align" : "elevenlabs-align",
          modelId: "word-sync-v1",
          costUsd: 0,
          createdAt: new Date().toISOString(),
        })
        .run();

      progress(85, "Menyusun SFX mekanikal per scene & ducking BGM -18 dB");
      await sleep(160);

      return { voAssetId, alignAssetId, totalSec };
    },
  });

  // Agent 6: Compliance QA + Assembly Draft -> Gate 3
  await runTrackedJob({
    projectId,
    agentRole: "assembler_qa",
    jobType: "assemble_and_audit",
    startMsg: "Assembler & Compliance QA menyusun draft 9:16 + audit 3 platform",
    costUsd: cost.actualChargedUsd,
    work: async (progress) => {
      await sleep(200);
      progress(50, "Menjalankan Policy Guard untuk TikTok, Reels & YouTube Shorts");

      const allScript = projectScenes.map((s) => s.displayText).join(" ");
      const audit = mockRunComplianceAudit({
        projectId,
        title: project.title,
        category: (topic?.category || "mekanik") as TopicCategory,
        sensitivityLevel: (topic?.sensitivityLevel || "standard") as
          | "standard"
          | "cautious"
          | "high_scrutiny",
        allScriptText: allScript,
      });

      db.insert(schema.complianceReports)
        .values({
          id: uid("comp"),
          projectId,
          overallRisk: audit.overallRisk,
          platformScoresJson: JSON.stringify(audit.platformScores),
          flaggedPhrasesJson: JSON.stringify(audit.flaggedPhrases),
          requiresEduDisclaimer: audit.requiresEduDisclaimer,
          visualSafetyNotes: audit.visualSafetyNotes,
          createdAt: new Date().toISOString(),
        })
        .run();

      const exportMeta = mockGenerateExportMetadata({
        title: project.title,
        selectedHook: project.selectedHook,
        category: (topic?.category || "mekanik") as TopicCategory,
        requiresDisclaimer: audit.requiresEduDisclaimer,
      });

      progress(85, "Merender poster Cover 9:16 & menyiapkan Preview Gate 3");
      const coverKey = `projects/${projectId}/export/cover-v1.svg`;
      localStorageAdapter.saveFile(
        coverKey,
        generateCoverSvg({
          headline: exportMeta.coverHeadline,
          categoryLabel: topic?.category || "EDUKASI",
          accentHex: audit.requiresEduDisclaimer ? "#ffd731" : "#55db9c",
        })
      );
      const coverAssetId = uid("asset");
      db.insert(schema.assetVersions)
        .values({
          id: coverAssetId,
          projectId,
          sceneId: null,
          assetType: "cover_png",
          versionNum: 1,
          storageKey: coverKey,
          mimeType: "image/svg+xml",
          providerId: "remotion-local",
          modelId: "cover-composition-v1",
          costUsd: 0,
          createdAt: new Date().toISOString(),
        })
        .run();

      db.update(schema.projects)
        .set({
          currentStage: "gate_3",
          masterVoAssetId: audioResult.voAssetId,
          alignmentAssetId: audioResult.alignAssetId,
          coverAssetId,
          targetDurationSec: audioResult.totalSec,
          actualCostUsd: Number((project.actualCostUsd + cost.actualChargedUsd).toFixed(3)),
          exportMetadataJson: JSON.stringify(exportMeta),
          updatedAt: new Date().toISOString(),
        })
        .where(eq(schema.projects.id, projectId))
        .run();

      return { coverAssetId, overallRisk: audit.overallRisk };
    },
  });
}

export async function approveGate3AndFinalizeExport(projectId: string) {
  const db = getDb();
  const project = db.select().from(schema.projects).where(eq(schema.projects.id, projectId)).get();
  if (!project) throw new Error("Proyek tidak ditemukan.");

  const projectScenes = db
    .select()
    .from(schema.scenes)
    .where(eq(schema.scenes.projectId, projectId))
    .orderBy(asc(schema.scenes.sceneOrder))
    .all();

  const latestCompliance = db
    .select()
    .from(schema.complianceReports)
    .where(eq(schema.complianceReports.projectId, projectId))
    .orderBy(desc(schema.complianceReports.createdAt))
    .get();

  return runTrackedJob({
    projectId,
    agentRole: "assembler_qa",
    jobType: "render_export_pack",
    startMsg: "Assembler merakit Export Pack final 1080x1920 untuk TikTok, Reels & Shorts",
    costUsd: 0,
    work: async (progress) => {
      await sleep(220);
      progress(55, "Mengemas komposisi Remotion, Safe Zone metadata & Cover Pack");

      const packManifest = {
        schemaVersion: "drimit-export/1.0",
        exportedAt: new Date().toISOString(),
        project: {
          id: project.id,
          title: project.title,
          formatType: project.formatType,
          resolution: "1080x1920",
          fps: 30,
          durationSec: project.targetDurationSec,
        },
        safeZone: {
          topPx: 180,
          bottomPx: 420,
          rightPx: 160,
          leftPx: 60,
        },
        compliance: latestCompliance
          ? {
              overallRisk: latestCompliance.overallRisk,
              requiresEduDisclaimer: latestCompliance.requiresEduDisclaimer,
              platformScores: JSON.parse(latestCompliance.platformScoresJson),
            }
          : null,
        metadata: JSON.parse(project.exportMetadataJson || "{}"),
        scenes: projectScenes.map((s) => ({
          order: s.sceneOrder,
          beat: s.beatType,
          durationMs: s.targetDurationMs,
          motionMode: s.motionMode,
          cameraMotion: s.cameraMotion,
          displayText: s.displayText,
          ttsText: s.ttsText,
          callouts: JSON.parse(s.calloutsJson || "[]"),
          sfxCuePrompt: s.sfxCuePrompt,
        })),
      };

      const renderKey = `projects/${projectId}/export/export-pack-v1.json`;
      localStorageAdapter.saveFile(renderKey, JSON.stringify(packManifest, null, 2));
      const renderAssetId = uid("asset");
      db.insert(schema.assetVersions)
        .values({
          id: renderAssetId,
          projectId,
          sceneId: null,
          assetType: "final_mp4",
          versionNum: 1,
          storageKey: renderKey,
          mimeType: "application/json",
          durationMs: project.targetDurationSec * 1000,
          providerId: "remotion-local",
          modelId: "cutaway-short-1080x1920",
          costUsd: 0,
          createdAt: new Date().toISOString(),
        })
        .run();

      await sleep(180);

      db.update(schema.projects)
        .set({
          currentStage: "done",
          finalRenderAssetId: renderAssetId,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(schema.projects.id, projectId))
        .run();

      db.update(schema.topics)
        .set({ status: "completed" })
        .where(eq(schema.topics.id, project.topicId))
        .run();

      return { renderAssetId, renderKey };
    },
  });
}
