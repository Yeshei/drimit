import { NextResponse } from "next/server";
import { z } from "zod";
import {
  approveGate1AndGenerateKeyframes,
  approveGate2AndRunProduction,
  approveGate3AndFinalizeExport,
} from "@/lib/pipeline/orchestrator";

export const dynamic = "force-dynamic";

const advanceSchema = z.object({
  gate: z.enum(["gate_1", "gate_2", "gate_3"]),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = advanceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Gate tidak valid." }, { status: 400 });
    }

    if (parsed.data.gate === "gate_1") {
      await approveGate1AndGenerateKeyframes(id);
    } else if (parsed.data.gate === "gate_2") {
      await approveGate2AndRunProduction(id);
    } else if (parsed.data.gate === "gate_3") {
      await approveGate3AndFinalizeExport(id);
    }

    return NextResponse.json({ ok: true, gate: parsed.data.gate });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memproses gate.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
