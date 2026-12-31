import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";
import { createIntelligenceApi } from "../server/api.mjs";
import { searchPublications } from "../server/publications.mjs";
import { discoverSources } from "../src/lib/auto-research.ts";

const signal = () => new AbortController().signal;
const article = {
  DOI: "10.1234/Test.1",
  type: "journal-article",
  title: ["A global water cycle"],
  "container-title": ["Hydrology"],
  published: { "date-parts": [[2022, 3]] },
  abstract:
    "<jats:p>Water cycle models describe how water moves from the oceans to the air &amp; returns as precipitation over land and sea.</jats:p>",
};
const thesis = {
  name: "A water cycle study",
  handle: "1721.1/12345",
  metadata: {
    "dc.description.abstract": [
      {
        value:
          "Measurements from a mountain watershed help researchers estimate changes in the water cycle over several seasons.",
      },
    ],
    "dc.type": [{ value: "Thesis" }],
  },
};
function mit(...records) {
  return {
    _embedded: {
      searchResult: {
        _embedded: {
          objects: records.map((indexableObject) => ({ _embedded: { indexableObject } })),
        },
      },
    },
  };
}
function post(host, subject) {
  return {
    link: "https://" + host + "/article/",
    title: { rendered: subject + " &#8211; Water Cycle" },
    excerpt: {
      rendered:
        "<p>" +
        subject +
        " observations track water cycle changes using instruments that measure precipitation and surface moisture over time.</p>",
      protected: false,
    },
    date: "2024-06-01",
  };
}
function fixtures() {
  return {
    "api.crossref.org": { message: { items: [article] } },
    "dspace.mit.edu": mit(thesis),
    "science.nasa.gov": [post("science.nasa.gov", "Satellite")],
    "news.berkeley.edu": [post("news.berkeley.edu", "Campus")],
  };
}
function providers(data, calls = []) {
  return async (path, init) => {
    const url = new URL(path);
    calls.push({ url, init });
    const result = data[url.hostname];
    return result instanceof Response ? result : Response.json(result);
  };
}
const search = (data) => searchPublications({ query: "Water cycle" }, signal(), providers(data));

test("a translated subject reaches all four fixed providers, with original links and plain excerpts", async () => {
  const calls = [];
  const { sources, partial } = await searchPublications(
    { query: "Water cycle" },
    signal(),
    providers(fixtures(), calls),
  );
  assert.equal(partial, false);
  assert.deepEqual(
    sources.map((s) => s.url),
    [
      "https://doi.org/10.1234/test.1",
      "https://dspace.mit.edu/handle/1721.1/12345",
      "https://science.nasa.gov/article/",
      "https://news.berkeley.edu/article/",
    ],
  );
  assert.match(sources[0].title, /Hydrology, 2022/);
  assert.match(sources[0].excerpt, /air & returns/);
  assert.match(sources[1].title, /Thesis/);
  assert.match(sources[2].title, /Satellite – Water Cycle/);
  assert.equal(calls.length, 4);
  for (const { url, init } of calls) {
    assert.equal(url.protocol, "https:");
    assert.ok([...url.searchParams.values()].some((s) => s.includes("water cycle")));
    assert.deepEqual(init.headers, { Accept: "application/json" });
    assert.equal(init.credentials, "omit");
    assert.equal(init.redirect, "error");
  }
});

