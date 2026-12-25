import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import * as schema from "@/db/schema";

export const dynamic = "force-dynamic";

const calloutSchema = z.object({
  id: z.string(),
  label: z.string().min(1).max(40),
  sublabel: z.string().max(40).optional(),
  x: z.number().min(5).max(95),
  y: z.number().min(10).max(85),
  anchor: z.enum(["top-left", "top-right", "bottom-left", "bottom-right"]),
  appearAtMs: z.number().min(0).max(60000),
});

const patchSceneSchema = z.object({
  title: z.string().min(2).max(140).optional(),
  displayText: z.string().min(2).max(500).optional(),
  ttsText: z.string().min(2).max(600).optional(),
  visualPrompt: z.string().min(4).max(1000).optional(),
  targetDurationMs: z.number().min(2000).max(20000).optional(),
  motionMode: z.enum(["i2v", "still_25d"]).optional(),
  cameraMotion: z
    .enum(["slow_orbit", "push_in", "pull_out", "pan_cutaway", "static_pulse"])
    .optional(),
  sfxCuePrompt: z.string().max(300).optional(),
  approvalStatus: z.enum(["pending", "approved", "needs_regen"]).optional(),
  activeKeyframeVersionId: z.string().optional(),
  callouts: z.array(calloutSchema).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = getDb();
  const existing = db.select().from(schema.scenes).where(eq(schema.scenes.id, id)).get();
  if (!existing) {
    return NextResponse.json({ error: "Scene tidak ditemukan." }, { status: 404 });
  }

  const body = await req.json();
  const parsed = patchSceneSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data scene tidak valid.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const updates: Partial<typeof schema.scenes.$inferInsert> = {};
  if (parsed.data.title !== undefined) updates.title = parsed.data.title;
  if (parsed.data.displayText !== undefined) updates.displayText = parsed.data.displayText;
  if (parsed.data.ttsText !== undefined) updates.ttsText = parsed.data.ttsText;
  if (parsed.data.visualPrompt !== undefined) updates.visualPrompt = parsed.data.visualPrompt;
  if (parsed.data.targetDurationMs !== undefined)
    updates.targetDurationMs = parsed.data.targetDurationMs;
  if (parsed.data.motionMode !== undefined) updates.motionMode = parsed.data.motionMode;
  if (parsed.data.cameraMotion !== undefined) updates.cameraMotion = parsed.data.cameraMotion;
  if (parsed.data.sfxCuePrompt !== undefined) updates.sfxCuePrompt = parsed.data.sfxCuePrompt;
  if (parsed.data.approvalStatus !== undefined)
    updates.approvalStatus = parsed.data.approvalStatus;
  if (parsed.data.activeKeyframeVersionId !== undefined)
    updates.activeKeyframeVersionId = parsed.data.activeKeyframeVersionId;
  if (parsed.data.callouts !== undefined)
    updates.calloutsJson = JSON.stringify(parsed.data.callouts);

  db.update(schema.scenes).set(updates).where(eq(schema.scenes.id, id)).run();

  // Recalculate project total duration if scene duration changed
  if (parsed.data.targetDurationMs !== undefined) {
    const siblings = db
      .select()
      .from(schema.scenes)
      .where(eq(schema.scenes.projectId, existing.projectId))
      .all();
    const totalSec = Math.round(
      siblings.reduce((acc, s) => acc + s.targetDurationMs, 0) / 1000
    );
    db.update(schema.projects)
      .set({ targetDurationSec: totalSec, updatedAt: new Date().toISOString() })
      .where(eq(schema.projects.id, existing.projectId))
      .run();
  }

  return NextResponse.json({ ok: true });
}
