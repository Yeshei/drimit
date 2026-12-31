import type { ResearchSource } from "../types/studio";

type Language = "id" | "en";
type Page = {
  title: string;
  pageid: number;
  index: number;
  extract?: string;
  pageprops?: { wikibase_item?: string; disambiguation?: string };
  langlinks?: { title: string }[];
};
type Article = {
  source: ResearchSource;
  item?: string;
  translation?: string;
};

async function search(
  term: string,
  language: Language,
  signal: AbortSignal,
  request: typeof fetch,
) {
  const params = new URLSearchParams({
    action: "query",
    origin: "*",
    format: "json",
    formatversion: "2",
    generator: "search",
    gsrsearch: term,
    gsrlimit: "6",
    gsrnamespace: "0",
    prop: "extracts|pageprops|langlinks",
    lllang: language === "id" ? "en" : "id",
    lllimit: "10",
    ppprop: "wikibase_item|disambiguation",
    exintro: "1",
    explaintext: "1",
    exchars: "1200",
    exlimit: "6",
  });
  const origin = language === "id" ? "https://id.wikipedia.org" : "https://en.wikipedia.org";
  const response = await request(origin + "/w/api.php?" + params, {
    signal,
    referrerPolicy: "no-referrer",
    credentials: "omit",
    redirect: "error",
  });
  if (!response.ok) throw new Error("Wikipedia");
  const data = await response.json();
  if (data.error) throw new Error("Wikipedia");
  const rows: Page[] = data.query?.pages ?? [];
  const articles: Article[] = [];
  for (const row of rows.sort((a, b) => a.index - b.index)) {
    const excerpt = row.extract?.replace(/\s+/g, " ").trim().slice(0, 2000);
    if (
      !excerpt ||
      excerpt.length < 60 ||
      !row.title ||
      row.title.length > 180 ||
      !Number.isSafeInteger(row.pageid) ||
      row.pageid < 1 ||
      row.pageprops?.disambiguation !== undefined
    )
      continue;
    articles.push({
      source: { title: row.title, url: origin + "/?curid=" + row.pageid, excerpt },
      item: row.pageprops?.wikibase_item,
      translation: row.langlinks?.[0]?.title,
    });
  }
  return articles;
}

export async function findSources(term: string, lang: Language) {
  const rows = await search(term, lang, AbortSignal.timeout(12000), fetch);
  return rows.map((row) => row.source);
}

const filler = new Set(
  (
    "bagaimana bagaimanakah gimana mengapa kenapa apa apakah cara kerja bekerja proses sistem " +
    "yang dengan dan atau untuk bisa dapat itu ini dari di pada dalam ke oleh saat setelah sebelum " +
    "terjadi terbentuk membuat menjadi tentang fakta unik menarik dibalik balik sebenarnya " +
    "how why what is the a an does do work works of in on and"
  ).split(" "),
);
function words(text: string) {
  return [
    ...new Set(
      text
        .toLowerCase()
        .match(/[\p{L}\p{N}]+/gu)
        ?.filter((word) => !filler.has(word)),
    ),
  ];
}
function overlap(terms: string[], text: string) {
  const tokens = new Set(words(text));
  return terms.filter((term) => tokens.has(term)).length;
}

