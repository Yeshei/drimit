import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";
import {
  generateCutawayMockSvg,
  localStorageAdapter,
} from "@/lib/storage";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "drimit.db");

function initializeSchema(sqlite: Database.Database) {
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS topics (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      sensitivity_level TEXT NOT NULL DEFAULT 'standard',
      hook_options_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'idea',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS knowledge_packs (
      id TEXT PRIMARY KEY,
      topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
      summary_id TEXT NOT NULL,
      components_json TEXT NOT NULL DEFAULT '[]',
      mechanism_steps_json TEXT NOT NULL DEFAULT '[]',
      scale_analogies_json TEXT NOT NULL DEFAULT '[]',
      glossary_json TEXT NOT NULL DEFAULT '[]',
      verified_facts_json TEXT NOT NULL DEFAULT '[]',
      sources_json TEXT NOT NULL DEFAULT '[]',
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS style_bibles (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      lighting_prompt TEXT NOT NULL,
      material_rules_json TEXT NOT NULL DEFAULT '{}',
      camera_rules TEXT NOT NULL,
      negative_prompt TEXT NOT NULL,
      callout_theme_json TEXT NOT NULL DEFAULT '{}',
      subtitle_style_json TEXT NOT NULL DEFAULT '{}',
      default_voice_id TEXT NOT NULL,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
      knowledge_pack_id TEXT REFERENCES knowledge_packs(id),
      style_bible_id TEXT NOT NULL REFERENCES style_bibles(id),
      format_type TEXT NOT NULL DEFAULT 'short_9_16',
      title TEXT NOT NULL,
      selected_hook TEXT NOT NULL DEFAULT '',
      target_duration_sec INTEGER NOT NULL DEFAULT 55,
      current_stage TEXT NOT NULL DEFAULT 'scout',
      master_anchor_asset_id TEXT,
      master_vo_asset_id TEXT,
      alignment_asset_id TEXT,
      final_render_asset_id TEXT,
      cover_asset_id TEXT,
      bgm_track TEXT NOT NULL DEFAULT 'mechanical-pulse-110bpm',
      estimated_cost_usd REAL NOT NULL DEFAULT 0,
      actual_cost_usd REAL NOT NULL DEFAULT 0,
      export_metadata_json TEXT NOT NULL DEFAULT '{}',
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS scenes (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      scene_order INTEGER NOT NULL,
      beat_type TEXT NOT NULL DEFAULT 'mechanism',
      title TEXT NOT NULL,
      display_text TEXT NOT NULL,
      tts_text TEXT NOT NULL,
      target_duration_ms INTEGER NOT NULL DEFAULT 7000,
      actual_duration_ms INTEGER,
      visual_prompt TEXT NOT NULL,
      camera_motion TEXT NOT NULL DEFAULT 'push_in',
      motion_mode TEXT NOT NULL DEFAULT 'still_25d',
      callouts_json TEXT NOT NULL DEFAULT '[]',
      sfx_cue_prompt TEXT NOT NULL DEFAULT '',
      active_keyframe_version_id TEXT,
      active_clip_version_id TEXT,
      active_sfx_version_id TEXT,
      approval_status TEXT NOT NULL DEFAULT 'pending'
    );

    CREATE TABLE IF NOT EXISTS asset_versions (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      scene_id TEXT,
      asset_type TEXT NOT NULL,
      version_num INTEGER NOT NULL DEFAULT 1,
      storage_key TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      duration_ms INTEGER,
      provider_id TEXT NOT NULL,
      model_id TEXT NOT NULL,
      prompt_snapshot_json TEXT NOT NULL DEFAULT '{}',
      cost_usd REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      scene_id TEXT,
      agent_role TEXT NOT NULL,
      job_type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued',
      progress_pct INTEGER NOT NULL DEFAULT 0,
      idempotency_key TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 3,
      payload_json TEXT NOT NULL DEFAULT '{}',
      result_json TEXT NOT NULL DEFAULT '{}',
      error_message TEXT,
      cost_usd REAL NOT NULL DEFAULT 0,
      started_at TEXT,
      finished_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS compliance_reports (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      overall_risk TEXT NOT NULL DEFAULT 'safe',
      platform_scores_json TEXT NOT NULL DEFAULT '[]',
      flagged_phrases_json TEXT NOT NULL DEFAULT '[]',
      requires_edu_disclaimer INTEGER NOT NULL DEFAULT 0,
      visual_safety_notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS provider_configs (
      id TEXT PRIMARY KEY,
      capability TEXT NOT NULL UNIQUE,
      provider_name TEXT NOT NULL,
      model_name TEXT NOT NULL,
      api_key_value TEXT NOT NULL DEFAULT '',
      unit_cost_usd REAL NOT NULL DEFAULT 0,
      unit_label TEXT NOT NULL DEFAULT 'per call',
      is_mock_mode INTEGER NOT NULL DEFAULT 1,
      hard_budget_cap_usd REAL NOT NULL DEFAULT 5.0,
      updated_at TEXT NOT NULL
    );
  `);
}

function seedInitialData(db: ReturnType<typeof drizzle<typeof schema>>) {
  const existingStyles = db.select().from(schema.styleBibles).all();
  if (existingStyles.length > 0) return;

  const now = new Date().toISOString();

  // 1. Default Provider Configs (Mock / Dry-Run active by default = $0 spend)
  db.insert(schema.providerConfigs)
    .values([
      {
        id: "cfg-llm",
        capability: "llm",
        providerName: "Google Gemini",
        modelName: "gemini-2.5-pro",
        apiKeyValue: "",
        unitCostUsd: 0.03,
        unitLabel: "per proyek",
        isMockMode: true,
        hardBudgetCapUsd: 5.0,
        updatedAt: now,
      },
      {
        id: "cfg-image",
        capability: "image",
        providerName: "fal.ai (Flux Kontext)",
        modelName: "flux-pro-kontext",
        apiKeyValue: "",
        unitCostUsd: 0.04,
        unitLabel: "per keyframe",
        isMockMode: true,
        hardBudgetCapUsd: 5.0,
        updatedAt: now,
      },
      {
        id: "cfg-video",
        capability: "video",
        providerName: "fal.ai (Kling I2V)",
        modelName: "kling-2.1-pro",
        apiKeyValue: "",
        unitCostUsd: 0.28,
        unitLabel: "per klip 5 dtk",
        isMockMode: true,
        hardBudgetCapUsd: 5.0,
        updatedAt: now,
      },
      {
        id: "cfg-tts",
        capability: "tts",
        providerName: "ElevenLabs",
        modelName: "eleven_multilingual_v2",
        apiKeyValue: "",
        unitCostUsd: 0.08,
        unitLabel: "per 60 dtk VO",
        isMockMode: true,
        hardBudgetCapUsd: 5.0,
        updatedAt: now,
      },
      {
        id: "cfg-sfx",
        capability: "sfx",
        providerName: "ElevenLabs SFX",
        modelName: "sound-generation-v1",
        apiKeyValue: "",
        unitCostUsd: 0.02,
        unitLabel: "per SFX cue",
        isMockMode: true,
        hardBudgetCapUsd: 5.0,
        updatedAt: now,
      },
    ])
    .run();

  // 2. Style Bibles
  const defaultStyleId = "style-clay-metal-v1";
  db.insert(schema.styleBibles)
    .values([
      {
        id: defaultStyleId,
        name: "Cutaway Studio Clay-Metal v1",
        description:
          "Gaya 3D isometric cutaway bersih ala dokumenter teknik: pencahayaan studio lembut, potongan melintang tegas, warna penampang kontras untuk fluida dan tekanan.",
        lightingPrompt:
          "soft neutral studio key lighting, crisp ambient occlusion, clean light slate pedestal backdrop, high material readability",
        materialRulesJson: JSON.stringify({
          strukturBaja: "Brushed steel abu-abu terang (#cfd6de)",
          betonTanah: "Matte concrete & earth strata bertingkat",
          tekananPanas: "Ember orange (#fb4903) untuk ruang tekanan / gaya utama",
          fluidaUdara: "Electric blue (#4da2ff) untuk aliran air / hidrolik",
          komponenKunci: "Sunburst yellow (#ffd731) untuk titik penggerak",
        }),
        cameraRules:
          "3/4 isometric cutaway lens 50mm, zero extreme fisheye distortion, framing center-top agar bebas dari zona caption bawah 9:16",
        negativePrompt:
          "text, letters, numbers, watermark, blurry geometry, impossible gears, gore, dark muddy lighting, cluttered background",
        calloutThemeJson: JSON.stringify({
          pillBg: "#ffffff",
          border: "#000000",
          accentDot: "#fb4903",
        }),
        subtitleStyleJson: JSON.stringify({
          font: "Inter Bold",
          activeHighlight: "#ffd731",
          maxLines: 2,
          safeZoneY: 1320,
        }),
        defaultVoiceId: "id-doc-narrator-baritone",
        isDefault: true,
        createdAt: now,
      },
      {
        id: "style-blueprint-cad-v1",
        name: "Isometric Technical CAD v1",
        description:
          "Gaya penampang teknik semi-transparan dengan cangkang akrilik bening untuk memperlihatkan komponen internal yang sangat rapat seperti mekanisme jam atau mesin piston.",
        lightingPrompt:
          "bright clinical product studio lighting, clear acrylic cutaway shell with crisp specular edges",
        materialRulesJson: JSON.stringify({
          cangkangLuar: "Transparan frosted acrylic",
          komponenGerak: "Anodized aluminum & kuningan",
          titikKunci: "Voltage violet (#5c4ade) & Mint (#55db9c)",
        }),
        cameraRules:
          "macro cutaway 85mm tele lens, subtle slow orbit, fokus tinggi pada celah antar komponen",
        negativePrompt:
          "text, labels, low poly artifacts, broken mechanical linkage, neon glow, photorealistic blood or violence",
        calloutThemeJson: JSON.stringify({
          pillBg: "#dceeff",
          border: "#000000",
          accentDot: "#5c4ade",
        }),
        subtitleStyleJson: JSON.stringify({
          font: "Inter Bold",
          activeHighlight: "#55db9c",
          maxLines: 2,
          safeZoneY: 1320,
        }),
        defaultVoiceId: "id-doc-narrator-crisp",
        isDefault: false,
        createdAt: now,
      },
    ])
    .run();

  // 3. Curated Bank Topik (Real How-The-World-Works Topics)
  const topicTbmId = "topic-tbm-gorong";
  const topicFirearmId = "topic-mekanisme-senjata";
  const topicBuildingId = "topic-gedung-tmd";

  db.insert(schema.topics)
    .values([
      {
        id: topicTbmId,
        title: "Cara Mesin Bor Raksasa TBM Membuat Gorong-Gorong Bawah Kota Tanpa Meruntuhkan Gedung",
        slug: "cara-mesin-bor-tbm-gorong-gorong-bawah-kota",
        category: "infrastruktur",
        sensitivityLevel: "standard",
        hookOptionsJson: JSON.stringify([
          "Pernah mikir kenapa terowongan bawah tanah nggak bikin gedung di atasnya ambles?",
          "Di bawah jalanan yang macet, mesin seberat 4.000 ton ini menggali sambil memasang dinding beton sekaligus.",
          "Ini alasan gorong-gorong raksasa di bawah kota besar tidak pernah runtuh saat digali.",
        ]),
        status: "in_production",
        createdAt: now,
      },
      {
        id: topicFirearmId,
        title: "Cara Kerja Mekanisme Pelatuk dan Firing Pin pada Senjata Api Semi-Otomatis (Edukasi Mekanikal)",
        slug: "mekanisme-pelatuk-firing-pin-senjata-api-edukasi",
        category: "persenjataan_sejarah",
        sensitivityLevel: "high_scrutiny",
        hookOptionsJson: JSON.stringify([
          "Dalam sepersekian detik setelah pelatuk ditarik, enam komponen logam ini bekerja berurutan tanpa listrik.",
          "Bagaimana sebuah pegas kecil dan gas bertekanan tinggi bisa mengulang siklus mekanis secara otomatis?",
          "Bedah mekanisme cutaway: inilah urutan kerja murni fisika di dalam mekanisme recoil modern.",
        ]),
        status: "idea",
        createdAt: now,
      },
      {
        id: topicBuildingId,
        title: "Cara Gedung Pencakar Langit Menahan Gempa dengan Bandul Baja 660 Ton",
        slug: "cara-gedung-pencakar-langit-tahan-gempa-tmd",
        category: "sipil",
        sensitivityLevel: "standard",
        hookOptionsJson: JSON.stringify([
          "Kenapa ada bola baja raksasa seberat 660 ton digantung di puncak gedung pencakar langit?",
          "Saat gempa mengguncang, gedung tinggi justru sengaja dibuat bergoyang agar tidak patah.",
          "Rahasia di dalam lantai 87 gedung pencakar langit yang menahan terpaan angin topan dan gempa.",
        ]),
        status: "idea",
        createdAt: now,
      },
    ])
    .run();

  // 4. Pre-seeded Layer 1 Knowledge Pack for TBM
  const kpTbmId = "kp-tbm-v1";
  db.insert(schema.knowledgePacks)
    .values({
      id: kpTbmId,
      topicId: topicTbmId,
      summaryId:
        "Tunnel Boring Machine (TBM) menggali terowongan dan gorong-gorong raksasa menggunakan kepala bor berputar (cutterhead) bertekanan seimbang, mengangkut tanah lewat screw conveyor, lalu langsung memasang cincin beton pracetak di belakangnya sehingga tanah di permukaan kota tidak ambles.",
      componentsJson: JSON.stringify([
        {
          name: "Cutterhead (Kepala Bor Berputar)",
          function: "Memecah lapisan tanah dan batu menggunakan puluhan disc cutter baja keras.",
          cutawayColor: "#fb4903",
        },
        {
          name: "Earth Pressure Chamber",
          function: "Menjaga tekanan tanah di depan bor agar setara dengan tekanan permukaan sehingga jalan di atas tidak turun.",
          cutawayColor: "#ffd731",
        },
        {
          name: "Screw Conveyor",
          function: "Ulir raksasa yang membawa tanah galian keluar dari ruang bertekanan ke ban berjalan.",
          cutawayColor: "#55db9c",
        },
        {
          name: "Hydraulic Thrust Jacks",
          function: "Silinder hidrolik yang mendorong kepala bor maju dengan bertumpu pada cincin beton yang baru dipasang.",
          cutawayColor: "#4da2ff",
        },
        {
          name: "Precast Concrete Lining",
          function: "Segmen beton lengkung yang dirakit robot erector menjadi dinding gorong-gorong permanen.",
          cutawayColor: "#cccccc",
        },
      ]),
      mechanismStepsJson: JSON.stringify([
        {
          step: 1,
          title: "Pemotongan Muka Tanah",
          explanation: "Cutterhead berputar lambat namun bertorsi raksasa untuk menggerus tanah dan batuan.",
        },
        {
          step: 2,
          title: "Penyeimbangan Tekanan",
          explanation: "Ruang di belakang cutterhead menjaga tekanan tanah supaya struktur gedung di atas tetap stabil.",
        },
        {
          step: 3,
          title: "Evakuasi Tanah Galian",
          explanation: "Screw conveyor menarik lumpur dan pecahan batu ke ban berjalan menuju permukaan.",
        },
        {
          step: 4,
          title: "Pemasangan Cincin Beton",
          explanation: "Lengan hidrolik merakit 6 sampai 8 segmen beton pracetak membentuk tabung kedap air.",
        },
        {
          step: 5,
          title: "Dorongan Hidrolik Maju",
          explanation: "Silinder hidrolik mendorong dari dinding beton baru untuk melangkah maju sekitar 1,5 meter per siklus.",
        },
      ]),
      scaleAnalogiesJson: JSON.stringify([
        "Diameter kepala bor TBM kota bisa setara rumah 4 lantai (12 sampai 15 meter).",
        "Gaya dorong hidroliknya setara mengangkat lebih dari 100 pesawat penumpang sekaligus.",
      ]),
      glossaryJson: JSON.stringify([
        { term: "TBM", phoneticId: "ti-bi-em", meaning: "Tunnel Boring Machine, mesin bor terowongan otomatis." },
        { term: "Cutterhead", phoneticId: "ka-ter-hed", meaning: "Kepala pemotong bundar di ujung depan mesin bor." },
        { term: "Screw Conveyor", phoneticId: "skru kon-ve-yor", meaning: "Konveyor berbentuk ulir untuk mengeluarkan tanah galian." },
        { term: "Precast Concrete", phoneticId: "pri-kes kon-krit", meaning: "Segmen beton pracetak yang dibuat di pabrik lalu dirakit di terowongan." },
      ]),
      verifiedFactsJson: JSON.stringify([
        "TBM jenis Earth Pressure Balance (EPB) dirancang khusus untuk tanah lunak di bawah kota padat.",
        "Setiap cincin beton dilengkapi gasket karet elastomer agar gorong-gorong kedap terhadap air tanah.",
        "Kecepatan rata-rata penggalian TBM perkotaan berkisar 10 hingga 20 meter per hari tergantung jenis batuan.",
      ]),
      sourcesJson: JSON.stringify([
        "International Tunnelling and Underground Space Association (ITA-AITES) Technical Guidelines",
        "FHWA Technical Manual for Design and Construction of Road Tunnels",
      ]),
      version: 1,
      createdAt: now,
    })
    .run();

  // 5. Pre-seeded Sample Project at Gate 2 (ready to inspect right away!)
  const projId = "proj-tbm-short-01";
  const anchorKey = `projects/${projId}/master_anchor/v1.svg`;
  localStorageAdapter.saveFile(
    anchorKey,
    generateCutawayMockSvg({
      sceneOrder: 0,
      category: "infrastruktur",
      variantSeed: 1,
      accentHex: "#fb4903",
      secondaryHex: "#4da2ff",
      isMasterAnchor: true,
    })
  );

  const anchorAssetId = "asset-tbm-anchor-v1";

  db.insert(schema.projects)
    .values({
      id: projId,
      topicId: topicTbmId,
      knowledgePackId: kpTbmId,
      styleBibleId: defaultStyleId,
      formatType: "short_9_16",
      title: "Cara Mesin Bor TBM Membuat Gorong-Gorong Bawah Kota",
      selectedHook:
        "Pernah mikir kenapa terowongan bawah tanah nggak bikin gedung di atasnya ambles?",
      targetDurationSec: 52,
      currentStage: "gate_2",
      masterAnchorAssetId: anchorAssetId,
      bgmTrack: "mechanical-pulse-110bpm",
      estimatedCostUsd: 0.94,
      actualCostUsd: 0,
      exportMetadataJson: JSON.stringify({
        tiktokCaption:
          "Di bawah jalanan kota yang padat, mesin 4.000 ton ini menggali gorong-gorong sambil langsung memasang dinding beton. Pernah lihat wujud aslinya?",
        tiktokHashtags: ["#carakerja", "#tekniksipil", "#3dcutaway", "#edukasi", "#infrastruktur"],
        reelsCaption:
          "Bagaimana gorong-gorong raksasa digali tanpa bikin gedung di atasnya ambles? Ini cara kerja Tunnel Boring Machine (TBM) dari dalam. Simpan video ini buat referensi teknik.",
        reelsHashtags: ["#tekniksipil", "#mesinbor", "#howthingswork", "#rekayasa"],
        shortsTitle: "Cara Mesin Bor Raksasa Membuat Gorong-Gorong Bawah Kota (3D Cutaway)",
        shortsDescription:
          "Penjelasan 3D cutaway bagaimana Tunnel Boring Machine (TBM) menggali terowongan dan gorong-gorong perkotaan sambil menjaga tekanan tanah tetap seimbang.",
        shortsTags: ["TBM", "gorong-gorong", "cara kerja mesin", "teknik sipil", "3D cutaway"],
        coverHeadline: "CARA MESIN BOR BIKIN GORONG-GORONG BAWAH KOTA",
      }),
      version: 1,
      createdAt: now,
      updatedAt: now,
    })
    .run();

  db.insert(schema.assetVersions)
    .values({
      id: anchorAssetId,
      projectId: projId,
      sceneId: null,
      assetType: "master_anchor",
      versionNum: 1,
      storageKey: anchorKey,
      mimeType: "image/svg+xml",
      providerId: "mock-cutaway",
      modelId: "cutaway-svg-v1",
      promptSnapshotJson: JSON.stringify({ role: "Master Style Anchor TBM Cutaway" }),
      costUsd: 0,
      createdAt: now,
    })
    .run();

  const initialScenes = [
    {
      id: "scene-tbm-1",
      sceneOrder: 1,
      beatType: "hook",
      title: "Hook: Potongan Melintang Kota & TBM",
      displayText:
        "Pernah mikir kenapa penggalian gorong-gorong raksasa di bawah kota nggak bikin gedung di atasnya ambles?",
      ttsText:
        "Pernah mikir, kenapa penggalian gorong-gorong raksasa di bawah kota, nggak bikin gedung di atasnya ambles?",
      targetDurationMs: 7000,
      motionMode: "i2v",
      cameraMotion: "push_in",
      visualPrompt:
        "3D isometric cutaway of busy city asphalt and buildings above an underground Tunnel Boring Machine, brushed steel shield, clean soil strata layers, studio lighting, zero text",
      callouts: [
        {
          id: "c-1a",
          label: "MESIN BOR TBM",
          sublabel: "DIAMETER 12 METER",
          x: 68,
          y: 52,
          anchor: "top-right",
          appearAtMs: 1200,
        },
      ],
      sfxCuePrompt: "deep subterranean rumble and distant city ambience",
      accentHex: "#fb4903",
      secondaryHex: "#4da2ff",
    },
    {
      id: "scene-tbm-2",
      sceneOrder: 2,
      beatType: "mechanism",
      title: "Kepala Bor Cutterhead Berputar",
      displayText:
        "Di ujung depan, kepala bor berputar yang disebut cutterhead menggerus tanah dan batu dengan puluhan roda pemotong baja.",
      ttsText:
        "Di ujung depan, kepala bor berputar yang disebut ka-ter-hed, menggerus tanah dan batu dengan puluhan roda pemotong baja.",
      targetDurationMs: 8500,
      motionMode: "i2v",
      cameraMotion: "slow_orbit",
      visualPrompt:
        "Close-up 3D cutaway of rotating TBM cutterhead disc cutters crushing rock face, orange mechanical accent highlights, matte grey rock, studio lighting, zero text",
      callouts: [
        {
          id: "c-2a",
          label: "CUTTERHEAD",
          sublabel: "DISC CUTTER BAJA",
          x: 70,
          y: 48,
          anchor: "top-right",
          appearAtMs: 1000,
        },
      ],
      sfxCuePrompt: "heavy metallic steel grinding and stone crunching",
      accentHex: "#fb4903",
      secondaryHex: "#ffd731",
    },
    {
      id: "scene-tbm-3",
      sceneOrder: 3,
      beatType: "mechanism",
      title: "Ruang Penyeimbang Tekanan Tanah",
      displayText:
        "Kuncinya ada di ruang tekanan ini: tanah galian tidak langsung dikosongkan, tapi ditahan supaya tekanan ke atas tetap seimbang.",
      ttsText:
        "Kuncinya ada di ruang tekanan ini. Tanah galian tidak langsung dikosongkan, tapi ditahan supaya tekanan ke atas tetap seimbang.",
      targetDurationMs: 9000,
      motionMode: "still_25d",
      cameraMotion: "pan_cutaway",
      visualPrompt:
        "3D cross-section cutaway highlighting Earth Pressure Balance chamber filled with pressurized soil paste directly behind TBM face, yellow pressure indicators, zero text",
      callouts: [
        {
          id: "c-3a",
          label: "RUANG TEKANAN",
          sublabel: "PENYEIMBANG TANAH",
          x: 56,
          y: 46,
          anchor: "top-left",
          appearAtMs: 1400,
        },
      ],
      sfxCuePrompt: "pressurized hydraulic chamber hiss",
      accentHex: "#ffd731",
      secondaryHex: "#4da2ff",
    },
    {
      id: "scene-tbm-4",
      sceneOrder: 4,
      beatType: "mechanism",
      title: "Screw Conveyor Mengangkut Tanah",
      displayText:
        "Setelah tekanan aman, ulir raksasa screw conveyor menarik tanah galian keluar ke ban berjalan menuju permukaan.",
      ttsText:
        "Setelah tekanan aman, ulir raksasa skru kon-ve-yor menarik tanah galian keluar ke ban berjalan menuju permukaan.",
      targetDurationMs: 8500,
      motionMode: "still_25d",
      cameraMotion: "pan_cutaway",
      visualPrompt:
        "3D cutaway showing green mechanical screw conveyor helix transporting excavated dirt backwards through TBM body to conveyor belt, clean technical studio render, zero text",
      callouts: [
        {
          id: "c-4a",
          label: "SCREW CONVEYOR",
          sublabel: "ANGKUT TANAH GALIAN",
          x: 42,
          y: 52,
          anchor: "bottom-left",
          appearAtMs: 1100,
        },
      ],
      sfxCuePrompt: "steady mechanical auger rotation and gravel flow",
      accentHex: "#55db9c",
      secondaryHex: "#4da2ff",
    },
    {
      id: "scene-tbm-5",
      sceneOrder: 5,
      beatType: "climax",
      title: "Pemasangan Cincin Beton & Dorongan Hidrolik",
      displayText:
        "Di bagian belakang, lengan robot langsung merakit cincin beton kedap air. Lalu piston hidrolik mendorong dari beton itu agar mesin melaju maju.",
      ttsText:
        "Di bagian belakang, lengan robot langsung merakit cincin beton kedap air. Lalu piston hidrolik mendorong dari beton itu, agar mesin melaju maju.",
      targetDurationMs: 10500,
      motionMode: "i2v",
      cameraMotion: "push_in",
      visualPrompt:
        "3D cutaway of TBM erector arm placing precast concrete tunnel segments and blue hydraulic thrust jacks pushing forward against concrete ring, clean lighting, zero text",
      callouts: [
        {
          id: "c-5a",
          label: "CINCIN BETON",
          sublabel: "KEDAP AIR TANAH",
          x: 28,
          y: 44,
          anchor: "top-left",
          appearAtMs: 1000,
        },
        {
          id: "c-5b",
          label: "PISTON HIDROLIK",
          sublabel: "GAYA DORONG MAJU",
          x: 48,
          y: 62,
          anchor: "bottom-right",
          appearAtMs: 4200,
        },
      ],
      sfxCuePrompt: "heavy concrete block locking click followed by hydraulic piston push",
      accentHex: "#4da2ff",
      secondaryHex: "#5c4ade",
    },
    {
      id: "scene-tbm-6",
      sceneOrder: 6,
      beatType: "outro",
      title: "Penutup: Gorong-Gorong Permanen Siap Pakai",
      displayText:
        "Hasilnya, gorong-gorong raksasa terbentuk rapi di bawah tanah tanpa mengganggu lalu lintas di atasnya. Mau bedah mesin apa lagi?",
      ttsText:
        "Hasilnya, gorong-gorong raksasa terbentuk rapi di bawah tanah, tanpa mengganggu lalu lintas di atasnya. Mau bedah mesin apa lagi?",
      targetDurationMs: 8500,
      motionMode: "still_25d",
      cameraMotion: "pull_out",
      visualPrompt:
        "Wide 3D cutaway revealing completed clean underground concrete sewer tunnel with flowing water channel beneath calm city street above, studio daylight, zero text",
      callouts: [
        {
          id: "c-6a",
          label: "TEROWONGAN PERMANEN",
          sublabel: "TAHAN BEBAN KOTA",
          x: 50,
          y: 54,
          anchor: "top-right",
          appearAtMs: 900,
        },
      ],
      sfxCuePrompt: "clean water flow echo inside concrete tunnel",
      accentHex: "#55db9c",
      secondaryHex: "#4da2ff",
    },
  ];

  for (const s of initialScenes) {
    const keyframeKey = `projects/${projId}/keyframes/scene-${s.sceneOrder}-v1.svg`;
    localStorageAdapter.saveFile(
      keyframeKey,
      generateCutawayMockSvg({
        sceneOrder: s.sceneOrder,
        category: "infrastruktur",
        variantSeed: s.sceneOrder * 7,
        accentHex: s.accentHex,
        secondaryHex: s.secondaryHex,
      })
    );

    const kfAssetId = `asset-tbm-kf-${s.sceneOrder}-v1`;

    db.insert(schema.scenes)
      .values({
        id: s.id,
        projectId: projId,
        sceneOrder: s.sceneOrder,
        beatType: s.beatType,
        title: s.title,
        displayText: s.displayText,
        ttsText: s.ttsText,
        targetDurationMs: s.targetDurationMs,
        visualPrompt: s.visualPrompt,
        cameraMotion: s.cameraMotion,
        motionMode: s.motionMode,
        calloutsJson: JSON.stringify(s.callouts),
        sfxCuePrompt: s.sfxCuePrompt,
        activeKeyframeVersionId: kfAssetId,
        approvalStatus: s.sceneOrder <= 4 ? "approved" : "pending",
      })
      .run();

    db.insert(schema.assetVersions)
      .values({
        id: kfAssetId,
        projectId: projId,
        sceneId: s.id,
        assetType: "keyframe_image",
        versionNum: 1,
        storageKey: keyframeKey,
        mimeType: "image/svg+xml",
        providerId: "mock-cutaway",
        modelId: "cutaway-svg-v1",
        promptSnapshotJson: JSON.stringify({ visualPrompt: s.visualPrompt }),
        costUsd: 0,
        createdAt: now,
      })
      .run();
  }

  // Initial Compliance Report for TBM
  db.insert(schema.complianceReports)
    .values({
      id: "comp-tbm-1",
      projectId: projId,
      overallRisk: "safe",
      platformScoresJson: JSON.stringify([
        {
          platform: "tiktok",
          label: "TikTok",
          risk: "safe",
          notes: "Konten teknik sipil edukatif penuh, aman untuk distribusi FYP.",
        },
        {
          platform: "reels",
          label: "Instagram Reels",
          risk: "safe",
          notes: "Visual cutaway bersih tanpa pelanggaran pedoman komunitas.",
        },
        {
          platform: "shorts",
          label: "YouTube Shorts",
          risk: "safe",
          notes: "Ramah monetisasi dan cocok untuk kategori Pendidikan / Sains.",
        },
      ]),
      flaggedPhrasesJson: JSON.stringify([]),
      requiresEduDisclaimer: false,
      visualSafetyNotes:
        "Framing potongan melintang 3D bersih tanpa adegan berbahaya atau instruksi berisiko.",
      createdAt: now,
    })
    .run();

  // Seed initial completed jobs so Activity Log reflects real pipeline history
  db.insert(schema.jobs)
    .values([
      {
        id: "job-seed-1",
        projectId: projId,
        agentRole: "researcher",
        jobType: "build_knowledge_pack",
        status: "succeeded",
        progressPct: 100,
        idempotencyKey: `seed-research-${projId}`,
        attempts: 1,
        maxAttempts: 3,
        resultJson: JSON.stringify({ components: 5, steps: 5 }),
        costUsd: 0,
        startedAt: now,
        finishedAt: now,
        createdAt: now,
      },
      {
        id: "job-seed-2",
        projectId: projId,
        agentRole: "scriptwriter",
        jobType: "generate_storyboard",
        status: "succeeded",
        progressPct: 100,
        idempotencyKey: `seed-script-${projId}`,
        attempts: 1,
        maxAttempts: 3,
        resultJson: JSON.stringify({ scenes: 6, totalSec: 52 }),
        costUsd: 0,
        startedAt: now,
        finishedAt: now,
        createdAt: now,
      },
      {
        id: "job-seed-3",
        projectId: projId,
        agentRole: "cutaway_director",
        jobType: "generate_keyframes",
        status: "succeeded",
        progressPct: 100,
        idempotencyKey: `seed-kf-${projId}`,
        attempts: 1,
        maxAttempts: 3,
        resultJson: JSON.stringify({ keyframes: 6, masterAnchor: true }),
        costUsd: 0,
        startedAt: now,
        finishedAt: now,
        createdAt: now,
      },
    ])
    .run();
}

const globalForDb = globalThis as unknown as {
  __bedahSqlite?: Database.Database;
  __bedahDb?: ReturnType<typeof drizzle<typeof schema>>;
};

export function getDb() {
  if (!globalForDb.__bedahDb) {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const sqlite = new Database(DB_PATH);
    initializeSchema(sqlite);
    const db = drizzle(sqlite, { schema });
    seedInitialData(db);
    globalForDb.__bedahSqlite = sqlite;
    globalForDb.__bedahDb = db;
  }
  return globalForDb.__bedahDb;
}
