import type {
  CalloutPin,
  ComplianceReportData,
  ExportMetadata,
  GlossaryItem,
  KnowledgeComponent,
  MechanismStep,
  SensitivityLevel,
  TopicCategory,
  WordTimestamp,
} from "@/types/studio";

export interface ScoutIdea {
  title: string;
  slug: string;
  category: TopicCategory;
  sensitivityLevel: SensitivityLevel;
  hookOptions: string[];
}

export function slugifyIndonesian(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 72);
}

export function detectSensitivity(
  title: string,
  category: TopicCategory
): SensitivityLevel {
  const lower = title.toLowerCase();
  if (
    category === "persenjataan_sejarah" ||
    /senjata|pistol|senapan|peluru|peledak|bom|mesiu|pelatuk|firing pin|recoil/.test(
      lower
    )
  ) {
    return "high_scrutiny";
  }
  if (/listrik tegangan tinggi|nuklir|reaktor|kimia|tekanan ekstrem/.test(lower)) {
    return "cautious";
  }
  return "standard";
}

const SCOUT_POOL: ScoutIdea[] = [
  {
    title: "Cara Kabel Internet Bawah Laut Menyeberangi Samudra Tanpa Putus Digigit Hiu",
    slug: "cara-kabel-internet-bawah-laut-menyeberangi-samudra",
    category: "infrastruktur",
    sensitivityLevel: "standard",
    hookOptions: [
      "99% data internet dunia tidak lewat satelit, tapi lewat kabel setipis selang taman di dasar laut.",
      "Begini lapisan baja di dalam kabel bawah laut yang menahan tekanan dasar samudra.",
      "Kenapa kabel internet sedalam 8 kilometer di laut tidak pernah korsleting?",
    ],
  },
  {
    title: "Cara Rem Cakram Hidrolik Menghentikan Mobil 2 Ton Hanya dengan Injak Pedal Ringan",
    slug: "cara-rem-cakram-hidrolik-menghentikan-mobil",
    category: "mekanik",
    sensitivityLevel: "standard",
    hookOptions: [
      "Kenapa kaki manusia bisa menghentikan mobil seberat 2 ton yang melaju 100 km/jam?",
      "Di dalam roda mobilmu, minyak rem yang tak bisa dimampatkan menggandakan tenaga kakimu berkali lipat.",
      "Bedah cutaway sistem rem cakram: apa yang terjadi dalam 0,2 detik saat pedal diinjak?",
    ],
  },
  {
    title: "Cara Pintu Air Terusan Panama Mengangkat Kapal Kargo Raksasa Naik ke Gunung",
    slug: "cara-pintu-air-terusan-panama-mengangkat-kapal",
    category: "sipil",
    sensitivityLevel: "standard",
    hookOptions: [
      "Kapal seberat 100 ribu ton ini diangkat setinggi gedung 8 lantai tanpa satu pun mesin derek.",
      "Hanya pakai gravitasi dan pintu baja raksasa, begini cara kerja sistem lock Terusan Panama.",
      "Pernah penasaran bagaimana kapal bisa mendaki danau di tengah Terusan Panama?",
    ],
  },
  {
    title: "Cara Kunci Pintu Pin Tumbler Membuka Hanya untuk Satu Bentuk Anak Kunci",
    slug: "cara-kunci-pintu-pin-tumbler-bekerja",
    category: "mekanik",
    sensitivityLevel: "cautious",
    hookOptions: [
      "Di dalam lubang kunci rumahmu, ada 5 pasang pin kuningan yang harus sejajar sempurna hingga milimeter.",
      "Inilah alasan anak kunci tetanggamu bisa masuk, tapi tidak pernah bisa berputar.",
      "Bedah 3D mekanisme pin tumbler: rahasia garis potong shear line di dalam silinder kunci.",
    ],
  },
  {
    title: "Cara Turbin Pembangkit Listrik Tenaga Air Mengubah Arus Sungai Jadi Listrik Rumah",
    slug: "cara-turbin-plta-mengubah-air-jadi-listrik",
    category: "energi",
    sensitivityLevel: "standard",
    hookOptions: [
      "Air bendungan yang jatuh ini memutar magnet raksasa untuk menyalakan listrik satu kota.",
      "Dari aliran air sampai colokan di kamarmu: ini urutan mesin di dalam bendungan PLTA.",
      "Kenapa dinding bendungan PLTA selalu dibuat jauh lebih tebal di bagian bawahnya?",
    ],
  },
];