test("duplicates, retraction notices, short content, unrelated hits and noninstitutional links are dropped", async () => {
  const data = fixtures();
  data["api.crossref.org"].message.items.push(
    {
      ...article,
      DOI: "10.1111/2",
      title: ["Retraction: Water cycle"],
      abstract: article.abstract + "extra",
    },
    { ...article, DOI: "10.1111/3", title: ["Water cycle II"], abstract: "No useful evidence." },
    {
      ...article,
      DOI: "10.1111/4",
      title: ["Other"],
      abstract: "An unrelated paper on a different subtopic. ".repeat(4),
    },
    {
      ...article,
      DOI: "invalid",
      title: ["Water cycle III"],
      abstract: article.abstract + "invalid",
    },
  );
  data["dspace.mit.edu"] = mit(
    {
      ...thesis,
      metadata: {
        ...thesis.metadata,
        "dc.relation.isversionof": [{ value: "https://doi.org/10.1234/test.1" }],
      },
    },
    { ...thesis, handle: "/bad" },
  );
  data["news.berkeley.edu"] = [
    post("news.berkeley.edu.example.org", "No"),
    post("user@news.berkeley.edu", "Credentials"),
  ];
  data["science.nasa.gov"] = [
    {
      ...post("science.nasa.gov", "Protected"),
      excerpt: { protected: true, rendered: article.abstract + "private" },
    },
  ];
  assert.deepEqual(
    (await search(data)).sources.map((s) => s.url),
    ["https://doi.org/10.1234/test.1"],
  );
});
test("failed, malformed and oversized responses do not discard other available sources", async () => {
  const data = fixtures();
  data["science.nasa.gov"] = new Response(null, { status: 429 });
  data["dspace.mit.edu"] = new Response("x".repeat(1024 * 1024 + 1));
  data["api.crossref.org"] = new Response("not JSON");
  const result = await search(data);
  assert.equal(result.partial, true);
  assert.equal(result.sources.length, 1);
  assert.match(result.sources[0].url, /berkeley/);
});

test("uses the English language link for Indonesian questions and keeps at most four sources", async () => {
  const wiki = async (url) =>
    Response.json({
      query: {
        pages:
          new URL(url).searchParams.get("gsrsearch") === "siklus air"
            ? [
                {
                  title: "Siklus air",
                  pageid: 1,
                  index: 1,
                  langlinks: [{ title: "Water cycle" }],
                  extract:
                    "Siklus air merupakan pergerakan air di Bumi melalui penguapan, kondensasi dan hujan.",
                },
              ]
            : [],
      },
    });
  const lookups = [];
  const result = await discoverSources(
    "Bagaimana proses siklus air?",
    signal(),
    wiki,
    async (query, s) => {
      lookups.push(query);
      return searchPublications({ query }, s, providers(fixtures()));
    },
  );
  assert.deepEqual(lookups, ["Water cycle"]);
  assert.deepEqual(
    result.map((s) => new URL(s.url).hostname),
    ["id.wikipedia.org", "doi.org", "dspace.mit.edu", "science.nasa.gov"],
  );
});
test("two publications suffice without Wikipedia, one alone cannot trigger generation, cancellation propagates", async () => {
  const wiki = async () => {
    throw new Error("offline");
  };
  const { sources } = await search(fixtures());
  const result = await discoverSources("Water cycle", signal(), wiki, async () => ({
    sources: sources.slice(0, 2),
  }));
  assert.equal(result.length, 2);
  await assert.rejects(
    discoverSources("Water cycle", signal(), wiki, async () => ({ sources: sources.slice(0, 1) })),
    /Gemini belum/,
  );
  const controller = new AbortController();
  await assert.rejects(
    discoverSources("Water cycle", controller.signal, wiki, async () => {
      controller.abort();
      return { sources };
    }),
    { name: "AbortError" },
  );
});
test("source discovery requires Firebase authentication, independent of Gemini configuration, and limits requests", async (t) => {
  const calls = [];
  const upstream = providers(fixtures(), calls);
  const handle = createIntelligenceApi({ apiKey: "firebase-test" }, {}, async (url, init) => {
    if (url.startsWith("https://identitytoolkit.googleapis.com/"))
      return Response.json({ users: [{ localId: "editor" }] });
    return upstream(url, init);
  });
  const server = createServer(handle);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const url = "http://127.0.0.1:" + server.address().port + "/api/sources";
  const send = (query, authorization = "Bearer sample") =>
    fetch(url, {
      method: "POST",
      headers: { authorization, "Content-Type": "application/json" },
      body: JSON.stringify({ query }),
    });
  assert.equal((await fetch(url)).status, 405);
  assert.equal((await send("water cycle", "")).status, 401);
  assert.equal((await send("a".repeat(181))).status, 400);
  assert.equal(calls.length, 0);
  for (let i = 0; i < 11; i++) {
    const res = await send("water cycle");
    assert.equal(res.status, 200);
    assert.equal((await res.json()).sources.length, 4);
  }
  assert.equal((await send("water cycle")).status, 429);
  assert.equal(calls.length, 44);
  assert.ok(calls.every(({ init }) => !JSON.stringify(init.headers).includes("sample")));
});
