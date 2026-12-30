export type TopicCategory =
  | "sipil"
  | "mekanik"
  | "persenjataan_sejarah"
  | "energi"
  | "infrastruktur"
  | "alam";

export type SensitivityLevel = "standard" | "cautious" | "high_scrutiny";

export type FormatType = "short_9_16" | "long_16_9" | "carousel_4_5";

export type ProjectStage =
  | "scout"
  | "research"
  | "script"
  | "gate_1"
  | "keyframe"
  | "gate_2"
  | "production"
  | "assembly"
  | "gate_3"
  | "done";

export type AgentRole =
  | "scout"
  | "researcher"
  | "scriptwriter"
  | "cutaway_director"
  | "audio_engineer"
  | "assembler_qa";

export type MotionMode = "i2v" | "still_25d";

export type CameraMotion =
  | "slow_orbit"
  | "push_in"
  | "pull_out"
  | "pan_cutaway"
  | "static_pulse";

export type BeatType = "hook" | "context" | "mechanism" | "climax" | "outro";

export type AssetType =
  | "master_anchor"
  | "keyframe_image"
  | "i2v_clip"
  | "voiceover_audio"
  | "alignment_json"
  | "sfx_audio"
  | "final_mp4"
  | "cover_png";

export type JobStatus = "queued" | "running" | "succeeded" | "failed" | "canceled";

export type RiskLevel = "safe" | "caution" | "high_risk";

export type SafeZoneMode = "off" | "universal" | "tiktok" | "reels" | "shorts";

export interface CalloutPin {
  id: string;
  label: string;
  sublabel?: string;
  x: number; // 0..100 percentage
  y: number; // 0..100 percentage
  anchor: "top-left" | "top-right" | "bottom-left" | "bottom-right";
  appearAtMs: number;
}

export interface KnowledgeComponent {
  name: string;
  function: string;
  cutawayColor: string;
}

export interface MechanismStep {
  step: number;
  title: string;
  explanation: string;
}

export interface GlossaryItem {
  term: string;
  phoneticId: string;
  meaning: string;
}

export interface KnowledgePackData {
  research?: EditorialResearch;
  id: string;
  topicId: string;
  summaryId: string;
  components: KnowledgeComponent[];
  mechanismSteps: MechanismStep[];
  scaleAnalogies: string[];
  glossary: GlossaryItem[];
  verifiedFacts: string[];
  sources: string[];
  version: number;
}

export interface PlatformComplianceScore {
  platform: "tiktok" | "reels" | "shorts";
  label: string;
  risk: RiskLevel;
  notes: string;
}

export interface FlaggedPhrase {
  original: string;
  suggestion: string;
  reason: string;
}

export interface ComplianceReportData {
  id: string;
  projectId: string;
  overallRisk: RiskLevel;
  platformScores: PlatformComplianceScore[];
  flaggedPhrases: FlaggedPhrase[];
  requiresEduDisclaimer: boolean;
  visualSafetyNotes: string;
  createdAt: string;
}

export interface ExportMetadata {
  tiktokCaption: string;
  tiktokHashtags: string[];
  reelsCaption: string;
  reelsHashtags: string[];
  shortsTitle: string;
  shortsDescription: string;
  shortsTags: string[];
  coverHeadline: string;
}

export interface WordTimestamp {
  word: string;
  startMs: number;
  endMs: number;
  sceneOrder: number;
}

export interface AgentMeta {
  role: AgentRole;
  code: string;
  name: string;
  shortName: string;
  bgHex: string;
  textHex: string;
  stageOwner: string;
}

export const AGENT_ROSTER: AgentMeta[] = [
  {
    role: "scout",
    code: "01",
    name: "Topic Scout",
    shortName: "Scout",
    bgHex: "#f4f4f5",
    textHex: "#18181b",
    stageOwner: "Ideasi & Hook",
  },
  {
    role: "researcher",
    code: "02",
    name: "Tech Researcher",
    shortName: "Riset",
    bgHex: "#f4f4f5",
    textHex: "#18181b",
    stageOwner: "Knowledge Pack",
  },
  {
    role: "scriptwriter",
    code: "03",
    name: "Script & Storyboard",
    shortName: "Script",
    bgHex: "#f4f4f5",
    textHex: "#18181b",
    stageOwner: "Dual-Script ID",
  },
  {
    role: "cutaway_director",
    code: "04",
    name: "3D Cutaway Director",
    shortName: "3D Cutaway",
    bgHex: "#f4f4f5",
    textHex: "#18181b",
    stageOwner: "Anchor & Motion",
  },
  {
    role: "audio_engineer",
    code: "05",
    name: "Audio & Voiceover",
    shortName: "Audio ID",
    bgHex: "#f4f4f5",
    textHex: "#18181b",
    stageOwner: "VO, Sync & SFX",
  },
  {
    role: "assembler_qa",
    code: "06",
    name: "Assembler & Compliance",
    shortName: "Render QA",
    bgHex: "#f4f4f5",
    textHex: "#18181b",
    stageOwner: "Render & Export",
  },
];

export const STAGE_LABELS: Record<ProjectStage, string> = {
  scout: "Agent 1: Topic Scout",
  research: "Agent 2: Tech Researcher",
  script: "Agent 3: Script & Storyboard",
  gate_1: "Gate 1: Review Fakta & Script",
  keyframe: "Agent 4A: 3D Keyframes",
  gate_2: "Gate 2: Inspeksi 3D Cutaway",
  production: "Agent 4B & 5: Video + Audio ID",
  assembly: "Agent 6: Assembly & Compliance",
  gate_3: "Gate 3: Preview & Safe Zone",
  done: "Simulasi selesai · JSON",
};

export const CATEGORY_LABELS: Record<TopicCategory, string> = {
  sipil: "Teknik Sipil",
  mekanik: "Mekanik & Mesin",
  persenjataan_sejarah: "Persenjataan & Sejarah",
  energi: "Energi & Kelistrikan",
  infrastruktur: "Infrastruktur Kota",
  alam: "Fenomena & Alam",
};

export interface ResearchSource {
  title: string;
  url: string;
  excerpt: string;
}
export interface ResearchScene {
  title: string;
  claim: string;
  source: number; // one-based index into the chosen sources
  evidence: string;
  displayText: string;
  ttsText: string;
  visualPrompt: string;
  label: string;
  supported: boolean;
  reason: string;
}

export interface ResearchResult {
  topic: string;
  model: string;
  generatedAt: string;
  sources: ResearchSource[];
  scenes: ResearchScene[];
}

export interface EditorialResearch extends ResearchResult {
  reviewedAt: string;
  // Original model text is retained alongside the most recent human review.
  reviewedScripts: Array<{ displayText: string; ttsText: string }>;
}
