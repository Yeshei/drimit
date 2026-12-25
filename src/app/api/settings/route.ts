import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import * as schema from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = getDb();
  const rows = db.select().from(schema.providerConfigs).all();
  return NextResponse.json({
    providerConfigs: rows.map((r) => ({
      ...r,
      hasApiKey: r.apiKeyValue.trim().length > 0,
      apiKeyValue: r.apiKeyValue.trim().length > 0 ? "••••••••••••" : "",
    })),
  });
}

const patchSettingsSchema = z.object({
  globalMockMode: z.boolean().optional(),
  hardBudgetCapUsd: z.number().min(0.5).max(100).optional(),
  capabilityUpdate: z
    .object({
      capability: z.enum(["llm", "image", "video", "tts", "sfx"]),
      providerName: z.string().min(2).max(80),
      modelName: z.string().min(2).max(100),
      apiKeyValue: z.string().max(300).optional(),
      unitCostUsd: z.number().min(0).max(20),
    })
    .optional(),
});

export async function PATCH(req: Request) {
  const db = getDb();
  const body = await req.json();
  const parsed = patchSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Pengaturan tidak valid." }, { status: 400 });
  }

  const now = new Date().toISOString();

  if (parsed.data.globalMockMode !== undefined) {
    db.update(schema.providerConfigs)
      .set({ isMockMode: parsed.data.globalMockMode, updatedAt: now })
      .run();
  }

  if (parsed.data.hardBudgetCapUsd !== undefined) {
    db.update(schema.providerConfigs)
      .set({ hardBudgetCapUsd: parsed.data.hardBudgetCapUsd, updatedAt: now })
      .run();
  }

  if (parsed.data.capabilityUpdate) {
    const cu = parsed.data.capabilityUpdate;
    const updates: Partial<typeof schema.providerConfigs.$inferInsert> = {
      providerName: cu.providerName,
      modelName: cu.modelName,
      unitCostUsd: cu.unitCostUsd,
      updatedAt: now,
    };
    if (cu.apiKeyValue !== undefined && !cu.apiKeyValue.startsWith("••••")) {
      updates.apiKeyValue = cu.apiKeyValue.trim();
    }
    db.update(schema.providerConfigs)
      .set(updates)
      .where(eq(schema.providerConfigs.capability, cu.capability))
      .run();
  }

  return NextResponse.json({ ok: true });
}
