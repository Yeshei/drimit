import {
  sqliteTable,
  text,
  integer,
  real,
} from "drizzle-orm/sqlite-core";

export const topics = sqliteTable("topics", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  slug: text("slug").notNull().unique(),
  category: text("category").notNull(),
  sensitivityLevel: text("sensitivity_level").notNull().default("standard"),
  hookOptionsJson: text("hook_options_json").notNull().default("[]"),
  status: text("status").notNull().default("idea"),
  createdAt: text("created_at").notNull(),
});

export const knowledgePacks = sqliteTable("knowledge_packs", {
  id: text("id").primaryKey(),
  topicId: text("topic_id")
    .notNull()
    .references(() => topics.id, { onDelete: "cascade" }),
  summaryId: text("summary_id").notNull(),
  componentsJson: text("components_json").notNull().default("[]"),
  mechanismStepsJson: text("mechanism_steps_json").notNull().default("[]"),
  scaleAnalogiesJson: text("scale_analogies_json").notNull().default("[]"),
  glossaryJson: text("glossary_json").notNull().default("[]"),
  verifiedFactsJson: text("verified_facts_json").notNull().default("[]"),
  sourcesJson: text("sources_json").notNull().default("[]"),
  version: integer("version").notNull().default(1),
  createdAt: text("created_at").notNull(),
});

export const styleBibles = sqliteTable("style_bibles", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  lightingPrompt: text("lighting_prompt").notNull(),
  materialRulesJson: text("material_rules_json").notNull().default("{}"),
  cameraRules: text("camera_rules").notNull(),
  negativePrompt: text("negative_prompt").notNull(),
  calloutThemeJson: text("callout_theme_json").notNull().default("{}"),
  subtitleStyleJson: text("subtitle_style_json").notNull().default("{}"),
  defaultVoiceId: text("default_voice_id").notNull(),
  isDefault: integer("is_default", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at").notNull(),
});

export const projects = sqliteTable("projects", {
  id: text("id").primaryKey(),
  topicId: text("topic_id")
    .notNull()
    .references(() => topics.id, { onDelete: "cascade" }),
  knowledgePackId: text("knowledge_pack_id").references(() => knowledgePacks.id),
  styleBibleId: text("style_bible_id")
    .notNull()
    .references(() => styleBibles.id),
  formatType: text("format_type").notNull().default("short_9_16"),
  title: text("title").notNull(),
  selectedHook: text("selected_hook").notNull().default(""),
  targetDurationSec: integer("target_duration_sec").notNull().default(55),
  currentStage: text("current_stage").notNull().default("scout"),
  masterAnchorAssetId: text("master_anchor_asset_id"),
  masterVoAssetId: text("master_vo_asset_id"),
  alignmentAssetId: text("alignment_asset_id"),
  finalRenderAssetId: text("final_render_asset_id"),
  coverAssetId: text("cover_asset_id"),
  bgmTrack: text("bgm_track").notNull().default("mechanical-pulse-110bpm"),
  estimatedCostUsd: real("estimated_cost_usd").notNull().default(0),
  actualCostUsd: real("actual_cost_usd").notNull().default(0),
  exportMetadataJson: text("export_metadata_json").notNull().default("{}"),
  version: integer("version").notNull().default(1),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const scenes = sqliteTable("scenes", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  sceneOrder: integer("scene_order").notNull(),
  beatType: text("beat_type").notNull().default("mechanism"),
  title: text("title").notNull(),
  displayText: text("display_text").notNull(),
  ttsText: text("tts_text").notNull(),
  targetDurationMs: integer("target_duration_ms").notNull().default(7000),
  actualDurationMs: integer("actual_duration_ms"),
  visualPrompt: text("visual_prompt").notNull(),
  cameraMotion: text("camera_motion").notNull().default("push_in"),
  motionMode: text("motion_mode").notNull().default("still_25d"),
  calloutsJson: text("callouts_json").notNull().default("[]"),
  sfxCuePrompt: text("sfx_cue_prompt").notNull().default(""),
  activeKeyframeVersionId: text("active_keyframe_version_id"),
  activeClipVersionId: text("active_clip_version_id"),
  activeSfxVersionId: text("active_sfx_version_id"),
  approvalStatus: text("approval_status").notNull().default("pending"),
});

export const assetVersions = sqliteTable("asset_versions", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  sceneId: text("scene_id"),
  assetType: text("asset_type").notNull(),
  versionNum: integer("version_num").notNull().default(1),
  storageKey: text("storage_key").notNull(),
  mimeType: text("mime_type").notNull(),
  durationMs: integer("duration_ms"),
  providerId: text("provider_id").notNull(),
  modelId: text("model_id").notNull(),
  promptSnapshotJson: text("prompt_snapshot_json").notNull().default("{}"),
  costUsd: real("cost_usd").notNull().default(0),
  createdAt: text("created_at").notNull(),
});

export const jobs = sqliteTable("jobs", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  sceneId: text("scene_id"),
  agentRole: text("agent_role").notNull(),
  jobType: text("job_type").notNull(),
  status: text("status").notNull().default("queued"),
  progressPct: integer("progress_pct").notNull().default(0),
  idempotencyKey: text("idempotency_key").notNull(),
  attempts: integer("attempts").notNull().default(0),
  maxAttempts: integer("max_attempts").notNull().default(3),
  payloadJson: text("payload_json").notNull().default("{}"),
  resultJson: text("result_json").notNull().default("{}"),
  errorMessage: text("error_message"),
  costUsd: real("cost_usd").notNull().default(0),
  startedAt: text("started_at"),
  finishedAt: text("finished_at"),
  createdAt: text("created_at").notNull(),
});

export const complianceReports = sqliteTable("compliance_reports", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  overallRisk: text("overall_risk").notNull().default("safe"),
  platformScoresJson: text("platform_scores_json").notNull().default("[]"),
  flaggedPhrasesJson: text("flagged_phrases_json").notNull().default("[]"),
  requiresEduDisclaimer: integer("requires_edu_disclaimer", {
    mode: "boolean",
  })
    .notNull()
    .default(false),
  visualSafetyNotes: text("visual_safety_notes").notNull().default(""),
  createdAt: text("created_at").notNull(),
});

export const providerConfigs = sqliteTable("provider_configs", {
  id: text("id").primaryKey(),
  capability: text("capability").notNull().unique(),
  providerName: text("provider_name").notNull(),
  modelName: text("model_name").notNull(),
  apiKeyValue: text("api_key_value").notNull().default(""),
  unitCostUsd: real("unit_cost_usd").notNull().default(0),
  unitLabel: text("unit_label").notNull().default("per call"),
  isMockMode: integer("is_mock_mode", { mode: "boolean" })
    .notNull()
    .default(true),
  hardBudgetCapUsd: real("hard_budget_cap_usd").notNull().default(5.0),
  updatedAt: text("updated_at").notNull(),
});