export function mockScoutIdeas(existingSlugs: string[]): ScoutIdea[] {
  const existingSet = new Set(existingSlugs);
  const fresh = SCOUT_POOL.filter((item) => !existingSet.has(item.slug));
  if (fresh.length >= 2) return fresh.slice(0, 3);
  const ts = Date.now().toString().slice(-4);
  return [
    {
      title: `Cara Kerja Eskalator Mal Menyembunyikan Anak Tangga di Bawah Lantai (#${ts})`,
      slug: `cara-kerja-eskalator-mal-${ts}`,
      category: "mekanik",
      sensitivityLevel: "standard",
      hookOptions: [
        "Ke mana perginya anak tangga eskalator setelah masuk ke bawah lantai?",
        "Di bawah pelat logam eskalator, rantai baja dan rel ganda melipat anak tangga jadi datar.",
      ],
    },
  ];
}

export function mockBuildKnowledgePack(params: {
  title: string;
  category: TopicCategory;
}): {
  summaryId: string;
  components: KnowledgeComponent[];
  mechanismSteps: MechanismStep[];
  scaleAnalogies: string[];
  glossary: GlossaryItem[];
  verifiedFacts: string[];
  sources: string[];
} {
  const lower = params.title.toLowerCase();

  if (
    params.category === "persenjataan_sejarah" ||
    /senjata|pistol|pelatuk|firing pin|recoil/.test(lower)
  ) {
    return {
      summaryId:
        "Mekanisme senjata api semi-otomatis bekerja lewat rantai reaksi mekanis murni tanpa listrik: tarikan pelatuk melepas sear dan firing pin, tekanan gas hasil pembakaran mendorong proyektil ke depan sekaligus menggerakkan slide ke belakang untuk membuang selongsong dan mengompresi recoil spring agar siklus berulang.",
      components: [
        {
          name: "Trigger & Trigger Bar (Pelatuk)",
          function: "Tuas mekanis awal yang memindahkan gerakan jari ke mekanisme pengunci (sear).",
          cutawayColor: "#fb4903",
        },
        {
          name: "Sear & Firing Pin (Pena Pemukul)",
          function: "Menahan energi pegas lalu melepaskannya secara lurus ke titik primer di pangkal selongsong.",
          cutawayColor: "#ffd731",
        },
        {
          name: "Chamber & Barrel (Ruang & Laras Beralur)",
          function: "Menahan tekanan gas tinggi dan memutar proyektil lewat alur rifling agar lintasan stabil.",
          cutawayColor: "#4da2ff",
        },
        {
          name: "Slide & Extractor (Penggeser & Penarik)",
          function: "Bergerak mundur akibat gaya reaksi recoil untuk menarik dan membuang selongsong kosong.",
          cutawayColor: "#cccccc",
        },
        {
          name: "Recoil Spring (Pegas Pengembali)",
          function: "Menyimpan energi saat slide mundur lalu mendorong slide kembali maju mengambil selongsong baru.",
          cutawayColor: "#55db9c",
        },
      ],
      mechanismSteps: [
        {
          step: 1,
          title: "Tarikan Pelatuk & Pelepasan Sear",
          explanation: "Saat pelatuk ditarik, tuas penghubung melepaskan pengait sear yang menahan firing pin.",
        },
        {
          step: 2,
          title: "Impak Mekanis ke Primer",
          explanation: "Pegas mendorong firing pin ke depan dalam hitungan milidetik untuk memicu pemantik.",
        },
        {
          step: 3,
          title: "Ekspansi Gas Bertekanan Tinggi",
          explanation: "Gas memuai sangat cepat di ruang tertutup, menciptakan gaya dorong ke depan dan gaya reaksi ke belakang.",
        },
        {
          step: 4,
          title: "Siklus Mundur Slide & Ejeksi",
          explanation: "Hukum ketiga Newton mendorong slide mundur, menarik selongsong kosong keluar lewat lubang ejeksi.",
        },
        {
          step: 5,
          title: "Pengembalian oleh Recoil Spring",
          explanation: "Pegas recoil yang terkompresi melenting kembali, mendorong slide maju dan mengunci siklus siap ulang.",
        },
      ],
      scaleAnalogies: [
        "Seluruh siklus mekanis dari tarikan pelatuk hingga slide menutup kembali terjadi kurang dari 0,05 detik, lebih cepat dari kedipan mata manusia.",
        "Alur spiral (rifling) di dalam laras memutar benda seperti putaran bola rugby agar tidak oleng di udara.",
      ],
      glossary: [
        { term: "Firing Pin", phoneticId: "fay-ring pin", meaning: "Batang logam tipis pemukul titik pemantik." },
        { term: "Recoil Spring", phoneticId: "ri-koil spring", meaning: "Pegas baja pengembali mekanisme penggeser." },
        { term: "Rifling", phoneticId: "raif-ling", meaning: "Alur spiral di dinding dalam laras untuk stabilitas rotasi." },
      ],
      verifiedFacts: [
        "Mekanisme semi-otomatis hanya menyelesaikan satu siklus per satu tarikan pelatuk berkat komponen disconnector.",
        "Hukum gerak ketiga Newton (aksi-reaksi) menjadi prinsip utama di balik sistem blowback dan short-recoil.",
        "Framing visual hanya menampilkan diagram skematik edukasi cutaway mekanikal tanpa instruksi manufaktur.",
      ],
      sources: [
        "Encyclopaedia Britannica: Mechanical Action of Small Arms (Historical Engineering)",
        "Engineering Principles of Recoil-Operated Mechanisms (Physics Reference)",
      ],
    };
  }

  if (params.category === "sipil" || /gedung|pencakar|gempa|bandul|tmd/.test(lower)) {
    return {
      summaryId:
        "Gedung pencakar langit modern tidak dibuat kaku seperti batu, melainkan dirancang fleksibel dan dilengkapi Tuned Mass Damper (bandul baja raksasa di puncak) serta fondasi tiang pancang dalam yang mengimbangi ayunan gempa dan angin kencang.",
      components: [
        {
          name: "Deep Pile Foundation (Tiang Pancang)",
          function: "Menancapkan struktur beton bertulang hingga lapisan batuan dasar keras di bawah tanah lunak.",
          cutawayColor: "#cccccc",
        },
        {
          name: "Steel Core & Outrigger",
          function: "Tulang punggung baja-beton di tengah gedung yang menahan beban gravitasi dan puntiran lateral.",
          cutawayColor: "#4da2ff",
        },
        {
          name: "Tuned Mass Damper (Bandul 660 Ton)",
          function: "Bola baja raksasa tergantung kabel yang berayun berlawanan arah dengan goyangan gedung.",
          cutawayColor: "#fb4903",
        },
        {
          name: "Hydraulic Shock Pistons",
          function: "Peredam oli bertekanan di sekeliling bandul yang mengubah energi kinetik ayunan menjadi panas.",
          cutawayColor: "#55db9c",
        },
      ],
      mechanismSteps: [
        {
          step: 1,
          title: "Gelombang Gempa Menggeser Fondasi",
          explanation: "Saat tanah bergeser mendadak, struktur gedung bagian atas cenderung tertinggal lalu ikut berayun.",
        },
        {
          step: 2,
          title: "Kelenturan Rangka Baja",
          explanation: "Sambungan baja fleksibel menyerap regangan sehingga beton tidak retak patah seketika.",
        },
        {
          step: 3,
          title: "Ayunan Lawan Arah Bandul TMD",
          explanation: "Saat puncak gedung miring ke kanan, bandul 660 ton berayun ke kiri untuk melawan momentumnya.",
        },
        {
          step: 4,
          title: "Disipasi Energi oleh Piston Hidrolik",
          explanation: "Delapan piston hidrolik mengerem gerak bandul dan mengurangi goyangan puncak hingga 40 persen.",
        },
      ],
      scaleAnalogies: [
        "Massa bandul baja 660 ton di Taipei 101 setara dengan berat lebih dari 100 ekor gajah dewasa yang digantung di lantai 87.",
      ],
      glossary: [
        { term: "TMD", phoneticId: "ti-em-di", meaning: "Tuned Mass Damper, peredam massa tersinkronisasi." },
        { term: "Outrigger", phoneticId: "aut-ri-ger", meaning: "Balok penghubung inti gedung ke kolom luar." },
      ],
      verifiedFacts: [
        "Tuned Mass Damper di Taipei 101 terbuat dari 41 pelat baja berlapis berdiameter 5,5 meter.",
        "Sistem peredam pasif ini bekerja murni memanfaatkan inersia dan gravitasi tanpa butuh listrik saat pemadaman gempa.",
      ],
      sources: [
        "Council on Tall Buildings and Urban Habitat (CTBUH) Structural Damping Reference",
        "ASCE Seismic Design Principles for High-Rise Structures",
      ],
    };
  }

  // Generic robust Indonesian How-Things-Work engineering breakdown
  return {
    summaryId: `${params.title} bekerja dengan menggabungkan rangka pelindung luar, komponen penggerak internal, serta sistem distribusi gaya terukur agar energi dapat dialirkan secara aman dan efisien.`,
    components: [
      {
        name: "Rangka Pelindung Luar (Outer Housing)",
        function: "Melindungi mekanisme inti dari tekanan lingkungan dan menjaga kesejajaran komponen.",
        cutawayColor: "#cccccc",
      },
      {
        name: "Penggerak Utama (Core Actuator)",
        function: "Mengubah energi awal menjadi gerak mekanis terarah dengan torsi stabil.",
        cutawayColor: "#fb4903",
      },
      {
        name: "Saluran Transmisi & Kontrol",
        function: "Mengalirkan tenaga dan mengatur ritme kerja antar bagian agar tidak saling bertabrakan.",
        cutawayColor: "#4da2ff",
      },
      {
        name: "Peredam & Pengunci Keamanan",
        function: "Menjaga tekanan tetap dalam batas aman serta mencegah keausan dini.",
        cutawayColor: "#55db9c",
      },
    ],
    mechanismSteps: [
      {
        step: 1,
        title: "Pemicu Awal & Input Energi",
        explanation: "Sistem menerima input gaya, tekanan fluida, atau arus yang memicu fase pertama.",
      },
      {
        step: 2,
        title: "Transmisi Mekanis Internal",
        explanation: "Komponen inti meneruskan gaya melewati jalur terukur dengan kerugian energi seminimal mungkin.",
      },
      {
        step: 3,
        title: "Regulasi Tekanan & Keseimbangan",
        explanation: "Sensor mekanis atau katup penyeimbang menjaga agar struktur tidak mengalami beban berlebih.",
      },
      {
        step: 4,
        title: "Output Kerja & Siklus Berulang",
        explanation: "Hasil kerja akhir tercapai dan sistem kembali ke posisi siap untuk siklus berikutnya.",
      },
    ],
    scaleAnalogies: [
      "Presisi celah antar komponennya lebih tipis daripada sehelai kertas fotokopi.",
    ],
    glossary: [
      { term: "Actuator", phoneticId: "ak-tu-a-tor", meaning: "Komponen penggerak yang mengubah energi menjadi gerak fisik." },
      { term: "Cutaway", phoneticId: "kat-a-wey", meaning: "Teknik irisan melintang untuk melihat isi dalam sebuah objek." },
    ],
    verifiedFacts: [
      "Setiap tahapan dirancang berurutan secara kausal sehingga mudah divisualisasikan dalam format 3D cutaway 9:16.",
    ],
    sources: [
      "Mechanical Engineering Principles & Systems Reference",
    ],
  };
}