export async function discoverSources(
  topic: string,
  signal: AbortSignal,
  request: typeof fetch = fetch,
  publications?: (
    query: string,
    signal: AbortSignal,
  ) => Promise<{ sources: ResearchSource[]; partial: boolean }>,
) {
  signal.throwIfAborted();
  const terms = words(topic);
  if (!terms.length)
    throw new Error("Gunakan nama benda atau fenomena yang ingin dibahas sebagai kata kunci.");
  // A failing language or keyword variation should not discard other successful searches.
  let failed = false;
  async function lookup(query: string, language: Language) {
    try {
      return await search(
        query,
        language,
        AbortSignal.any([signal, AbortSignal.timeout(4500)]),
        request,
      );
    } catch {
      signal.throwIfAborted();
      failed = true;
      return [];
    }
  }
  const queries = [terms.join(" ")];
  if (terms.length > 2) queries.push(terms.slice(0, 2).join(" "));
  const initial = (await Promise.all(queries.map((query) => lookup(query, "id")))).flat();
  // Prefer a direct subject match over incidental mentions in a long introduction.
  function rank(article: Article) {
    const { title, excerpt } = article.source;
    const names = words(title);
    const hits = overlap(terms, title);
    const lead = overlap(terms, excerpt.slice(0, 240));
    if (!names.length || (!hits && !lead)) return 0;
    // A page that only mentions a few words in a long topic is a weak anchor.
    const minimum = Math.min(3, Math.ceil((terms.length * 2) / 3));
    if (overlap(terms, excerpt) < minimum && (hits !== names.length || hits < 2)) return 0;
    return hits * 3 + lead + (hits === names.length ? 5 : 0) + (names[0] === terms[0] ? 1 : 0);
  }
  let language: Language = "id";
  if (!initial.some(rank)) {
    language = "en";
    initial.push(...(await lookup(queries[0], "en")));
  }
  const [anchor] = initial.filter(rank).sort((a, b) => rank(b) - rank(a));
  const chosen: Article[] = [];
  function add(row: Article) {
    if (
      chosen.length >= 4 ||
      chosen.some(
        (other) =>
          other.source.url === row.source.url ||
          other.source.excerpt === row.source.excerpt ||
          (row.item && row.item === other.item) ||
          row.translation === other.source.title ||
          other.translation === row.source.title,
      )
    )
      return;
    chosen.push(row);
  }
  // The language link supplies an English subject without a paid translation call.
  // A public API outage must not prevent discovery through the other providers.
  const subject = (language === "id" ? anchor?.translation : anchor?.source.title) || queries[0];
  async function findPublications() {
    if (!publications) return [];
    try {
      const result = await publications(subject, signal);
      if (result.partial) failed = true;
      return result.sources;
    } catch {
      signal.throwIfAborted();
      failed = true;
      return [];
    }
  }
  const translated = anchor?.translation;
  const [papers, related, foreign] = await Promise.all([
    findPublications(),
    anchor ? lookup("morelike:" + anchor.source.title, language) : [],
    translated ? lookup("morelike:" + translated, language === "id" ? "en" : "id") : [],
  ]);
  if (anchor) add(anchor);
  for (const source of papers) add({ source });
  if (anchor && chosen.length < 4) {
    const context = words(anchor.source.excerpt).filter((word) => word.length >= 5);
    function scoreRelated(row: Article) {
      const { title, excerpt } = row.source;
      const mentions = overlap(terms, excerpt);
      const linked = anchor.source.excerpt.toLowerCase().includes(title.toLowerCase());
      if (!mentions && !linked) return 0;
      return 3 * mentions + Math.min(4, overlap(context, excerpt)) + (linked ? 3 : 0);
    }
    const candidates = [
      ...related.map((row) => ({ row, score: scoreRelated(row) })),
      ...foreign.map((row) => ({
        row,
        score:
          translated && row.source.excerpt.toLowerCase().includes(translated.toLowerCase()) ? 4 : 0,
      })),
      ...initial.map((row) => ({
        row,
        score:
          overlap(terms, row.source.excerpt) >= 2 && overlap(context, row.source.excerpt) >= 3
            ? scoreRelated(row)
            : 0,
      })),
    ];
    for (const { row, score } of candidates.sort((a, b) => b.score - a.score)) {
      if (score >= 3) add(row);
    }
  }
  signal.throwIfAborted();
  if (chosen.length < 2)
    throw new Error(
      failed
        ? "Pencarian terganggu dan sumber belum cukup. Coba lagi. Gemini belum dipanggil."
        : "Belum ditemukan dua artikel yang relevan. Coba kata kunci yang lebih singkat atau pilih sumber sendiri. Gemini belum dipanggil.",
    );
  return chosen.map((row) => row.source);
}
