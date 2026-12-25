import { NextResponse } from "next/server";
import { z } from "zod";
import { regenerateSingleSceneKeyframe } from "@/lib/pipeline/orchestrator";

export const dynamic = "force-dynamic";

const regenSchema = z.object({
  visualPrompt: z.string().max(1000).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const parsed = regenSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Prompt tidak valid." }, { status: 400 });
    }
    const result = await regenerateSingleSceneKeyframe(id, parsed.data.visualPrompt);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal regenerasi scene.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
