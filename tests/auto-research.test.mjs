import assert from "node:assert/strict";
import test from "node:test";
import { discoverSources } from "../src/lib/auto-research.ts";

function page(pageid, title, extract, extra = {}) {
  return { pageid, title, index: pageid, extract, ...extra };
}
const rainbow = page(
  1,
  "Pelangi",
  "Pelangi muncul akibat pembiasan dan pemantulan cahaya pada butir air hujan di atmosfer.",
  {
    pageprops: { wikibase_item: "Q1" },
    langlinks: [{ title: "Rainbow" }],
  },
);
const fog = page(
  2,
  "Pelangi kabut",
  "Pelangi kabut terbentuk ketika cahaya matahari melewati butir air kecil dalam kabut.",
  { pageprops: { wikibase_item: "Q2" } },
);
function wikipedia(results, calls = []) {
  return async (url, init) => {
    const { hostname, searchParams } = new URL(url);
    const key = hostname + "/" + searchParams.get("gsrsearch");
    calls.push({ key, init });
    const pages = results[key];
    if (pages instanceof Error) throw pages;
    return Response.json({ query: { pages: pages ?? [] } });
  };
}
const signal = () => new AbortController().signal;

test("a question becomes a subject search, not an album title or a translated duplicate", async () => {
  const calls = [];
  const request = wikipedia(
    {
      "id.wikipedia.org/pelangi hujan": [
        page(
          3,
          "Pelangi Sehabis Hujan",
          "Pelangi Sehabis Hujan adalah album yang berisi lagu ciptaan musisi Indonesia.",
        ),
        rainbow,
      ],
      "id.wikipedia.org/morelike:Pelangi": [
        fog,
        fog,
        page(
          8,
          "Olahraga",
          "Sejarah olahraga dimulai ketika manusia mulai melakukan berbagai aktivitas fisik.",
        ),
      ],
      "en.wikipedia.org/morelike:Rainbow": [
        page(
          4,
          "Fog bow",
          "A fog bow is similar to a rainbow and consists of a diffuse arch of light in a fog bank.",
          { pageprops: { wikibase_item: "Q2" } },
        ),
        page(
          5,
          "Rainbow",
          "A rainbow is an optical effect caused by refraction and reflection of sunlight.",
          { langlinks: [{ title: "Pelangi" }] },
        ),
        page(
          6,
          "Moonbow",
          "A moonbow is a rainbow produced by light reflected off the surface of the moon.",
        ),
      ],
    },
    calls,
  );
  const sources = await discoverSources(
    "Bagaimana pelangi terbentuk setelah hujan?",
    signal(),
    request,
  );
  assert.deepEqual(
    sources.map((s) => s.title),
    ["Pelangi", "Pelangi kabut", "Moonbow"],
  );
  assert.deepEqual(sources[0], {
    title: "Pelangi",
    url: "https://id.wikipedia.org/?curid=1",
    excerpt: rainbow.extract,
  });
  assert.equal(calls.length, 3);
  for (const { init } of calls) {
    assert.equal(init.credentials, "omit");
    assert.equal(init.referrerPolicy, "no-referrer");
    assert.equal(init.headers, undefined);
    assert.equal(init.redirect, "error");
  }
});

test("preserves the 4-source limit even if one language fails", async () => {
  const sources = await discoverSources(
    "Apa itu pelangi?",
    signal(),
    wikipedia({
      "id.wikipedia.org/pelangi": [rainbow],
      "id.wikipedia.org/morelike:Pelangi": Array.from({ length: 6 }, (_, i) =>
        page(i + 3, "Optik " + i, fog.extract + " " + i),
      ),
      "en.wikipedia.org/morelike:Rainbow": new Error("offline"),
    }),
  );
  assert.equal(sources.length, 4);
});
test("rejects ambiguous, short and duplicate results before generation", async () => {
  await assert.rejects(
    discoverSources(
      "Pelangi",
      signal(),
      wikipedia({
        "id.wikipedia.org/pelangi": [rainbow],
        "id.wikipedia.org/morelike:Pelangi": [
          rainbow,
          page(4, "Pelangi A", fog.extract, { pageprops: { disambiguation: "" } }),
          page(5, "Pelangi B", "Pelangi singkat."),
          page(6, "Pelangi C", rainbow.extract),
        ],
      }),
    ),
    /Belum ditemukan dua/,
  );
});
test("falls back to English when the primary search has no matches", async () => {
  const sources = await discoverSources(
    "How does a rainbow work?",
    signal(),
    wikipedia({
      "en.wikipedia.org/rainbow": [
        page(
          7,
          "Rainbow",
          "A rainbow is a meteorological phenomenon seen when sunlight passes through water.",
        ),
      ],
      "en.wikipedia.org/morelike:Rainbow": [
        page(
          8,
          "Moonbow",
          "A moonbow is a rainbow that forms in light reflected by the moon at night.",
        ),
      ],
    }),
  );
  assert.equal(sources.length, 2);
  assert.ok(sources.every((s) => s.url.startsWith("https://en.wikipedia.org/")));
});
test("aborted, empty, offline and weak matches fail closed", async () => {
  const calls = [];
  await assert.rejects(discoverSources("Siklus air", AbortSignal.abort(), wikipedia({}, calls)), {
    name: "AbortError",
  });
  await assert.rejects(discoverSources("Bagaimana?", signal(), wikipedia({}, calls)), /kata kunci/);
  assert.equal(calls.length, 0);
  await assert.rejects(
    discoverSources(
      "Pelangi",
      signal(),
      wikipedia({ "id.wikipedia.org/pelangi": new Error("offline") }),
    ),
    /terganggu/,
  );
  await assert.rejects(
    discoverSources(
      "Sistem rem hidrolik pada kereta cepat",
      signal(),
      wikipedia({
        "id.wikipedia.org/rem hidrolik": [
          page(
            1,
            "Rem sepeda",
            "Rem sepeda terdiri dari berbagai jenis dan ada yang menggunakan kabel hidrolik.",
          ),
        ],
      }),
    ),
    /Belum ditemukan dua/,
  );
});
