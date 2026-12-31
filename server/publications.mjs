import { RequestError } from "./intelligence.mjs";

// Only contact these public search APIs. Never fetch a link supplied by a user or a result.
async function read(endpoint, params, signal, request) {
  const response = await request(endpoint + "?" + new URLSearchParams(params), {
    signal: AbortSignal.any([signal, AbortSignal.timeout(8500)]),
    headers: { Accept: "application/json" },
    redirect: "error",
    credentials: "omit",
  });
  if (!response.ok || !response.body) throw new Error("Search unavailable");
  let bytes = 0;
  const chunks = [];
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > 1024 * 1024) throw new Error("Search response too large");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString());
}

// Crossref abstracts often contain JATS tags. Treat every excerpt as plain text.
function plain(value) {
  if (typeof value !== "string") return "";
  const entities = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
  return value
    .replace(/<[^>]{1,500}>/g, " ")
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#\d{1,7}|#x[\da-f]{1,6});/gi, (_, key) => {
      if (key[0] !== "#") return entities[key.toLowerCase()];
      const code = Number(key.slice(1).replace(/^x/i, "0x"));
      return code >= 32 && code <= 0x10ffff ? String.fromCodePoint(code) : " ";
    })
    .replace(/\s+/g, " ")
    .trim();
}
function doi(value) {
  const id = plain(value)
    .toLowerCase()
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//, "");
  return /^10\.\d{4,9}\/[-._;()/:a-z0-9]+$/.test(id) && !id.includes("/../") ? id : null;
}
async function journals(query, signal, request) {
  const data = await read(
    "https://api.crossref.org/works",
    {
      "query.title": query,
      filter: "type:journal-article,has-abstract:true",
      rows: 10,
      select: "title,DOI,abstract,container-title,type,published",
    },
    signal,
    request,
  );
  return data.message.items.flatMap((item) => {
    const id = doi(item?.DOI);
    if (!id || item.type !== "journal-article") return [];
    return [
      {
        title: plain(item.title?.[0]),
        excerpt: plain(item.abstract),
        doi: id,
        url: "https://doi.org/" + id,
        publication: plain(item["container-title"]?.[0]),
        year: item.published?.["date-parts"]?.[0]?.[0],
      },
    ];
  });
}

async function mit(query, signal, request) {
  const data = await read(
    "https://dspace.mit.edu/server/api/discover/search/objects",
    {
      query: '"' + query + '"',
      size: 6,
      dsoType: "item",
    },
    signal,
    request,
  );
  return data._embedded.searchResult._embedded.objects.flatMap((row) => {
    const item = row?._embedded?.indexableObject;
    if (!/^1721\.1\/\d+$/.test(item?.handle)) return [];
    const field = (name) => plain(item.metadata?.[name]?.[0]?.value);
    return [
      {
        title: plain(item.name),
        excerpt: field("dc.description.abstract"),
        url: "https://dspace.mit.edu/handle/" + item.handle,
        doi: doi(field("dc.relation.isversionof")),
        publication: field("dc.type"),
        year: field("dc.date.issued").slice(0, 4),
      },
    ];
  });
}

async function articles(origin, query, signal, request) {
  const rows = await read(
    origin + "/wp-json/wp/v2/posts",
    {
      search: query,
      "search_columns[]": "post_title",
      orderby: "relevance",
      per_page: 6,
      _fields: "link,title,excerpt,date",
    },
    signal,
    request,
  );
  return rows.flatMap((row) => {
    const url = URL.parse(row?.link);
    if (!url || url.origin !== origin || url.username || url.password || row.excerpt?.protected)
      return [];
    url.hash = "";
    return [
      {
        title: plain(row.title?.rendered),
        excerpt: plain(row.excerpt?.rendered),
        url: url.href,
        year: plain(row.date).slice(0, 4),
      },
    ];
  });
}

function normalize(text) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
function score(item, phrase) {
  if (
    !item.title ||
    item.excerpt.length < 90 ||
    item.url.length > 500 ||
    /^(retracted|retraction|withdrawn|erratum|correction)\b/i.test(item.title)
  )
    return 0;
  const title = " " + normalize(item.title) + " ";
  const body = " " + normalize(item.excerpt.slice(0, 1500)) + " ";
  const exact = " " + phrase + " ";
  if (!title.includes(exact) && !body.includes(exact)) return 0;
  return (
    (title.includes(exact) ? 4 : 0) +
    (body.includes(exact) ? 3 : 0) +
    (body.slice(0, 120).includes(exact) ? 1 : 0) +
    (item.year >= 2000 ? 1 : 0)
  );
}

export async function searchPublications(input, signal, request = fetch) {
  const term = input?.query;
  if (typeof term !== "string" || term.length > 180 || normalize(term).length < 2)
    throw new RequestError(400, "Gunakan kata kunci yang lebih spesifik.");
  const query = normalize(term);
  const results = await Promise.allSettled([
    journals(query, signal, request),
    mit(query, signal, request),
    articles("https://science.nasa.gov", query, signal, request),
    articles("https://news.berkeley.edu", query, signal, request),
  ]);
  signal.throwIfAborted();
  const groups = results.map((result) =>
    result.status === "fulfilled"
      ? result.value
          .map((item) => ({ ...item, score: score(item, query) }))
          .filter((item) => item.score)
          .sort((a, b) => b.score - a.score)
      : [],
  );
  // Prefer a mix of publishers. The MIT copy and journal DOI may be the same work.
  const selected = [];
  const seen = new Set();
  for (let round = 0; round < 4; round++) {
    for (const group of groups) {
      while (group.length && selected.length < 4) {
        const item = group.shift();
        const keys = [
          item.url,
          normalize(item.title),
          normalize(item.excerpt.slice(0, 300)),
          item.doi,
        ].filter(Boolean);
        if (keys.some((key) => seen.has(key))) continue;
        keys.forEach((key) => seen.add(key));
        const info = [item.publication?.slice(0, 55), /^\d{4}$/.test(item.year) && item.year]
          .filter(Boolean)
          .join(", ");
        const suffix = info ? " · " + info : "";
        const title =
          item.title.length + suffix.length <= 180
            ? item.title
            : item.title.slice(0, 179 - suffix.length) + "…";
        selected.push({
          title: title + suffix,
          url: item.url,
          excerpt: item.excerpt.slice(0, 1500),
        });
        break;
      }
    }
  }
  return { sources: selected, partial: results.some((r) => r.status === "rejected") };
}
