"use client";

import {
  collection,
  doc,
  getDoc,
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
  TopicCategory,
} from "@/types/studio";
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
  const defaultStyleId = `style-clay-${ownerId.slice(0, 6)}`;
  const altStyleId = `style-cad-${ownerId.slice(0, 6)}`;
  const topicTbmId = `topic-tbm-${ownerId.slice(0, 6)}`;
  const topicFirearmId = `topic-gun-${ownerId.slice(0, 6)}`;
  const topicBuildingId = `topic-tmd-${ownerId.slice(0, 6)}`;
  const projTbmId = `proj-tbm-${ownerId.slice(0, 6)}`;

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
    id: `kp-tbm-${ownerId.slice(0, 6)}`,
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
    id: `comp-tbm-${ownerId.slice(0, 6)}`,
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
      estimatedCostUsd: 1.04,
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
    const existing = await getDoc(settingsRef);
    if (existing.exists()) return;

    const seed = buildShowcaseSeed(uid);
    const batch = writeBatch(db);
    batch.set(settingsRef, seed.providerSettings);
    for (const sb of seed.styleBibles) {
      const { id, ...rest } = sb;
      batch.set(doc(db, "styleBibles", id), rest);
    }
    for (const t of seed.topics) {
      const { id, ...rest } = t;
      batch.set(doc(db, "topics", id), rest);
    }
    for (const p of seed.projects) {
      const { id, ...rest } = p;
      batch.set(doc(db, "projects", id), rest);
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `providerSettings/${uid}`);
  }
}

export function calculatePreFlightCostClient(
  scenes: StoredScene[],
  settings: FirestoreProviderSettingsDoc | null,
  stageAction: PreFlightCostEstimate["stageAction"]
): PreFlightCostEstimate {
  const providers: ProviderEntry[] = settings
    ? JSON.parse(settings.providersJson || "[]")
    : DEFAULT_PROVIDERS;
  const map = new Map(providers.map((p) => [p.capability, p.unitCostUsd]));
  const isMockMode = settings ? settings.isMockMode : true;
  const hardBudgetCapUsd = settings ? settings.hardBudgetCapUsd : 5.0;
  const breakdown: PreFlightCostEstimate["breakdown"] = [];

  if (stageAction === "gate_1_to_keyframes") {
    const imgUnit = map.get("image") ?? 0.04;
    breakdown.push(
      {
        label: "Master Style Anchor 3D Cutaway",
        quantity: 1,
        unitCostUsd: imgUnit,
        subtotalLiveUsd: Number(imgUnit.toFixed(3)),
      },
      {
        label: "Keyframe 3D Cutaway per Scene",
        quantity: scenes.length,
        unitCostUsd: imgUnit,
        subtotalLiveUsd: Number((scenes.length * imgUnit).toFixed(3)),
      }
    );
  } else if (stageAction === "gate_2_to_production") {
    const videoUnit = map.get("video") ?? 0.28;
    const ttsUnit = map.get("tts") ?? 0.08;
    const sfxUnit = map.get("sfx") ?? 0.02;
    const i2vCount = scenes.filter((s) => s.motionMode === "i2v").length;
    const stillCount = scenes.filter((s) => s.motionMode === "still_25d").length;
    const sfxCount = scenes.filter((s) => s.sfxCuePrompt.trim().length > 0).length;

    breakdown.push(
      {
        label: "Klip AI Image-to-Video (Hero Scene)",
        quantity: i2vCount,
        unitCostUsd: videoUnit,
        subtotalLiveUsd: Number((i2vCount * videoUnit).toFixed(3)),
      },
      {
        label: "Animasi 2.5D Remotion (Detail Scene)",
        quantity: stillCount,
        unitCostUsd: 0,
        subtotalLiveUsd: 0,
      },
      {
        label: "Master Voiceover Indonesia + Word Sync",
        quantity: 1,
        unitCostUsd: ttsUnit,
        subtotalLiveUsd: Number(ttsUnit.toFixed(3)),
      },
      {
        label: "SFX Mekanikal per Scene",
        quantity: sfxCount,
        unitCostUsd: sfxUnit,
        subtotalLiveUsd: Number((sfxCount * sfxUnit).toFixed(3)),
      }
    );
  } else {
    breakdown.push({
      label: "Render Export Pack 1080x1920 + Cover",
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
    try {
      await setDoc(doc(db, "topics", id), topicBody);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `topics/${id}`);
    }
  } else {
    try {
      await updateDoc(doc(db, "topics", topic.id), { status: "in_production" });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `topics/${topic.id}`);
    }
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
  const totalSec = Math.round(
    scenes.reduce((acc, s) => acc + s.targetDurationMs, 0) / 1000
  );
  const est = calculatePreFlightCostClient(
    scenes,
    params.settings,
    "gate_2_to_production"
  );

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
    estimatedCostUsd: est.estimatedLiveUsd,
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
    await setDoc(doc(db, "projects", projectId), payload);
    return projectId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `projects/${projectId}`);
  }
}

