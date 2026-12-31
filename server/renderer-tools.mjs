import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const exec = promisify(execFile);

// Resolve relative to this module, never the request or the render's temporary cwd.
// A partial Starter bundle must fail closed instead of mixing two installations.
const directory = fileURLToPath(new URL("./bin/", import.meta.url));
const bundled = existsSync(directory);
export const ffmpeg = bundled ? join(directory, "ffmpeg") : "ffmpeg";
export const ffprobe = bundled ? join(directory, "ffprobe") : "ffprobe";

async function probe() {
  const cwd = await mkdtemp(join(tmpdir(), "drimit-probe-"));
  const opts = { cwd, timeout: 5000, maxBuffer: 65536 };
  try {
    // A version string alone does not establish that the required codecs work.
    await exec(
      ffmpeg,
      [
        "-nostdin",
        "-v",
        "error",
        "-f",
        "lavfi",
        "-i",
        "color=s=32x32:r=30:d=0.1",
        "-f",
        "lavfi",
        "-i",
        "anullsrc=r=24000:cl=mono:d=0.1",
        "-c:v",
        "libx264",
        "-threads",
        "1",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "check.mp4",
      ],
      opts,
    );
    const { stdout } = await exec(
      ffprobe,
      ["-v", "error", "-show_entries", "stream=codec_name", "-of", "json", "check.mp4"],
      opts,
    );
    const codecs = JSON.parse(stdout).streams.map((stream) => stream.codec_name);
    return codecs.includes("h264") && codecs.includes("aac");
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}

// Share the in-flight probe across concurrent requests. The binaries are immutable
// within a revision. Retry failures after a cooldown without exposing diagnostics.
let check;
let retryAt = 0;
export function rendererStatus() {
  if (!check || Date.now() >= retryAt) {
    retryAt = Infinity;
    check = probe()
      .catch(() => false)
      .then((ready) => {
        if (!ready) retryAt = Date.now() + 30000;
        return { ready, source: bundled ? "bundled" : "system" };
      });
  }
  return check;
}
