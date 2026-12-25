import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import {
  createTopicAndLaunchProject,
  runScoutDiscovery,
} from "@/lib/pipeline/orchestrator";
import { localStorageAdapter } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = getDb();

  const allProjects = db
    .select()
    .from(schema.projects)
    .orderBy(desc(schema.projects.updatedAt))
    .all();

  const allTopics = db
    .select()
    .from(schema.topics)
    .orderBy(desc(schema.topics.createdAt))
    .all();

  const allStyles = db.select().from(schema.styleBibles).all();
  const allProviders = db.select().from(schema.providerConfigs).all();
  const recentJobs = db
    .select()
    .from(schema.jobs)
    .orderBy(desc(schema.jobs.createdAt))
    .limit(30)
    .all();

  const allAssets = db
    .select()
    .from(schema.assetVersions)
    .orderBy(desc(schema.assetVersions.createdAt))
    .all()
    .map((a) => ({
      ...a,
      publicUrl: localStorageAdapter.getPublicUrl(a.storageKey),
    }));

  const allScenes = db.select().from(schema.scenes).all();
  const sceneCountByProject = new Map<string, { total: number; i2v: number }>();
  for (const s of allScenes) {
    const entry = sceneCountByProject.get(s.projectId) || { total: 0, i2v: 0 };
    entry.total += 1;
    if (s.motionMode === "i2v") entry.i2v += 1;
    sceneCountByProject.set(s.projectId, entry);
  }

  const topicMap = new Map(allTopics.map((t) => [t.id, t]));
  const assetMap = new Map(allAssets.map((a) => [a.id, a]));

  const projectsEnriched = allProjects.map((p) => {
    const topic = topicMap.get(p.topicId);
    const counts = sceneCountByProject.get(p.id) || { total: 0, i2v: 0 };
    const anchor = p.masterAnchorAssetId ? assetMap.get(p.masterAnchorAssetId) : null;
    return {
      ...p,
      category: topic?.category || "mekanik",
      sensitivityLevel: topic?.sensitivityLevel || "standard",
      sceneCount: counts.total,
      i2vCount: counts.i2v,
      anchorUrl: anchor?.publicUrl || null,
    };
  });

  const isMockMode = allProviders.every((p) => p.isMockMode);

  return NextResponse.json({
    isMockMode,
    projects: projectsEnriched,
    topics: allTopics.map((t) => ({
      ...t,
      hookOptions: JSON.parse(t.hookOptionsJson || "[]"),
    })),
    styleBibles: allStyles.map((s) => ({
      ...s,
      materialRules: JSON.parse(s.materialRulesJson || "{}"),
      calloutTheme: JSON.parse(s.calloutThemeJson || "{}"),
      subtitleStyle: JSON.parse(s.subtitleStyleJson || "{}"),
    })),
    providerConfigs: allProviders.map((p) => ({
      ...p,
      hasApiKey: p.apiKeyValue.trim().length > 0,
      apiKeyValue: p.apiKeyValue.trim().length > 0 ? "••••••••••••" : "",
    })),
    recentJobs,
    assets: allAssets,
  });
}

const createBodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("scout"),
  }),
  z.object({
    action: z.literal("launch_project"),
    topicId: z.string().optional(),
    title: z.string().min(4).max(160).optional(),
    category: z
      .enum([
        "sipil",
        "mekanik",
        "persenjataan_sejarah",
        "energi",
        "infrastruktur",
        "alam",
      ])
      .optional(),
    styleBibleId: z.string().optional(),
    formatType: z.enum(["short_9_16", "long_16_9", "carousel_4_5"]).optional(),
  }),
]);

export async function POST(req: Request) {
  try {
    const json = await req.json();
    const parsed = createBodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Input tidak valid.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    if (parsed.data.action === "scout") {
      const ideas = await runScoutDiscovery();
      return NextResponse.json({ ok: true, created: ideas });
    }

    const result = await createTopicAndLaunchProject(parsed.data);
    return NextResponse.json({ ok: true, projectId: result.projectId });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Terjadi kesalahan server.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
