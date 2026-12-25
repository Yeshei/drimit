import { NextResponse } from "next/server";
import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import { localStorageAdapter } from "@/lib/storage";
import { calculatePreFlightCost } from "@/lib/pipeline/cost";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = getDb();

  const project = db
    .select()
    .from(schema.projects)
    .where(eq(schema.projects.id, id))
    .get();

  if (!project) {
    return NextResponse.json({ error: "Proyek tidak ditemukan." }, { status: 404 });
  }

  const topic = db
    .select()
    .from(schema.topics)
    .where(eq(schema.topics.id, project.topicId))
    .get();

  const kp = project.knowledgePackId
    ? db
        .select()
        .from(schema.knowledgePacks)
        .where(eq(schema.knowledgePacks.id, project.knowledgePackId))
        .get()
    : null;

  const styleBible = db
    .select()
    .from(schema.styleBibles)
    .where(eq(schema.styleBibles.id, project.styleBibleId))
    .get();

  const projectScenes = db
    .select()
    .from(schema.scenes)
    .where(eq(schema.scenes.projectId, id))
    .orderBy(asc(schema.scenes.sceneOrder))
    .all();

  const projectAssets = db
    .select()
    .from(schema.assetVersions)
    .where(eq(schema.assetVersions.projectId, id))
    .orderBy(desc(schema.assetVersions.createdAt))
    .all()
    .map((a) => ({
      ...a,
      publicUrl: localStorageAdapter.getPublicUrl(a.storageKey),
    }));

  const assetById = new Map(projectAssets.map((a) => [a.id, a]));

  const compliance = db
    .select()
    .from(schema.complianceReports)
    .where(eq(schema.complianceReports.projectId, id))
    .orderBy(desc(schema.complianceReports.createdAt))
    .get();

  const projectJobs = db
    .select()
    .from(schema.jobs)
    .where(eq(schema.jobs.projectId, id))
    .orderBy(desc(schema.jobs.createdAt))
    .limit(40)
    .all();

  let alignmentWords = [];
  if (project.alignmentAssetId) {
    const alignAsset = assetById.get(project.alignmentAssetId);
    if (alignAsset) {
      const buf = localStorageAdapter.readFile(alignAsset.storageKey);
      if (buf) {
        try {
          const parsed = JSON.parse(buf.toString("utf-8"));
          alignmentWords = parsed.words || [];
        } catch {
          alignmentWords = [];
        }
      }
    }
  }

  return NextResponse.json({
    project: {
      ...project,
      exportMetadata: JSON.parse(project.exportMetadataJson || "{}"),
      masterAnchorUrl: project.masterAnchorAssetId
        ? assetById.get(project.masterAnchorAssetId)?.publicUrl || null
        : null,
      masterVoUrl: project.masterVoAssetId
        ? assetById.get(project.masterVoAssetId)?.publicUrl || null
        : null,
      coverUrl: project.coverAssetId
        ? assetById.get(project.coverAssetId)?.publicUrl || null
        : null,
      finalRenderUrl: project.finalRenderAssetId
        ? assetById.get(project.finalRenderAssetId)?.publicUrl || null
        : null,
    },
    topic: topic
      ? {
          ...topic,
          hookOptions: JSON.parse(topic.hookOptionsJson || "[]"),
        }
      : null,
    knowledgePack: kp
      ? {
          id: kp.id,
          topicId: kp.topicId,
          summaryId: kp.summaryId,
          components: JSON.parse(kp.componentsJson || "[]"),
          mechanismSteps: JSON.parse(kp.mechanismStepsJson || "[]"),
          scaleAnalogies: JSON.parse(kp.scaleAnalogiesJson || "[]"),
          glossary: JSON.parse(kp.glossaryJson || "[]"),
          verifiedFacts: JSON.parse(kp.verifiedFactsJson || "[]"),
          sources: JSON.parse(kp.sourcesJson || "[]"),
          version: kp.version,
        }
      : null,
    styleBible: styleBible
      ? {
          ...styleBible,
          materialRules: JSON.parse(styleBible.materialRulesJson || "{}"),
        }
      : null,
    scenes: projectScenes.map((s) => ({
      ...s,
      callouts: JSON.parse(s.calloutsJson || "[]"),
      keyframeUrl: s.activeKeyframeVersionId
        ? assetById.get(s.activeKeyframeVersionId)?.publicUrl || null
        : null,
      keyframeVersions: projectAssets.filter(
        (a) => a.sceneId === s.id && a.assetType === "keyframe_image"
      ),
    })),
    assets: projectAssets,
    compliance: compliance
      ? {
          id: compliance.id,
          projectId: compliance.projectId,
          overallRisk: compliance.overallRisk,
          platformScores: JSON.parse(compliance.platformScoresJson || "[]"),
          flaggedPhrases: JSON.parse(compliance.flaggedPhrasesJson || "[]"),
          requiresEduDisclaimer: compliance.requiresEduDisclaimer,
          visualSafetyNotes: compliance.visualSafetyNotes,
          createdAt: compliance.createdAt,
        }
      : null,
    jobs: projectJobs,
    alignmentWords,
    preFlightCosts: {
      gate1: calculatePreFlightCost(id, "gate_1_to_keyframes"),
      gate2: calculatePreFlightCost(id, "gate_2_to_production"),
      gate3: calculatePreFlightCost(id, "gate_3_to_export"),
    },
  });
}

const patchSchema = z.object({
  title: z.string().min(3).max(160).optional(),
  selectedHook: z.string().max(400).optional(),
  bgmTrack: z.string().max(120).optional(),
  requiresEduDisclaimer: z.boolean().optional(),
  exportMetadata: z.record(z.string(), z.unknown()).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = getDb();
  const existing = db
    .select()
    .from(schema.projects)
    .where(eq(schema.projects.id, id))
    .get();
  if (!existing) {
    return NextResponse.json({ error: "Proyek tidak ditemukan." }, { status: 404 });
  }

  const json = await req.json();
  const parsed = patchSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Payload tidak valid." }, { status: 400 });
  }

  const updates: Partial<typeof schema.projects.$inferInsert> = {
    updatedAt: new Date().toISOString(),
  };

  if (parsed.data.title !== undefined) updates.title = parsed.data.title;
  if (parsed.data.selectedHook !== undefined)
    updates.selectedHook = parsed.data.selectedHook;
  if (parsed.data.bgmTrack !== undefined) updates.bgmTrack = parsed.data.bgmTrack;
  if (parsed.data.exportMetadata !== undefined) {
    updates.exportMetadataJson = JSON.stringify(parsed.data.exportMetadata);
  }

  db.update(schema.projects).set(updates).where(eq(schema.projects.id, id)).run();

  if (parsed.data.requiresEduDisclaimer !== undefined) {
    const latestComp = db
      .select()
      .from(schema.complianceReports)
      .where(eq(schema.complianceReports.projectId, id))
      .orderBy(desc(schema.complianceReports.createdAt))
      .get();
    if (latestComp) {
      db.update(schema.complianceReports)
        .set({ requiresEduDisclaimer: parsed.data.requiresEduDisclaimer })
        .where(eq(schema.complianceReports.id, latestComp.id))
        .run();
    }
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = getDb();
  const existing = db
    .select()
    .from(schema.projects)
    .where(eq(schema.projects.id, id))
    .get();
  if (!existing) {
    return NextResponse.json({ error: "Proyek tidak ditemukan." }, { status: 404 });
  }
  db.delete(schema.projects).where(eq(schema.projects.id, id)).run();
  return NextResponse.json({ ok: true });
}