export function mockGenerateStoryboard(params: {
  title: string;
  selectedHook: string;
  category: TopicCategory;
  knowledge: ReturnType<typeof mockBuildKnowledgePack>;
}) {
  const { title, selectedHook, knowledge } = params;
  const steps = knowledge.mechanismSteps;
  const comps = knowledge.components;

  const scenes: Array<{
    sceneOrder: number;
    beatType: "hook" | "context" | "mechanism" | "climax" | "outro";
    title: string;
    displayText: string;
    ttsText: string;
    targetDurationMs: number;
    motionMode: "i2v" | "still_25d";
    cameraMotion: "push_in" | "slow_orbit" | "pan_cutaway" | "pull_out";
    visualPrompt: string;
    callouts: CalloutPin[];
    sfxCuePrompt: string;
  }> = [];

  const cleanCalloutLabel = (raw: string) =>
    raw
      .replace(/\s*\(.*?\)/g, "")
      .trim()
      .toUpperCase()
      .slice(0, 24);

  // Scene 1: Hook
  scenes.push({
    sceneOrder: 1,
    beatType: "hook",
    title: "Hook Pembuka 3D Cutaway",
    displayText: selectedHook || `Pernah penasaran bagaimana isi dalam dari ${title}?`,
    ttsText: selectedHook || `Pernah penasaran, bagaimana isi dalam dari ${title}?`,
    targetDurationMs: 7000,
    motionMode: "i2v",
    cameraMotion: "push_in",
    visualPrompt: `3D isometric studio cutaway overview of ${title}, clean cross-section exposing internal components, brushed steel and matte neutral surfaces, crisp ambient occlusion, zero text, zero labels`,
    callouts: [
      {
        id: "c-1",
        label: cleanCalloutLabel(comps[0]?.name || "STRUKTUR UTAMA"),
        sublabel: "IRISAN 3D CUTAWAY",
        x: 64,
        y: 48,
        anchor: "top-right",
        appearAtMs: 1100,
      },
    ],
    sfxCuePrompt: "crisp cinematic mechanical whoosh and low resonant hum",
  });

  // Mechanism scenes (up to 4)
  steps.slice(0, 4).forEach((st, idx) => {
    const comp = comps[idx % comps.length];
    const isHero = idx === 0 || idx === 2;
    let ttsText = `${st.title}. ${st.explanation}`;
    for (const g of knowledge.glossary) {
      const regex = new RegExp(`\\b${g.term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi");
      ttsText = ttsText.replace(regex, g.phoneticId);
    }

    scenes.push({
      sceneOrder: idx + 2,
      beatType: idx === 3 ? "climax" : "mechanism",
      title: `Tahap ${st.step}: ${st.title}`,
      displayText: `${st.title}: ${st.explanation}`,
      ttsText,
      targetDurationMs: 9000,
      motionMode: isHero ? "i2v" : "still_25d",
      cameraMotion: isHero ? "slow_orbit" : "pan_cutaway",
      visualPrompt: `3D technical cutaway close-up focusing on ${comp?.name || st.title} during ${st.explanation}, highlighted accent material, studio clay-metal render, zero text, zero numbers`,
      callouts: [
        {
          id: `c-${idx + 2}`,
          label: cleanCalloutLabel(comp?.name || st.title),
          sublabel: `TAHAP ${st.step}`,
          x: idx % 2 === 0 ? 68 : 34,
          y: idx % 2 === 0 ? 46 : 56,
          anchor: idx % 2 === 0 ? "top-right" : "bottom-left",
          appearAtMs: 1200,
        },
      ],
      sfxCuePrompt: `precision mechanical sound effect for ${st.title.toLowerCase()}`,
    });
  });

  // Final Outro scene
  const analogy = knowledge.scaleAnalogies[0] || "Semua bekerja presisi dalam hitungan detik.";
  scenes.push({
    sceneOrder: scenes.length + 1,
    beatType: "outro",
    title: "Analogi Skala & Penutup",
    displayText: `${analogy} Mau kita bedah cara kerja benda apa lagi di episode berikutnya?`,
    ttsText: `${analogy} Mau kita bedah cara kerja benda apa lagi di episode berikutnya?`,
    targetDurationMs: 8500,
    motionMode: "still_25d",
    cameraMotion: "pull_out",
    visualPrompt: `Wide 3D isometric cutaway pull-out showing complete working assembly of ${title}, clean light studio backdrop, zero text, zero watermark`,
    callouts: [
      {
        id: `c-outro`,
        label: "SIKLUS LENGKAP",
        sublabel: "EDUKASI MEKANIKAL",
        x: 52,
        y: 52,
        anchor: "top-right",
        appearAtMs: 900,
      },
    ],
    sfxCuePrompt: "clean final mechanical lock click and soft decay",
  });

  return scenes;
}

export function mockBuildWordAlignment(
  scenes: Array<{ sceneOrder: number; displayText: string; targetDurationMs: number }>
): { words: WordTimestamp[]; totalDurationMs: number } {
  const words: WordTimestamp[] = [];
  let cursor = 0;

  for (const sc of scenes) {
    const tokens = sc.displayText.trim().split(/\s+/).filter(Boolean);
    const perWord = Math.max(180, Math.floor(sc.targetDurationMs / Math.max(1, tokens.length)));
    tokens.forEach((word, i) => {
      const startMs = cursor + i * perWord;
      const endMs = Math.min(cursor + sc.targetDurationMs, startMs + perWord - 20);
      words.push({
        word,
        startMs,
        endMs: Math.max(startMs + 80, endMs),
        sceneOrder: sc.sceneOrder,
      });
    });
    cursor += sc.targetDurationMs;
  }

  return { words, totalDurationMs: cursor };
}

export function mockRunComplianceAudit(params: {
  projectId: string;
  title: string;
  category: TopicCategory;
  sensitivityLevel: SensitivityLevel;
  allScriptText: string;
}): Omit<ComplianceReportData, "id" | "createdAt"> {
  const lower = `${params.title} ${params.allScriptText}`.toLowerCase();
  const flaggedPhrases: ComplianceReportData["flaggedPhrases"] = [];

  if (/senjata api|pistol|peluru|tembak|meledak/.test(lower)) {
    flaggedPhrases.push(
      {
        original: "senjata api / tembak",
        suggestion: "mekanisme recoil historis / diagram mekanikal",
        reason: "Kata pemicu moderasi otomatis di caption TikTok sering menurunkan jangkauan FYP.",
      },
      {
        original: "peluru / ledakan mesiu",
        suggestion: "proyektil / ekspansi gas bertekanan tinggi",
        reason: "Terminologi fisika edukatif menjaga klasifikasi konten tetap pada kategori Sains & Edukasi.",
      }
    );
  }

  if (params.sensitivityLevel === "high_scrutiny" || flaggedPhrases.length > 0) {
    return {
      projectId: params.projectId,
      overallRisk: "caution",
      platformScores: [
        {
          platform: "tiktok",
          label: "TikTok",
          risk: "caution",
          notes:
            "Gunakan framing diagram 3D cutaway transparan non-realistis, ganti kata pemicu di caption, dan aktifkan badge Simulasi Edukasi Mekanikal.",
        },
        {
          platform: "reels",
          label: "Instagram Reels",
          risk: "caution",
          notes:
            "Aman selama fokus 100% pada prinsip fisika & sejarah teknik tanpa ajakan modifikasi atau perakitan ilegal.",
        },
        {
          platform: "shorts",
          label: "YouTube Shorts",
          risk: "safe",
          notes:
            "Konten edukasi mekanikal cutaway sesuai kebijakan YouTube selama tidak menampilkan panduan perakitan senjata ilegal.",
        },
      ],
      flaggedPhrases,
      requiresEduDisclaimer: true,
      visualSafetyNotes:
        "WAJIB: Pertahankan warna material cutaway edukatif non-gore, dilarang menampilkan instruksi dimensi manufaktur / 3D printing senjata.",
    };
  }

  return {
    projectId: params.projectId,
    overallRisk: "safe",
    platformScores: [
      {
        platform: "tiktok",
        label: "TikTok",
        risk: "safe",
        notes: "Aman penuh untuk distribusi FYP kategori Edukasi & Rekayasa.",
      },
      {
        platform: "reels",
        label: "Instagram Reels",
        risk: "safe",
        notes: "Tidak ada indikasi kata sensitif atau visual berisiko.",
      },
      {
        platform: "shorts",
        label: "YouTube Shorts",
        risk: "safe",
        notes: "Ramah monetisasi penuh untuk kategori Sains & Teknologi.",
      },
    ],
    flaggedPhrases: [],
    requiresEduDisclaimer: false,
    visualSafetyNotes: "Visual 3D cutaway aman di seluruh platform 9:16.",
  };
}

export function mockGenerateExportMetadata(params: {
  title: string;
  selectedHook: string;
  category: TopicCategory;
  requiresDisclaimer: boolean;
}): ExportMetadata {
  const safeBase = params.requiresDisclaimer
    ? `${params.selectedHook} (Simulasi diagram fisika & edukasi mekanikal 3D cutaway).`
    : `${params.selectedHook} Begini mekanisme aslinya jika dibelah dengan 3D cutaway.`;

  return {
    tiktokCaption: `${safeBase} Mau bedah mekanisme apa lagi?`,
    tiktokHashtags: ["#carakerja", "#3dcutaway", "#edukasiteknik", "#howthingswork", "#sains"],
    reelsCaption: `${safeBase}\n\nSimpan video ini kalau kamu suka melihat cara kerja dunia dari dalam.`,
    reelsHashtags: ["#teknik", "#edukasi", "#3dcutaway", "#rekayasa", "#faktaunik"],
    shortsTitle: `${params.title.slice(0, 82)} (3D Cutaway)`,
    shortsDescription: `${params.title}. Penjelasan singkat 3D cutaway dalam Bahasa Indonesia tentang urutan mekanis di balik cara kerja teknologi dan rekayasa sehari-hari.`,
    shortsTags: ["cara kerja", "3D cutaway", "edukasi teknik", params.category, "how things work"],
    coverHeadline: params.title.toUpperCase().slice(0, 56),
  };
}
