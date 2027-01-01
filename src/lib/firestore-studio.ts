"use client";

import {
  collection,
  doc,
  runTransaction,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "./firebase";
import {
  detectSensitivity,
  mockBuildKnowledgePack,
  mockGenerateExportMetadata,
  mockGenerateStoryboard,
  mockRunComplianceAudit,
  mockScoutIdeas,
  slugifyIndonesian,
} from "./pipeline/mock-providers";
import { buildCoverDataUri, buildCutawayDataUri } from "./client-assets";
import type {
  CalloutPin,
  ComplianceReportData,
  ExportMetadata,
  KnowledgePackData,
  ProjectStage,
  ResearchResult,
  SensitivityLevel,
  TopicCategory,
} from "@/types/studio";
import { reviewIsCurrent, validateResearch } from "./review";
import type { PreFlightCostEstimate } from "./pipeline/cost";

export interface FirestoreTopicDoc {
  id: string;
  ownerId: string;
  title: string;
  slug: string;
  category: TopicCategory;
  sensitivityLevel: string;
  hookOptions: string[];
  status: string;
  createdAt: string;
}

export interface StoredSceneVersion {
  id: string;
  versionNum: number;
  variantSeed: number;
  accentHex: string;
  secondaryHex: string;
  createdAt: string;
}

export interface StoredScene {
  id: string;
  sceneOrder: number;
  beatType: string;
  title: string;
  displayText: string;
  ttsText: string;
  targetDurationMs: number;
  visualPrompt: string;
  cameraMotion: string;
  motionMode: string;
  callouts: CalloutPin[];
  sfxCuePrompt: string;
  approvalStatus: string;
  activeKeyframeVersionId: string | null;
  keyframeVersions: StoredSceneVersion[];
}

export interface StoredJobLog {
  id: string;
  agentRole: string;
  jobType: string;
  status: string;
  progressPct: number;
  costUsd: number;
  simulatedTotalUsd?: number;
  errorMessage: string | null;
  createdAt: string;
}

export interface FirestoreProjectDoc {
  id: string;
  ownerId: string;
  topicId: string;
  styleBibleId: string;
  formatType: string;
  title: string;
  category: TopicCategory;
  sensitivityLevel: string;
  selectedHook: string;
  targetDurationSec: number;
  currentStage: ProjectStage;
  bgmTrack: string;
  estimatedCostUsd: number;
  actualCostUsd: number;
  hasMasterAnchor: boolean;
  hasVoiceover: boolean;
  hasCover: boolean;
  hasFinalExport: boolean;
  knowledgePackJson: string;
  scenesJson: string;
  complianceJson: string;
  exportMetadataJson: string;
  jobsJson: string;
  createdAt: string;
  updatedAt: string;
}

export interface FirestoreStyleBibleDoc {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  lightingPrompt: string;
  materialRulesJson: string;
  cameraRules: string;
  negativePrompt: string;
  defaultVoiceId: string;
  isDefault: boolean;
  createdAt: string;
}

export interface ProviderEntry {
  id: string;
  capability: "llm" | "image" | "video" | "tts" | "sfx";
  providerName: string;
  modelName: string;
  unitCostUsd: number;
  unitLabel: string;
}

export interface FirestoreProviderSettingsDoc {
  ownerId: string;
  isMockMode: boolean;
  hardBudgetCapUsd: number;
  providersJson: string;
  createdAt: string;
  updatedAt: string;
}

function makeId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

export const DEFAULT_PROVIDERS: ProviderEntry[] = [
  {
    id: "cfg-llm",
    capability: "llm",
    providerName: "Google Gemini",
    modelName: "gemini-2.5-pro",
    unitCostUsd: 0.03,
    unitLabel: "per proyek",
  },
  {
    id: "cfg-image",
    capability: "image",
    providerName: "fal.ai (Flux Kontext)",
    modelName: "flux-pro-kontext",
    unitCostUsd: 0.04,
    unitLabel: "per keyframe",
  },
  {
    id: "cfg-video",
    capability: "video",
    providerName: "fal.ai (Kling I2V)",
    modelName: "kling-2.1-pro",
    unitCostUsd: 0.28,
    unitLabel: "per klip 5 dtk",
  },
  {
    id: "cfg-tts",
    capability: "tts",
    providerName: "ElevenLabs",
    modelName: "eleven_multilingual_v2",
    unitCostUsd: 0.08,
    unitLabel: "per 60 dtk VO",
  },
  {
    id: "cfg-sfx",
    capability: "sfx",
    providerName: "ElevenLabs SFX",
    modelName: "sound-generation-v1",
    unitCostUsd: 0.02,
    unitLabel: "per SFX cue",
  },
];

export function buildShowcaseSeed(ownerId: string): {
  topics: FirestoreTopicDoc[];
  projects: FirestoreProjectDoc[];
  styleBibles: FirestoreStyleBibleDoc[];
  providerSettings: FirestoreProviderSettingsDoc;
} {
  const now = new Date().toISOString();
  const defaultStyleId = `style-clay-${ownerId}`;
  const altStyleId = `style-cad-${ownerId}`;
  const topicTbmId = `topic-tbm-${ownerId}`;
  const topicFirearmId = `topic-gun-${ownerId}`;
  const topicBuildingId = `topic-tmd-${ownerId}`;
  const projTbmId = `proj-tbm-${ownerId}`;

  const styleBibles: FirestoreStyleBibleDoc[] = [
    {
      id: defaultStyleId,
      ownerId,
      name: "Cutaway Studio Clay-Metal v1",
      description:
        "Gaya 3D isometric cutaway bersih ala dokumenter teknik: pencahayaan studio lembut, potongan melintang tegas, dan warna penampang kontras untuk fluida & tekanan.",
      lightingPrompt:
        "soft neutral studio key lighting, crisp ambient occlusion, clean light zinc backdrop, high material readability",
      materialRulesJson: JSON.stringify({
        strukturBaja: "Brushed steel abu terang (#d4d4d8)",
        betonTanah: "Matte concrete & earth strata bertingkat",
        tekananUtama: "Ember orange (#ff5a00) untuk ruang tekanan / gaya utama",
      }),
      cameraRules:
        "3/4 isometric cutaway lens 50mm, framing center-top agar bebas dari zona caption bawah 9:16",
      negativePrompt:
        "text, letters, numbers, watermark, blurry geometry, impossible gears, gore, dark muddy lighting",
      defaultVoiceId: "id-doc-narrator-baritone",
      isDefault: true,
      createdAt: now,
    },
    {
      id: altStyleId,
      ownerId,
      name: "Isometric Technical CAD v1",
      description:
        "Penampang teknik semi-transparan dengan cangkang akrilik bening untuk memperlihatkan komponen internal yang rapat.",
      lightingPrompt:
        "bright clinical product studio lighting, clear acrylic cutaway shell with crisp specular edges",
      materialRulesJson: JSON.stringify({
        cangkangLuar: "Transparan frosted acrylic",
        komponenGerak: "Anodized aluminum & kuningan",
      }),
      cameraRules:
        "macro cutaway 85mm tele lens, subtle slow orbit, fokus tinggi pada celah antar komponen",
      negativePrompt:
        "text, labels, low poly artifacts, broken mechanical linkage, neon glow, photorealistic violence",
      defaultVoiceId: "id-doc-narrator-crisp",
      isDefault: false,
      createdAt: now,
    },
  ];

  const topics: FirestoreTopicDoc[] = [
    {
      id: topicTbmId,
      ownerId,
      title:
        "Cara Mesin Bor Raksasa TBM Membuat Gorong-Gorong Bawah Kota Tanpa Meruntuhkan Gedung",
      slug: "cara-mesin-bor-tbm-gorong-gorong-bawah-kota",
      category: "infrastruktur",
      sensitivityLevel: "standard",
      hookOptions: [
        "Pernah mikir kenapa terowongan bawah tanah nggak bikin gedung di atasnya ambles?",
        "Di bawah jalanan yang macet, mesin seberat 4.000 ton ini menggali sambil memasang dinding beton sekaligus.",
        "Ini alasan gorong-gorong raksasa di bawah kota besar tidak pernah runtuh saat digali.",
      ],
      status: "in_production",
      createdAt: now,
    },
    {
      id: topicFirearmId,
      ownerId,
      title:
        "Cara Kerja Mekanisme Pelatuk dan Firing Pin pada Senjata Api Semi-Otomatis (Edukasi Mekanikal)",
      slug: "mekanisme-pelatuk-firing-pin-senjata-api-edukasi",
      category: "persenjataan_sejarah",
      sensitivityLevel: "high_scrutiny",
      hookOptions: [
        "Dalam sepersekian detik setelah pelatuk ditarik, enam komponen logam ini bekerja berurutan tanpa listrik.",
        "Bagaimana sebuah pegas kecil dan gas bertekanan tinggi bisa mengulang siklus mekanis secara otomatis?",
        "Bedah mekanisme cutaway: inilah urutan kerja murni fisika di dalam mekanisme recoil modern.",
      ],
      status: "idea",
      createdAt: now,
    },
    {
      id: topicBuildingId,
      ownerId,
      title:
        "Cara Gedung Pencakar Langit Menahan Gempa dengan Bandul Baja 660 Ton",
      slug: "cara-gedung-pencakar-langit-tahan-gempa-tmd",
      category: "sipil",
      sensitivityLevel: "standard",
      hookOptions: [
        "Kenapa ada bola baja raksasa seberat 660 ton digantung di puncak gedung pencakar langit?",
        "Saat gempa mengguncang, gedung tinggi justru sengaja dibuat bergoyang agar tidak patah.",
        "Rahasia di dalam lantai 87 gedung pencakar langit yang menahan terpaan angin topan dan gempa.",
      ],
      status: "idea",
      createdAt: now,
    },
  ];

  const tbmKp: KnowledgePackData = {
    id: `kp-tbm-${ownerId}`,
    topicId: topicTbmId,
    summaryId:
      "Tunnel Boring Machine (TBM) menggali terowongan dan gorong-gorong raksasa menggunakan kepala bor berputar (cutterhead) bertekanan seimbang, mengangkut tanah lewat screw conveyor, lalu langsung memasang cincin beton pracetak di belakangnya sehingga tanah di permukaan kota tidak ambles.",
    components: [
      {
        name: "Cutterhead (Kepala Bor Berputar)",
        function:
          "Memecah lapisan tanah dan batu menggunakan puluhan disc cutter baja keras.",
        cutawayColor: "#ff5a00",
      },
      {
        name: "Earth Pressure Chamber",
        function:
          "Menjaga tekanan tanah di depan bor agar setara dengan tekanan permukaan.",
        cutawayColor: "#52525b",
      },
      {
        name: "Screw Conveyor",
        function:
          "Ulir raksasa yang membawa tanah galian keluar dari ruang bertekanan ke ban berjalan.",
        cutawayColor: "#71717a",
      },
      {
        name: "Hydraulic Thrust Jacks",
        function:
          "Silinder hidrolik yang mendorong kepala bor maju dengan bertumpu pada cincin beton baru.",
        cutawayColor: "#18181b",
      },
      {
        name: "Precast Concrete Lining",
        function:
          "Segmen beton lengkung yang dirakit menjadi dinding gorong-gorong permanen.",
        cutawayColor: "#d4d4d8",
      },
    ],
    mechanismSteps: [
      {
        step: 1,
        title: "Pemotongan Muka Tanah",
        explanation:
          "Cutterhead berputar lambat namun bertorsi raksasa untuk menggerus tanah dan batuan.",
      },
      {
        step: 2,
        title: "Penyeimbangan Tekanan",
        explanation:
          "Ruang di belakang cutterhead menjaga tekanan tanah supaya gedung di atas tetap stabil.",
      },
      {
        step: 3,
        title: "Evakuasi Tanah Galian",
        explanation:
          "Screw conveyor menarik lumpur dan pecahan batu ke ban berjalan menuju permukaan.",
      },
      {
        step: 4,
        title: "Pemasangan Cincin Beton",
        explanation:
          "Lengan hidrolik merakit 6 sampai 8 segmen beton pracetak membentuk tabung kedap air.",
      },
      {
        step: 5,
        title: "Dorongan Hidrolik Maju",
        explanation:
          "Silinder hidrolik mendorong dari dinding beton baru untuk melangkah maju 1,5 meter per siklus.",
      },
    ],
    scaleAnalogies: [
      "Diameter kepala bor TBM kota bisa setara rumah 4 lantai (12 sampai 15 meter).",
      "Gaya dorong hidroliknya setara mengangkat lebih dari 100 pesawat penumpang sekaligus.",
    ],
    glossary: [
      {
        term: "TBM",
        phoneticId: "ti-bi-em",
        meaning: "Tunnel Boring Machine, mesin bor terowongan otomatis.",
      },
      {
        term: "Cutterhead",
        phoneticId: "ka-ter-hed",
        meaning: "Kepala pemotong bundar di ujung depan mesin bor.",
      },
      {
        term: "Screw Conveyor",
        phoneticId: "skru kon-ve-yor",
        meaning: "Konveyor ulir untuk mengeluarkan tanah galian.",
      },
    ],
    verifiedFacts: [
      "TBM jenis Earth Pressure Balance (EPB) dirancang khusus untuk tanah lunak di bawah kota padat.",
      "Setiap cincin beton dilengkapi gasket karet elastomer agar gorong-gorong kedap terhadap air tanah.",
    ],
    sources: [
      "International Tunnelling and Underground Space Association (ITA-AITES)",
      "FHWA Technical Manual for Design and Construction of Road Tunnels",
    ],
    version: 1,
  };

  const tbmScenes: StoredScene[] = [
    {
      id: "sc-tbm-1",
      sceneOrder: 1,
      beatType: "hook",
      title: "Hook: Potongan Melintang Kota & TBM",
      displayText:
        "Pernah mikir kenapa penggalian gorong-gorong raksasa di bawah kota nggak bikin gedung di atasnya ambles?",
      ttsText:
        "Pernah mikir, kenapa penggalian gorong-gorong raksasa di bawah kota, nggak bikin gedung di atasnya ambles?",
      targetDurationMs: 7000,
      visualPrompt:
        "3D isometric cutaway of busy city asphalt and buildings above an underground Tunnel Boring Machine, brushed steel shield, zero text",
      cameraMotion: "push_in",
      motionMode: "i2v",
      callouts: [
        {
          id: "c-1a",
          label: "MESIN BOR TBM",
          sublabel: "DIAMETER 12 METER",
          x: 68,
          y: 50,
          anchor: "top-right",
          appearAtMs: 1200,
        },
      ],
      sfxCuePrompt: "deep subterranean rumble and distant city ambience",
      approvalStatus: "approved",
      activeKeyframeVersionId: "kf-tbm-1-v1",
      keyframeVersions: [
        {
          id: "kf-tbm-1-v1",
          versionNum: 1,
          variantSeed: 7,
          accentHex: "#ff5a00",
          secondaryHex: "#52525b",
          createdAt: now,
        },
      ],
    },
    {
      id: "sc-tbm-2",
      sceneOrder: 2,
      beatType: "mechanism",
      title: "Kepala Bor Cutterhead Berputar",
      displayText:
        "Di ujung depan, kepala bor berputar yang disebut cutterhead menggerus tanah dan batu dengan puluhan roda pemotong baja.",
      ttsText:
        "Di ujung depan, kepala bor berputar yang disebut ka-ter-hed, menggerus tanah dan batu dengan puluhan roda pemotong baja.",
      targetDurationMs: 8500,
      visualPrompt:
        "Close-up 3D cutaway of rotating TBM cutterhead disc cutters crushing rock face, matte grey rock, studio lighting, zero text",
      cameraMotion: "slow_orbit",
      motionMode: "i2v",
      callouts: [
        {
          id: "c-2a",
          label: "CUTTERHEAD",
          sublabel: "DISC CUTTER BAJA",
          x: 66,
          y: 46,
          anchor: "top-right",
          appearAtMs: 1000,
        },
      ],
      sfxCuePrompt: "heavy metallic steel grinding and stone crunching",
      approvalStatus: "approved",
      activeKeyframeVersionId: "kf-tbm-2-v1",
      keyframeVersions: [
        {
          id: "kf-tbm-2-v1",
          versionNum: 1,
          variantSeed: 14,
          accentHex: "#ff5a00",
          secondaryHex: "#71717a",
          createdAt: now,
        },
      ],
    },
    {
      id: "sc-tbm-3",
      sceneOrder: 3,
      beatType: "mechanism",
      title: "Ruang Penyeimbang Tekanan Tanah",
      displayText:
        "Kuncinya ada di ruang tekanan ini: tanah galian tidak langsung dikosongkan, tapi ditahan supaya tekanan ke atas tetap seimbang.",
      ttsText:
        "Kuncinya ada di ruang tekanan ini. Tanah galian tidak langsung dikosongkan, tapi ditahan supaya tekanan ke atas tetap seimbang.",
      targetDurationMs: 9000,
      visualPrompt:
        "3D cross-section cutaway highlighting Earth Pressure Balance chamber directly behind TBM face, zero text",
      cameraMotion: "pan_cutaway",
      motionMode: "still_25d",
      callouts: [
        {
          id: "c-3a",
          label: "RUANG TEKANAN",
          sublabel: "PENYEIMBANG TANAH",
          x: 54,
          y: 46,
          anchor: "top-left",
          appearAtMs: 1400,
        },
      ],
      sfxCuePrompt: "pressurized hydraulic chamber hiss",
      approvalStatus: "approved",
      activeKeyframeVersionId: "kf-tbm-3-v1",
      keyframeVersions: [
        {
          id: "kf-tbm-3-v1",
          versionNum: 1,
          variantSeed: 21,
          accentHex: "#ff5a00",
          secondaryHex: "#3f3f46",
          createdAt: now,
        },
      ],
    },
    {
      id: "sc-tbm-4",
      sceneOrder: 4,
      beatType: "mechanism",
      title: "Screw Conveyor Mengangkut Tanah",
      displayText:
        "Setelah tekanan aman, ulir raksasa screw conveyor menarik tanah galian keluar ke ban berjalan menuju permukaan.",
      ttsText:
        "Setelah tekanan aman, ulir raksasa skru kon-ve-yor menarik tanah galian keluar ke ban berjalan menuju permukaan.",
      targetDurationMs: 8500,
      visualPrompt:
        "3D cutaway showing mechanical screw conveyor helix transporting excavated dirt backwards through TBM body, zero text",
      cameraMotion: "pan_cutaway",
      motionMode: "still_25d",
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
      approvalStatus: "approved",
      activeKeyframeVersionId: "kf-tbm-4-v1",
      keyframeVersions: [
        {
          id: "kf-tbm-4-v1",
          versionNum: 1,
          variantSeed: 28,
          accentHex: "#ff5a00",
          secondaryHex: "#52525b",
          createdAt: now,
        },
      ],
    },
    {
      id: "sc-tbm-5",
      sceneOrder: 5,
      beatType: "climax",
      title: "Pemasangan Cincin Beton & Dorongan Hidrolik",
      displayText:
        "Di bagian belakang, lengan robot langsung merakit cincin beton kedap air. Lalu piston hidrolik mendorong dari beton itu agar mesin melaju maju.",
      ttsText:
        "Di bagian belakang, lengan robot langsung merakit cincin beton kedap air. Lalu piston hidrolik mendorong dari beton itu, agar mesin melaju maju.",
      targetDurationMs: 10500,
      visualPrompt:
        "3D cutaway of TBM erector arm placing precast concrete tunnel segments and hydraulic thrust jacks pushing forward, zero text",
      cameraMotion: "push_in",
      motionMode: "i2v",
      callouts: [
        {
          id: "c-5a",
          label: "CINCIN BETON",
          sublabel: "KEDAP AIR TANAH",
          x: 34,
          y: 44,
          anchor: "top-left",
          appearAtMs: 1000,
        },
      ],
      sfxCuePrompt:
        "heavy concrete block locking click followed by hydraulic piston push",
      approvalStatus: "pending",
      activeKeyframeVersionId: "kf-tbm-5-v1",
      keyframeVersions: [
        {
          id: "kf-tbm-5-v1",
          versionNum: 1,
          variantSeed: 35,
          accentHex: "#ff5a00",
          secondaryHex: "#27272a",
          createdAt: now,
        },
      ],
    },
    {
      id: "sc-tbm-6",
      sceneOrder: 6,
      beatType: "outro",
      title: "Penutup: Gorong-Gorong Permanen Siap Pakai",
      displayText:
        "Hasilnya, gorong-gorong raksasa terbentuk rapi di bawah tanah tanpa mengganggu lalu lintas di atasnya. Mau bedah mesin apa lagi?",
      ttsText:
        "Hasilnya, gorong-gorong raksasa terbentuk rapi di bawah tanah, tanpa mengganggu lalu lintas di atasnya. Mau bedah mesin apa lagi?",
      targetDurationMs: 8500,
      visualPrompt:
        "Wide 3D cutaway revealing completed clean underground concrete sewer tunnel beneath calm city street above, zero text",
      cameraMotion: "pull_out",
      motionMode: "still_25d",
      callouts: [
        {
          id: "c-6a",
          label: "TEROWONGAN PERMANEN",
          sublabel: "TAHAN BEBAN KOTA",
          x: 52,
          y: 54,
          anchor: "top-right",
          appearAtMs: 900,
        },
      ],
      sfxCuePrompt: "clean water flow echo inside concrete tunnel",
      approvalStatus: "pending",
      activeKeyframeVersionId: "kf-tbm-6-v1",
      keyframeVersions: [
        {
          id: "kf-tbm-6-v1",
          versionNum: 1,
          variantSeed: 42,
          accentHex: "#ff5a00",
          secondaryHex: "#52525b",
          createdAt: now,
        },
      ],
    },
  ];

  const tbmCompliance: ComplianceReportData = {
    id: `comp-tbm-${ownerId}`,
    projectId: projTbmId,
    overallRisk: "safe",
    platformScores: [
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
    ],
    flaggedPhrases: [],
    requiresEduDisclaimer: false,
    visualSafetyNotes:
      "Framing potongan melintang 3D bersih tanpa adegan berbahaya atau instruksi berisiko.",
    createdAt: now,
  };

  const tbmMeta: ExportMetadata = {
    tiktokCaption:
      "Di bawah jalanan kota yang padat, mesin 4.000 ton ini menggali gorong-gorong sambil langsung memasang dinding beton. Pernah lihat wujud aslinya?",
    tiktokHashtags: [
      "#carakerja",
      "#tekniksipil",
      "#3dcutaway",
      "#edukasi",
      "#infrastruktur",
    ],
    reelsCaption:
      "Bagaimana gorong-gorong raksasa digali tanpa bikin gedung di atasnya ambles? Ini cara kerja Tunnel Boring Machine (TBM) dari dalam.",
    reelsHashtags: ["#tekniksipil", "#mesinbor", "#howthingswork", "#rekayasa"],
    shortsTitle:
      "Cara Mesin Bor Raksasa Membuat Gorong-Gorong Bawah Kota (3D Cutaway)",
    shortsDescription:
      "Penjelasan 3D cutaway bagaimana Tunnel Boring Machine (TBM) menggali terowongan perkotaan sambil menjaga tekanan tanah tetap seimbang.",
    shortsTags: [
      "TBM",
      "gorong-gorong",
      "cara kerja mesin",
      "teknik sipil",
      "3D cutaway",
    ],
    coverHeadline: "CARA MESIN BOR BIKIN GORONG-GORONG BAWAH KOTA",
  };

  const tbmJobs: StoredJobLog[] = [
    {
      id: "job-seed-1",
      agentRole: "researcher",
      jobType: "build_knowledge_pack",
      status: "succeeded",
      progressPct: 100,
      costUsd: 0,
      errorMessage: null,
      createdAt: now,
    },
    {
      id: "job-seed-2",
      agentRole: "scriptwriter",
      jobType: "generate_storyboard",
      status: "succeeded",
      progressPct: 100,
      costUsd: 0,
      errorMessage: null,
      createdAt: now,
    },
    {
      id: "job-seed-3",
      agentRole: "cutaway_director",
      jobType: "generate_keyframes",
      status: "succeeded",
      progressPct: 100,
      costUsd: 0,
      errorMessage: null,
      createdAt: now,
    },
  ];

  const projects: FirestoreProjectDoc[] = [
    {
      id: projTbmId,
      ownerId,
      topicId: topicTbmId,
      styleBibleId: defaultStyleId,
      formatType: "short_9_16",
      title: "Cara Mesin Bor TBM Membuat Gorong-Gorong Bawah Kota",
      category: "infrastruktur",
      sensitivityLevel: "standard",
      selectedHook: topics[0].hookOptions[0],
      targetDurationSec: 52,
      currentStage: "gate_2",
      bgmTrack: "mechanical-pulse-110bpm",
      estimatedCostUsd: 0,
      actualCostUsd: 0,
      hasMasterAnchor: true,
      hasVoiceover: false,
      hasCover: false,
      hasFinalExport: false,
      knowledgePackJson: JSON.stringify(tbmKp),
      scenesJson: JSON.stringify(tbmScenes),
      complianceJson: JSON.stringify(tbmCompliance),
      exportMetadataJson: JSON.stringify(tbmMeta),
      jobsJson: JSON.stringify(tbmJobs),
      createdAt: now,
      updatedAt: now,
    },
  ];

  const providerSettings: FirestoreProviderSettingsDoc = {
    ownerId,
    isMockMode: true,
    hardBudgetCapUsd: 5.0,
    providersJson: JSON.stringify(DEFAULT_PROVIDERS),
    createdAt: now,
    updatedAt: now,
  };

  return { topics, projects, styleBibles, providerSettings };
}

export async function ensureUserWorkspaceSeeded(uid: string): Promise<void> {
  const settingsRef = doc(db, "providerSettings", uid);
  try {
    await runTransaction(db, async (tx) => {
      if ((await tx.get(settingsRef)).exists()) return;
      const seed = buildShowcaseSeed(uid);
      tx.set(settingsRef, seed.providerSettings);
      for (const name of ["styleBibles", "topics", "projects"] as const) {
        for (const { id, ...body } of seed[name]) tx.set(doc(db, name, id), body);
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `providerSettings/${uid}`);
  }
}

// Keep the cumulative estimate with the newest job, even after log rotation.
// Older builds recorded simulated charges as actualCostUsd.
export function simulatedSpend(project: FirestoreProjectDoc) {
  const jobs: StoredJobLog[] = JSON.parse(project.jobsJson);
  return jobs[0]?.simulatedTotalUsd ?? project.actualCostUsd;
}

export function calculatePreFlightCostClient(
  scenes: StoredScene[],
  settings: FirestoreProviderSettingsDoc | null,
  stageAction: PreFlightCostEstimate["stageAction"],
  spent = 0
): PreFlightCostEstimate {
  const prices: ProviderEntry[] = JSON.parse(settings?.providersJson || "[]");
  const breakdown: PreFlightCostEstimate["breakdown"] = [];
  function add(capability: ProviderEntry["capability"], label: string, quantity: number) {
    const price = prices.find(p => p.capability === capability) ??
      DEFAULT_PROVIDERS.find(p => p.capability === capability)!;
    const unitCostUsd = price.unitCostUsd;
    if (!Number.isFinite(unitCostUsd) || unitCostUsd < 0) throw new Error("Tarif simulasi tidak valid.");
    breakdown.push({ label, quantity, unitCostUsd, subtotalLiveUsd: Number((quantity * unitCostUsd).toFixed(3)) });
  }
  if (stageAction === "gate_1_to_keyframes") {
    if (!scenes.some(s => s.keyframeVersions.length)) add("llm", "Riset dan naskah", 1);
    add("image", "Anchor dan keyframe", scenes.length + 1);
  } else if (stageAction === "gate_2_to_production") {
    const clips = scenes.reduce((sum, s) => sum + (s.motionMode === "i2v" ? Math.ceil(s.targetDurationMs / 5000) : 0), 0);
    const duration = scenes.reduce((sum, s) => sum + s.targetDurationMs, 0);
    add("video", "Klip I2V per 5 detik", clips);
    add("tts", "Narasi per 60 detik", Math.ceil(duration / 60000));
    add("sfx", "Efek suara", scenes.filter(s => s.sfxCuePrompt.trim()).length);
  } else if (stageAction === "regenerate") {
    add("image", "Regenerasi keyframe", 1);
  }
  const estimatedLiveUsd = Number(breakdown.reduce((sum, item) => sum + item.subtotalLiveUsd, 0).toFixed(3));
  const projectedUsd = Number((spent + estimatedLiveUsd).toFixed(3));
  const hardBudgetCapUsd = settings?.hardBudgetCapUsd ?? 5;
  return {
    stageAction, breakdown, hardBudgetCapUsd, estimatedLiveUsd, projectedUsd,
    isMockMode: true, actualChargedUsd: 0,
    exceedsCap: estimatedLiveUsd > 0 && projectedUsd > hardBudgetCapUsd,
  };
}

export async function runScoutDiscoveryFirestore(
  uid: string,
  existingTopics: FirestoreTopicDoc[]
): Promise<number> {
  const ideas = mockScoutIdeas(existingTopics.map((t) => t.slug));
  const now = new Date().toISOString();
  const batch = writeBatch(db);
  for (const idea of ideas) {
    const id = makeId("topic");
    batch.set(doc(db, "topics", id), {
      ownerId: uid,
      title: idea.title,
      slug: idea.slug,
      category: idea.category,
      sensitivityLevel: idea.sensitivityLevel,
      hookOptions: idea.hookOptions,
      status: "idea",
      createdAt: now,
    });
  }
  try {
    await batch.commit();
    return ideas.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, "topics");
  }
}

export async function launchProjectFirestore(params: {
  uid: string;
  topic?: FirestoreTopicDoc;
  customTitle?: string;
  customCategory?: TopicCategory;
  styleBibleId: string;
  settings: FirestoreProviderSettingsDoc | null;
}): Promise<string> {
  const now = new Date().toISOString();
  let topic = params.topic;
  const batch = writeBatch(db);

  if (!topic) {
    const rawTitle = (params.customTitle || "").trim();
    if (rawTitle.length < 4) throw new Error("Judul topik minimal 4 karakter.");
    const category = params.customCategory || "mekanik";
    const slug = `${slugifyIndonesian(rawTitle) || "topik"}-${Date.now().toString().slice(-4)}`;
    const sensitivityLevel = detectSensitivity(rawTitle, category);
    const topicId = makeId("topic");
    topic = {
      id: topicId,
      ownerId: params.uid,
      title: rawTitle,
      slug,
      category,
      sensitivityLevel,
      hookOptions: [
        `Pernah penasaran bagaimana isi dalam dari ${rawTitle}?`,
        `Kalau dibelah secara 3D cutaway, inilah rahasia mekanis di balik ${rawTitle}.`,
        `Dalam 60 detik, kita bongkar cara kerja nyata ${rawTitle}.`,
      ],
      status: "in_production",
      createdAt: now,
    };
    const { id, ...topicBody } = topic;
    batch.set(doc(db, "topics", id), topicBody);
  } else {
    if (topic.ownerId !== params.uid) throw new Error("Topik tidak tersedia.");
  }

  const builtKp = mockBuildKnowledgePack({
    title: topic.title,
    category: topic.category,
  });
  const selectedHook =
    topic.hookOptions[0] || `Bedah 3D cutaway: ${topic.title}`;

  const rawScenes = mockGenerateStoryboard({
    title: topic.title,
    selectedHook,
    category: topic.category,
    knowledge: builtKp,
  });

  const scenes: StoredScene[] = rawScenes.map((s) => ({
    id: makeId("sc"),
    sceneOrder: s.sceneOrder,
    beatType: s.beatType,
    title: s.title,
    displayText: s.displayText,
    ttsText: s.ttsText,
    targetDurationMs: s.targetDurationMs,
    visualPrompt: s.visualPrompt,
    cameraMotion: s.cameraMotion,
    motionMode: s.motionMode,
    callouts: s.callouts,
    sfxCuePrompt: s.sfxCuePrompt,
    approvalStatus: "pending",
    activeKeyframeVersionId: null,
    keyframeVersions: [],
  }));

  const projectId = makeId("proj");
  const allScript = scenes.map((s) => s.displayText).join(" ");
  const audit = mockRunComplianceAudit({
    projectId,
    title: topic.title,
    category: topic.category,
    sensitivityLevel: topic.sensitivityLevel as
      | "standard"
      | "cautious"
      | "high_scrutiny",
    allScriptText: allScript,
  });
  const compliance: ComplianceReportData = {
    ...audit,
    id: makeId("comp"),
    createdAt: now,
  };
  const exportMeta = mockGenerateExportMetadata({
    title: topic.title,
    selectedHook,
    category: topic.category,
    requiresDisclaimer: compliance.requiresEduDisclaimer,
  });
  const totalSec = scenes.reduce((acc, s) => acc + s.targetDurationMs, 0) / 1000;

  const kpDoc: KnowledgePackData = {
    id: makeId("kp"),
    topicId: topic.id,
    ...builtKp,
    version: 1,
  };

  const jobs: StoredJobLog[] = [
    {
      id: makeId("job"),
      agentRole: "researcher",
      jobType: "build_knowledge_pack",
      status: "succeeded",
      progressPct: 100,
      costUsd: 0,
      errorMessage: null,
      createdAt: now,
    },
    {
      id: makeId("job"),
      agentRole: "scriptwriter",
      jobType: "generate_storyboard",
      status: "succeeded",
      progressPct: 100,
      costUsd: 0,
      errorMessage: null,
      createdAt: now,
    },
  ];

  const payload: Omit<FirestoreProjectDoc, "id"> = {
    ownerId: params.uid,
    topicId: topic.id,
    styleBibleId: params.styleBibleId,
    formatType: "short_9_16",
    title: topic.title,
    category: topic.category,
    sensitivityLevel: topic.sensitivityLevel,
    selectedHook,
    targetDurationSec: totalSec,
    currentStage: "gate_1",
    bgmTrack: "mechanical-pulse-110bpm",
    estimatedCostUsd: 0,
    actualCostUsd: 0,
    hasMasterAnchor: false,
    hasVoiceover: false,
    hasCover: false,
    hasFinalExport: false,
    knowledgePackJson: JSON.stringify(kpDoc),
    scenesJson: JSON.stringify(scenes),
    complianceJson: JSON.stringify(compliance),
    exportMetadataJson: JSON.stringify(exportMeta),
    jobsJson: JSON.stringify(jobs),
    createdAt: now,
    updatedAt: now,
  };

  try {
    const projectRef = doc(db, "projects", projectId);
    if (params.topic) {
      const topicRef = doc(db, "topics", topic.id);
      await runTransaction(db, async tx => {
        const latest = await tx.get(topicRef);
        if (latest.data()?.status !== "idea") throw new Error("Topik sudah digunakan.");
        tx.update(topicRef, { status: "in_production" });
        tx.set(projectRef, payload);
      });
    } else {
      batch.set(projectRef, payload);
      await batch.commit();
    }
    return projectId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `projects/${projectId}`);
  }
}

type Changes = Partial<Omit<FirestoreProjectDoc, "id" | "ownerId" | "createdAt" | "topicId">>;
type Gate = "gate_1" | "gate_2" | "gate_3";

function conflict(): never {
  throw new Error("Versi proyek sudah berubah. Periksa perubahan terbaru sebelum mencoba lagi.");
}

// Read the latest snapshot on each retry. Independent scene edits can merge,
// but approvals, regeneration and project-level edits must match the reviewed revision.
async function commitEdit(
  base: FirestoreProjectDoc,
  change: (current: FirestoreProjectDoc, scenes: StoredScene[], settings: FirestoreProviderSettingsDoc | null) => Changes,
  options: { sceneId?: string; costed?: boolean } = {}
) {
  const ref = doc(db, "projects", base.id);
  await runTransaction(db, async tx => {
    const snapshot = await tx.get(ref);
    if (!snapshot.exists()) throw new Error("Proyek tidak ditemukan.");
    const current = { ...snapshot.data(), id: base.id } as FirestoreProjectDoc;
    const scenes: StoredScene[] = JSON.parse(current.scenesJson);
    if (options.sceneId) {
      const find = (items: StoredScene[]) => items.find(s => s.id === options.sceneId);
      if (!find(scenes) || JSON.stringify(find(scenes)) !== JSON.stringify(find(JSON.parse(base.scenesJson)))) conflict();
    } else if (current.updatedAt !== base.updatedAt) conflict();

    const settings = options.costed
      ? (await tx.get(doc(db, "providerSettings", current.ownerId))).data() as FirestoreProviderSettingsDoc | undefined
      : null;
    if (options.costed && !settings) throw new Error("Pengaturan biaya belum tersedia.");
    const patch = change(current, scenes, settings ?? null);
    if (!Object.keys(patch).length) return;
    if (patch.scenesJson && patch.scenesJson.length > 60000) {
      throw new Error("Batas data scene tercapai. Perubahan belum tersimpan.");
    }
    const updatedAt = new Date(Math.max(Date.now(), Date.parse(current.updatedAt) + 1)).toISOString();
    tx.update(ref, { ...patch, updatedAt });
    if (patch.currentStage && patch.currentStage !== current.currentStage) {
      tx.update(doc(db, "topics", current.topicId), {
        status: patch.currentStage === "done" ? "completed" : "in_production",
      });
    }
  });
}

function reopen(project: FirestoreProjectDoc, stage: Gate): Changes {
  const current = project.currentStage;
  const target = current === "gate_1" || stage === "gate_1" ? "gate_1"
    : current === "gate_2" || stage === "gate_2" ? "gate_2" : "gate_3";
  return {
    currentStage: target, hasFinalExport: false,
    ...(target !== "gate_3" && { hasVoiceover: false, hasCover: false }),
    ...(target === "gate_1" && { hasMasterAnchor: false }),
  };
}

function checkText(project: FirestoreProjectDoc, scenes: StoredScene[], metadata: ExportMetadata, badge = false) {
  const audit = mockRunComplianceAudit({
    projectId: project.id, title: project.title, category: project.category,
    sensitivityLevel: project.sensitivityLevel as SensitivityLevel,
    allScriptText: [...scenes.flatMap(s => [s.displayText, s.ttsText]), ...Object.values(metadata)].join(" "),
  });
  return JSON.stringify({ ...audit, requiresEduDisclaimer: audit.requiresEduDisclaimer || badge,
    id: makeId("comp"), createdAt: new Date().toISOString() });
}

// Returning to research invalidates downstream approvals, never the script,
// original evidence, keyframe history or the cost ledger.
export function reopenResearchFirestore(base: FirestoreProjectDoc) {
  return commitEdit(base, (current, scenes) => {
    if (current.ownerId !== base.ownerId || current.currentStage !== base.currentStage ||
        !["gate_2", "gate_3", "done"].includes(current.currentStage)) conflict();
    return {
      ...reopen(current, "gate_1"),
      scenesJson: JSON.stringify(scenes.map(scene => ({ ...scene, approvalStatus: "pending" }))),
    };
  });
}

export function saveResearchFirestore(
  project: FirestoreProjectDoc,
  result: ResearchResult | null,
  approvals: boolean[],
) {
  return commitEdit(project, (current, scenes) => {
    if (
      current.currentStage !== "gate_1" ||
      approvals.length !== 6 ||
      approvals.filter((approved) => approved === true).length !== 6
    ) {
      throw new Error("Tinjau keenam scene di Gate 1 terlebih dahulu.");
    }
    const old: KnowledgePackData = JSON.parse(current.knowledgePackJson);
    const draft = result ?? old.research;
    if (!draft) throw new Error("Draf riset tidak tersedia.");
    validateResearch(draft, current.title);
    const now = new Date().toISOString();
    const beats = ["hook", "context", "mechanism", "mechanism", "climax", "outro"];
    const next: StoredScene[] = result
      ? draft.scenes.map((item, i) => ({
          id: scenes[i]?.id ?? makeId("sc"),
          sceneOrder: i + 1,
          beatType: beats[i],
          title: item.title,
          displayText: item.displayText,
          ttsText: item.ttsText,
          targetDurationMs: i === 0 || i === 5 ? 7000 : 10000,
          visualPrompt: item.visualPrompt,
          cameraMotion: i === 5 ? "pull_out" : i % 2 ? "pan_cutaway" : "push_in",
          motionMode: i % 2 ? "still_25d" : "i2v",
          sfxCuePrompt: "",
          callouts: [
            {
              id: makeId("pin"),
              label: item.label,
              x: 50,
              y: 40,
              anchor: "top-right",
              appearAtMs: 800,
            },
          ],
          approvalStatus: "pending",
          activeKeyframeVersionId: null,
          keyframeVersions: scenes[i]?.keyframeVersions ?? [],
        }))
      : scenes;
    if (next.length !== 6) conflict();
    const pack: KnowledgePackData = {
      id: old.id,
      topicId: current.topicId,
      version: old.version + 1,
      summaryId: draft.scenes[0].claim,
      components: [],
      glossary: [],
      scaleAnalogies: [],
      mechanismSteps: draft.scenes.map((s, i) => ({
        step: i + 1,
        title: s.title,
        explanation: s.claim,
      })),
      verifiedFacts: [],
      sources: draft.sources.map((s) => s.url),
      research: {
        ...draft,
        reviewedAt: now,
        reviewedScripts: next.map(({ displayText, ttsText }) => ({ displayText, ttsText })),
      },
    };
    const knowledgePackJson = JSON.stringify(pack);
    if (knowledgePackJson.length > 30000)
      throw new Error("Ringkas kutipan sumber sebelum menyimpan.");
    if (!result) return { knowledgePackJson };
    const selectedHook = next[0].displayText;
    const meta: ExportMetadata = JSON.parse(current.exportMetadataJson);
    meta.tiktokCaption = meta.reelsCaption = selectedHook;
    meta.shortsTitle = current.title.slice(0, 90);
    meta.shortsDescription = next.map((s) => s.displayText).join(" ");
    const badge = JSON.parse(current.complianceJson).requiresEduDisclaimer;
    return {
      ...reopen(current, "gate_1"),
      knowledgePackJson,
      selectedHook,
      targetDurationSec: next.reduce((total, s) => total + s.targetDurationMs, 0) / 1000,
      scenesJson: JSON.stringify(next),
      exportMetadataJson: JSON.stringify(meta),
      complianceJson: checkText(current, next, meta, badge),
    };
  });
}

export function editSceneFirestore(base: FirestoreProjectDoc, sceneId: string, patch: Partial<StoredScene>) {
  return commitEdit(base, (current, scenes) => {
    const sc = scenes.find(s => s.id === sceneId)!;
    const changed = Object.keys(patch).filter(k => JSON.stringify(sc[k as keyof StoredScene]) !== JSON.stringify(patch[k as keyof StoredScene]));
    if (!changed.length) return {};
    const script = changed.some(k => ["displayText", "ttsText", "visualPrompt", "targetDurationMs"].includes(k));
    const visual = changed.some(k => ["motionMode", "activeKeyframeVersionId"].includes(k));
    if (patch.approvalStatus === "approved" && (current.currentStage !== "gate_2" || !sc.activeKeyframeVersionId)) {
      throw new Error("Setujui keyframe di Gate 2.");
    }
    Object.assign(sc, patch);
    if (!Number.isInteger(sc.targetDurationMs) || sc.targetDurationMs < 3000 || sc.targetDurationMs > 15000) {
      throw new Error("Durasi scene harus 3–15 detik.");
    }
    if (script || visual) sc.approvalStatus = "pending";
    const badge = JSON.parse(current.complianceJson).requiresEduDisclaimer;
    return {
      ...reopen(current, script ? "gate_1" : visual || patch.approvalStatus ? "gate_2" : "gate_3"),
      scenesJson: JSON.stringify(scenes),
      targetDurationSec: scenes.reduce((sum, s) => sum + s.targetDurationMs, 0) / 1000,
      complianceJson: checkText(current, scenes, JSON.parse(current.exportMetadataJson), badge),
    };
  }, { sceneId });
}

export function editProjectFirestore(base: FirestoreProjectDoc, patch: {
  selectedHook?: string; exportMetadata?: ExportMetadata; requiresEduDisclaimer?: boolean;
}) {
  return commitEdit(base, (current, scenes) => {
    const meta: ExportMetadata = patch.exportMetadata ?? JSON.parse(current.exportMetadataJson);
    const hook = patch.selectedHook;
    const changedHook = !!hook && hook !== current.selectedHook;
    if (changedHook) {
      const first = scenes[0];
      first.displayText = first.ttsText = hook;
      first.approvalStatus = "pending";
      for (const key of ["tiktokCaption", "reelsCaption"] as const) {
        if (meta[key].startsWith(current.selectedHook)) meta[key] = hook + meta[key].slice(current.selectedHook.length);
      }
    }
    const badge = patch.requiresEduDisclaimer ?? JSON.parse(current.complianceJson).requiresEduDisclaimer;
    return {
      ...reopen(current, changedHook ? "gate_1" : "gate_3"),
      ...(changedHook && { selectedHook: hook, scenesJson: JSON.stringify(scenes) }),
      exportMetadataJson: JSON.stringify(meta), complianceJson: checkText(current, scenes, meta, badge),
    };
  });
}

function newFrame(sc: StoredScene) {
  const versionNum = sc.keyframeVersions.length + 1;
  const id = makeId("kf");
  sc.keyframeVersions.unshift({
    id, versionNum, variantSeed: sc.sceneOrder * 17 + versionNum * 19,
    accentHex: ["#52525b", "#ff5a00", "#18181b"][versionNum % 3],
    secondaryHex: "#71717a", createdAt: new Date().toISOString(),
  });
  sc.activeKeyframeVersionId = id;
  sc.approvalStatus = "pending";
}

function recordStep(project: FirestoreProjectDoc, cost: PreFlightCostEstimate, jobType: string, agentRole: string): Changes {
  if (cost.exceedsCap) throw new Error("Total simulasi melebihi batas proyek. Periksa tarif atau batas di Settings.");
  const jobs: StoredJobLog[] = JSON.parse(project.jobsJson);
  jobs.unshift({
    id: makeId("job"), agentRole, jobType, status: "succeeded", progressPct: 100,
    costUsd: 0, simulatedTotalUsd: cost.projectedUsd, errorMessage: null, createdAt: new Date().toISOString(),
  });
  return { estimatedCostUsd: cost.projectedUsd, actualCostUsd: 0, jobsJson: JSON.stringify(jobs.slice(0, 25)) };
}

export function advanceGateFirestore({ project, gate, settings }: {
  project: FirestoreProjectDoc; gate: Gate; settings: FirestoreProviderSettingsDoc | null;
}) {
  return commitEdit(project, (current, scenes, latest) => {
    if (current.currentStage !== gate || !scenes.length || settings?.updatedAt !== latest?.updatedAt) conflict();
    const pack: KnowledgePackData = JSON.parse(current.knowledgePackJson);
    if (pack.research && !reviewIsCurrent(pack.research, scenes)) {
      throw new Error("Periksa kembali naskah yang berubah di tab Riset.");
    }
    const action = gate === "gate_1" ? "gate_1_to_keyframes" : gate === "gate_2" ? "gate_2_to_production" : "gate_3_to_export";
    const cost = calculatePreFlightCostClient(scenes, latest, action, simulatedSpend(current));
    if (gate === "gate_1") {
      const log = recordStep(current, cost, "simulate_keyframes", "cutaway_director");
      scenes.forEach(newFrame);
      return { ...log, currentStage: "gate_2", hasMasterAnchor: true, hasFinalExport: false,
        hasVoiceover: false, hasCover: false, scenesJson: JSON.stringify(scenes) };
    }
    if (scenes.some(s => s.approvalStatus !== "approved" || !s.keyframeVersions.some(v => v.id === s.activeKeyframeVersionId))) {
      throw new Error("Setujui semua keyframe sebelum melanjutkan.");
    }
    const badge = JSON.parse(current.complianceJson).requiresEduDisclaimer;
    const complianceJson = checkText(current, scenes, JSON.parse(current.exportMetadataJson), badge);
    if (gate === "gate_2") {
      return { ...recordStep(current, cost, "simulate_preview", "assembler_qa"), complianceJson,
        currentStage: "gate_3", hasVoiceover: false, hasCover: true, hasFinalExport: false };
    }
    return { ...recordStep(current, cost, "storyboard_json", "assembler_qa"), complianceJson,
      currentStage: "done", hasFinalExport: true };
  }, { costed: true });
}

export function regenerateSceneFirestore(project: FirestoreProjectDoc, sceneId: string, revisedPrompt?: string) {
  return commitEdit(project, (current, scenes, settings) => {
    const sc = scenes.find(s => s.id === sceneId);
    if (!sc || !current.hasMasterAnchor) throw new Error("Selesaikan Gate 1 terlebih dahulu.");
    const cost = calculatePreFlightCostClient(scenes, settings, "regenerate", simulatedSpend(current));
    const log = recordStep(current, cost, "simulate_regeneration", "cutaway_director");
    sc.visualPrompt = revisedPrompt?.trim() || sc.visualPrompt;
    newFrame(sc);
    return { ...log, ...reopen(current, "gate_2"), scenesJson: JSON.stringify(scenes) };
  }, { costed: true });
}

export async function createStyleBibleFirestore(
  uid: string,
  input: {
    name: string;
    description: string;
    lightingPrompt: string;
    cameraRules: string;
    negativePrompt: string;
    defaultVoiceId: string;
  }
) {
  const id = makeId("style");
  try {
    await setDoc(doc(db, "styleBibles", id), {
      ownerId: uid,
      name: input.name,
      description: input.description,
      lightingPrompt: input.lightingPrompt,
      materialRulesJson: JSON.stringify({
        strukturUtama: "Brushed aluminum & matte zinc",
        aksenMekanis: "Ember #ff5a00 & Graphite #18181b",
      }),
      cameraRules: input.cameraRules,
      negativePrompt: input.negativePrompt,
      defaultVoiceId: input.defaultVoiceId,
      isDefault: false,
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `styleBibles/${id}`);
  }
}

export async function setDefaultStyleBibleFirestore(
  uid: string,
  targetId: string
) {
  try {
    const q = query(
      collection(db, "styleBibles"),
      where("ownerId", "==", uid)
    );
    const snap = await getDocs(q);
    const batch = writeBatch(db);
    snap.forEach((d) => {
      batch.update(d.ref, { isDefault: d.id === targetId });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `styleBibles/${targetId}`);
  }
}

export async function updateProviderSettingsFirestore(
  uid: string,
  updates: Partial<Omit<FirestoreProviderSettingsDoc, "ownerId" | "createdAt">>
) {
  try {
    await updateDoc(doc(db, "providerSettings", uid), {
      ...updates,
      isMockMode: true,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `providerSettings/${uid}`
    );
  }
}

export function hydrateProjectAssets(project: FirestoreProjectDoc) {
  const scenes: StoredScene[] = JSON.parse(project.scenesJson || "[]");
  const exportMeta: ExportMetadata = JSON.parse(
    project.exportMetadataJson || "{}"
  );

  const masterAnchorUrl = project.hasMasterAnchor
    ? buildCutawayDataUri({
        sceneOrder: 0,
        category: project.category,
        variantSeed: 1,
        isMasterAnchor: true,
      })
    : null;

  const coverUrl = project.hasCover
    ? buildCoverDataUri({
        headline: exportMeta.coverHeadline || project.title,
        categoryLabel: project.category,
      })
    : null;

  const hydratedScenes = scenes.map((sc) => {
    const versions = sc.keyframeVersions.map((v) => ({
      id: v.id,
      versionNum: v.versionNum,
      publicUrl: buildCutawayDataUri({
        sceneOrder: sc.sceneOrder,
        category: project.category,
        variantSeed: v.variantSeed,
        accentHex: v.accentHex,
        secondaryHex: v.secondaryHex,
      }),
      createdAt: v.createdAt,
    }));
    const activeVer =
      versions.find((v) => v.id === sc.activeKeyframeVersionId) || versions[0];
    return {
      ...sc,
      keyframeUrl: sc.activeKeyframeVersionId ? activeVer?.publicUrl ?? null : null,
      keyframeVersions: versions,
    };
  });

  return { masterAnchorUrl, coverUrl, hydratedScenes };
}
