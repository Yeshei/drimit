import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import * as schema from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = getDb();
  const rows = db.select().from(schema.styleBibles).all();
  return NextResponse.json({
    styleBibles: rows.map((r) => ({
      ...r,
      materialRules: JSON.parse(r.materialRulesJson || "{}"),
      calloutTheme: JSON.parse(r.calloutThemeJson || "{}"),
      subtitleStyle: JSON.parse(r.subtitleStyleJson || "{}"),
    })),
  });
}

const createStyleSchema = z.object({
  name: z.string().min(3).max(80),
  description: z.string().min(6).max(300),
  lightingPrompt: z.string().min(4).max(400),
  cameraRules: z.string().min(4).max(400),
  negativePrompt: z.string().min(4).max(400),
  defaultVoiceId: z.string().min(2).max(100),
  setDefault: z.boolean().optional(),
});

export async function POST(req: Request) {
  const db = getDb();
  const body = await req.json();
  const parsed = createStyleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data Style Bible belum lengkap.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  if (parsed.data.setDefault) {
    db.update(schema.styleBibles).set({ isDefault: false }).run();
  }

  const id = `style-${crypto.randomBytes(4).toString("hex")}`;
  db.insert(schema.styleBibles)
    .values({
      id,
      name: parsed.data.name,
      description: parsed.data.description,
      lightingPrompt: parsed.data.lightingPrompt,
      materialRulesJson: JSON.stringify({
        strukturUtama: "Brushed aluminum & matte concrete",
        aksenMekanis: "Ember #fb4903 & Electric Blue #4da2ff",
      }),
      cameraRules: parsed.data.cameraRules,
      negativePrompt: parsed.data.negativePrompt,
      calloutThemeJson: JSON.stringify({ pillBg: "#ffffff", border: "#000000" }),
      subtitleStyleJson: JSON.stringify({ font: "Inter Bold", activeHighlight: "#ffd731" }),
      defaultVoiceId: parsed.data.defaultVoiceId,
      isDefault: Boolean(parsed.data.setDefault),
      createdAt: new Date().toISOString(),
    })
    .run();

  return NextResponse.json({ ok: true, id });
}

const patchStyleSchema = z.object({
  id: z.string(),
  setDefault: z.boolean().optional(),
  lightingPrompt: z.string().min(4).max(400).optional(),
  cameraRules: z.string().min(4).max(400).optional(),
  negativePrompt: z.string().min(4).max(400).optional(),
});

export async function PATCH(req: Request) {
  const db = getDb();
  const body = await req.json();
  const parsed = patchStyleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Payload tidak valid." }, { status: 400 });
  }

  if (parsed.data.setDefault) {
    db.update(schema.styleBibles).set({ isDefault: false }).run();
  }

  const updates: Partial<typeof schema.styleBibles.$inferInsert> = {};
  if (parsed.data.setDefault !== undefined) updates.isDefault = parsed.data.setDefault;
  if (parsed.data.lightingPrompt !== undefined)
    updates.lightingPrompt = parsed.data.lightingPrompt;
  if (parsed.data.cameraRules !== undefined) updates.cameraRules = parsed.data.cameraRules;
  if (parsed.data.negativePrompt !== undefined)
    updates.negativePrompt = parsed.data.negativePrompt;

  db.update(schema.styleBibles)
    .set(updates)
    .where(eq(schema.styleBibles.id, parsed.data.id))
    .run();

  return NextResponse.json({ ok: true });
}
