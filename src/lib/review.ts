import type { EditorialResearch, ResearchResult } from "../types/studio";

type Script = { displayText: string; ttsText: string };

export function reviewIsCurrent(research: EditorialResearch, scenes: Script[]) {
  return (
    research.reviewedScripts.length === scenes.length &&
    scenes.every(
      (s, i) =>
        research.reviewedScripts[i]?.displayText === s.displayText &&
        research.reviewedScripts[i]?.ttsText === s.ttsText,
    )
  );
}

export function validateResearch(result: ResearchResult, topic: string) {
  if (
    result.topic !== topic.replace(/\s+/g, " ").trim() ||
    result.scenes.length !== 6 ||
    result.sources.length < 2 ||
    result.sources.length > 4 ||
    new Set(result.scenes.map((s) => s.source)).size < 2 ||
    result.sources.some((s) => !/^https:\/\//i.test(s.url)) ||
    result.scenes.some(
      (s) =>
        s.supported !== true ||
        !Number.isInteger(s.source) ||
        !s.displayText?.trim() ||
        !s.ttsText?.trim() ||
        !s.claim?.trim() ||
        !s.evidence ||
        s.evidence.length < 25 ||
        !result.sources[s.source - 1]?.excerpt.includes(s.evidence),
    )
  ) {
    throw new Error("Draf belum memiliki bukti yang sesuai untuk seluruh scene.");
  }
}
