import { getDb } from "@/db";
import * as schema from "@/db/schema";
import { eq } from "drizzle-orm";

export interface PreFlightCostEstimate {
  isMockMode: boolean;
  stageAction: "gate_1_to_keyframes" | "gate_2_to_production" | "gate_3_to_export";
  estimatedLiveUsd: number;
  actualChargedUsd: number;
  hardBudgetCapUsd: number;
  exceedsCap: boolean;
  breakdown: Array<{
    label: string;
    quantity: number;
    unitCostUsd: number;
    subtotalLiveUsd: number;
  }>;
}

export function calculatePreFlightCost(
  projectId: string,
  stageAction: PreFlightCostEstimate["stageAction"]
): PreFlightCostEstimate {
  const db = getDb();
  const configs = db.select().from(schema.providerConfigs).all();
  const projectScenes = db
    .select()
    .from(schema.scenes)
    .where(eq(schema.scenes.projectId, projectId))
    .all();

  const cfgMap = new Map(configs.map((c) => [c.capability, c]));
  const isMockMode = configs.every((c) => c.isMockMode);
  const hardBudgetCapUsd = cfgMap.get("llm")?.hardBudgetCapUsd ?? 5.0;

  const breakdown: PreFlightCostEstimate["breakdown"] = [];

  if (stageAction === "gate_1_to_keyframes") {
    const imgUnit = cfgMap.get("image")?.unitCostUsd ?? 0.04;
    const count = projectScenes.length;
    breakdown.push({
      label: "Master Style Anchor 3D Cutaway",
      quantity: 1,
      unitCostUsd: imgUnit,
      subtotalLiveUsd: Number(imgUnit.toFixed(3)),
    });
    breakdown.push({
      label: "Keyframe 3D Cutaway per Scene",
      quantity: count,
      unitCostUsd: imgUnit,
      subtotalLiveUsd: Number((count * imgUnit).toFixed(3)),
    });
  } else if (stageAction === "gate_2_to_production") {
    const videoUnit = cfgMap.get("video")?.unitCostUsd ?? 0.28;
    const ttsUnit = cfgMap.get("tts")?.unitCostUsd ?? 0.08;
    const sfxUnit = cfgMap.get("sfx")?.unitCostUsd ?? 0.02;

    const i2vCount = projectScenes.filter((s) => s.motionMode === "i2v").length;
    const stillCount = projectScenes.filter((s) => s.motionMode === "still_25d").length;
    const sfxCount = projectScenes.filter((s) => s.sfxCuePrompt.trim().length > 0).length;

    breakdown.push({
      label: "Klip AI Image-to-Video (Hero Scene)",
      quantity: i2vCount,
      unitCostUsd: videoUnit,
      subtotalLiveUsd: Number((i2vCount * videoUnit).toFixed(3)),
    });
    breakdown.push({
      label: "Animasi 2.5D Remotion (Detail Scene)",
      quantity: stillCount,
      unitCostUsd: 0,
      subtotalLiveUsd: 0,
    });
    breakdown.push({
      label: "Master Voiceover Indonesia + Word Sync",
      quantity: 1,
      unitCostUsd: ttsUnit,
      subtotalLiveUsd: Number(ttsUnit.toFixed(3)),
    });
    breakdown.push({
      label: "SFX Mekanikal per Scene",
      quantity: sfxCount,
      unitCostUsd: sfxUnit,
      subtotalLiveUsd: Number((sfxCount * sfxUnit).toFixed(3)),
    });
  } else {
    breakdown.push({
      label: "Render Lokal Remotion 1080x1920 + Cover",
      quantity: 1,
      unitCostUsd: 0,
      subtotalLiveUsd: 0,
    });
  }

  const estimatedLiveUsd = Number(
    breakdown.reduce((acc, item) => acc + item.subtotalLiveUsd, 0).toFixed(3)
  );
  const actualChargedUsd = isMockMode ? 0 : estimatedLiveUsd;

  return {
    isMockMode,
    stageAction,
    estimatedLiveUsd,
    actualChargedUsd,
    hardBudgetCapUsd,
    exceedsCap: !isMockMode && actualChargedUsd > hardBudgetCapUsd,
    breakdown,
  };
}
