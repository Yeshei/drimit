// Synthetic reference data, never used by the application.
export function fixture() {
  const sources = [
    {
      title: "Air",
      url: "https://example.org/air",
      excerpt:
        "Air dapat berubah menjadi uap melalui penguapan. Perubahan ini dipengaruhi suhu lingkungan.",
    },
    {
      title: "Kondensasi",
      url: "https://example.org/awan",
      excerpt:
        "Saat mendingin uap air dapat berubah menjadi butiran air. Proses ini disebut kondensasi.",
    },
  ];
  return {
    topic: "Siklus air",
    model: "gemini-test",
    generatedAt: "2026-01-01T00:00:00Z",
    sources,
    scenes: Array.from({ length: 6 }, (_, i) => {
      const claim = sources[i % 2].excerpt.split(".")[0];
      return {
        claim,
        title: "Bagian " + (i + 1),
        source: (i % 2) + 1,
        evidence: claim,
        ttsText: claim,
        displayText: claim,
        visualPrompt: "Tetesan air pada kaca",
        label: "Air",
        supported: true,
        reason: "Tercantum dalam kutipan.",
      };
    }),
  };
}