export async function updateProjectDocFirestore(
  projectId: string,
  updates: Partial<Omit<FirestoreProjectDoc, "id" | "ownerId" | "createdAt">>
) {
  try {
    await updateDoc(doc(db, "projects", projectId), {
      ...updates,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `projects/${projectId}`);
  }
}

export async function advanceGateFirestore(params: {
  project: FirestoreProjectDoc;
  gate: "gate_1" | "gate_2" | "gate_3";
  settings: FirestoreProviderSettingsDoc | null;
}) {
  const { project, gate, settings } = params;
  const now = new Date().toISOString();
  const scenes: StoredScene[] = JSON.parse(project.scenesJson || "[]");
  const jobs: StoredJobLog[] = JSON.parse(project.jobsJson || "[]");

  if (gate === "gate_1") {
    const cost = calculatePreFlightCostClient(
      scenes,
      settings,
      "gate_1_to_keyframes"
    );
    if (cost.exceedsCap) {
      throw new Error(
        `Estimasi biaya ($${cost.actualChargedUsd}) melewati Hard Budget Cap ($${cost.hardBudgetCapUsd}).`
      );
    }

    const updatedScenes: StoredScene[] = scenes.map((sc, idx) => {
      const nextNum = sc.keyframeVersions.length + 1;
      const newVerId = makeId("kf");
      return {
        ...sc,
        activeKeyframeVersionId: newVerId,
        keyframeVersions: [
          {
            id: newVerId,
            versionNum: nextNum,
            variantSeed: sc.sceneOrder * 11 + nextNum * 5,
            accentHex: "#ff5a00",
            secondaryHex: idx % 2 === 0 ? "#52525b" : "#3f3f46",
            createdAt: now,
          },
          ...sc.keyframeVersions,
        ],
      };
    });

    jobs.unshift({
      id: makeId("job"),
      agentRole: "cutaway_director",
      jobType: "generate_keyframes",
      status: "succeeded",
      progressPct: 100,
      costUsd: cost.actualChargedUsd,
      errorMessage: null,
      createdAt: now,
    });

    await updateProjectDocFirestore(project.id, {
      currentStage: "gate_2",
      hasMasterAnchor: true,
      scenesJson: JSON.stringify(updatedScenes),
      jobsJson: JSON.stringify(jobs.slice(0, 25)),
      actualCostUsd: Number(
        (project.actualCostUsd + cost.actualChargedUsd).toFixed(3)
      ),
    });
    return;
  }

  if (gate === "gate_2") {
    const cost = calculatePreFlightCostClient(
      scenes,
      settings,
      "gate_2_to_production"
    );
    if (cost.exceedsCap) {
      throw new Error(
        `Estimasi produksi ($${cost.actualChargedUsd}) melewati Hard Budget Cap ($${cost.hardBudgetCapUsd}).`
      );
    }

    const approvedScenes = scenes.map((s) => ({
      ...s,
      approvalStatus: "approved",
    }));

    const allScript = approvedScenes.map((s) => s.displayText).join(" ");
    const audit = mockRunComplianceAudit({
      projectId: project.id,
      title: project.title,
      category: project.category,
      sensitivityLevel: project.sensitivityLevel as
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

    jobs.unshift(
      {
        id: makeId("job"),
        agentRole: "assembler_qa",
        jobType: "assemble_and_audit",
        status: "succeeded",
        progressPct: 100,
        costUsd: cost.actualChargedUsd,
        errorMessage: null,
        createdAt: now,
      },
      {
        id: makeId("job"),
        agentRole: "audio_engineer",
        jobType: "generate_voiceover_and_sync",
        status: "succeeded",
        progressPct: 100,
        costUsd: 0,
        errorMessage: null,
        createdAt: now,
      },
      {
        id: makeId("job"),
        agentRole: "cutaway_director",
        jobType: "generate_motion_clips",
        status: "succeeded",
        progressPct: 100,
        costUsd: 0,
        errorMessage: null,
        createdAt: now,
      }
    );

    await updateProjectDocFirestore(project.id, {
      currentStage: "gate_3",
      hasVoiceover: true,
      hasCover: true,
      scenesJson: JSON.stringify(approvedScenes),
      complianceJson: JSON.stringify(compliance),
      jobsJson: JSON.stringify(jobs.slice(0, 25)),
      actualCostUsd: Number(
        (project.actualCostUsd + cost.actualChargedUsd).toFixed(3)
      ),
    });
    return;
  }

  // Gate 3 -> Finalize Export Pack
  jobs.unshift({
    id: makeId("job"),
    agentRole: "assembler_qa",
    jobType: "render_export_pack",
    status: "succeeded",
    progressPct: 100,
    costUsd: 0,
    errorMessage: null,
    createdAt: now,
  });

  await updateProjectDocFirestore(project.id, {
    currentStage: "done",
    hasFinalExport: true,
    jobsJson: JSON.stringify(jobs.slice(0, 25)),
  });
}

export async function regenerateSceneFirestore(
  project: FirestoreProjectDoc,
  sceneId: string,
  revisedPrompt?: string
) {
  const now = new Date().toISOString();
  const scenes: StoredScene[] = JSON.parse(project.scenesJson || "[]");
  const jobs: StoredJobLog[] = JSON.parse(project.jobsJson || "[]");

  const updatedScenes = scenes.map((sc) => {
    if (sc.id !== sceneId) return sc;
    const nextNum = sc.keyframeVersions.length + 1;
    const newId = makeId("kf");
    const accents = ["#ff5a00", "#18181b", "#52525b"];
    return {
      ...sc,
      visualPrompt: revisedPrompt?.trim() || sc.visualPrompt,
      approvalStatus: "pending",
      activeKeyframeVersionId: newId,
      keyframeVersions: [
        {
          id: newId,
          versionNum: nextNum,
          variantSeed: sc.sceneOrder * 17 + nextNum * 19,
          accentHex: accents[nextNum % accents.length],
          secondaryHex: "#71717a",
          createdAt: now,
        },
        ...sc.keyframeVersions,
      ],
    };
  });

  jobs.unshift({
    id: makeId("job"),
    agentRole: "cutaway_director",
    jobType: "regenerate_scene_keyframe",
    status: "succeeded",
    progressPct: 100,
    costUsd: 0,
    errorMessage: null,
    createdAt: now,
  });

  await updateProjectDocFirestore(project.id, {
    scenesJson: JSON.stringify(updatedScenes),
    jobsJson: JSON.stringify(jobs.slice(0, 25)),
  });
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
      keyframeUrl: activeVer?.publicUrl || null,
      keyframeVersions: versions,
    };
  });

  return { masterAnchorUrl, coverUrl, hydratedScenes };
}
