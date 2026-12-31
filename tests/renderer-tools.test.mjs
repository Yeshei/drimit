import assert from "node:assert/strict";
import test from "node:test";
import { copyFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";

async function isolatedTools(t, bundle) {
  const dir = await mkdtemp(join(tmpdir(), "drimit-tools-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "renderer-tools.mjs");
  await copyFile(new URL("../server/renderer-tools.mjs", import.meta.url), path);
  if (bundle) await mkdir(join(dir, "bin"));
  return import(pathToFileURL(path).href);
}

test("local and Docker renderers keep using system tools when no bundle exists", async (t) => {
  const tools = await isolatedTools(t, false);
  assert.equal(tools.ffmpeg, "ffmpeg");
  assert.equal(tools.ffprobe, "ffprobe");
});
test("a partial bundle never silently falls back to a system binary", async (t) => {
  const tools = await isolatedTools(t, true);
  assert.match(tools.ffmpeg, /bin[/\\]ffmpeg$/);
  assert.match(tools.ffprobe, /bin[/\\]ffprobe$/);
  const check = tools.rendererStatus();
  assert.deepEqual(await check, { ready: false, source: "bundled" });
  assert.equal(check, tools.rendererStatus());
});
test(
  "an executable without a valid FFprobe result is not ready",
  { skip: process.platform === "win32" },
  async (t) => {
    const tools = await isolatedTools(t, true);
    await writeFile(tools.ffmpeg, "#!/bin/sh\nexit 0\n", { mode: 0o755 });
    await writeFile(tools.ffprobe, '#!/bin/sh\necho \'{"streams":[{"codec_name":"h264"}]}\'\n', {
      mode: 0o755,
    });
    assert.deepEqual(await tools.rendererStatus(), { ready: false, source: "bundled" });
  },
);
