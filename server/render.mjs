import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { ffmpeg, ffprobe, rendererStatus } from "./renderer-tools.mjs";
import { RequestError } from "./intelligence.mjs";

const run = promisify(execFile);
const invalid = () => {
  throw new RequestError(422, "Periksa gambar, durasi dan volume narasi setiap scene.");
};

// Only accept a 1080x1920 baseline JPEG from the editor's canvas. No remote
// paths, arbitrary container formats or user-controlled filter expressions.
function checkFrame(b) {
  if (b.length > 2500000 || b.readUInt16BE(0) !== 0xffd8) invalid();
  let pos = 2;
  while (pos + 10 < b.length && b[pos] === 255) {
    const marker = b[pos + 1];
    const size = b.readUInt16BE(pos + 2);
    if (size < 2 || size + pos + 2 > b.length) invalid();
    if (marker === 0xc0) {
      if (b.readUInt16BE(pos + 5) !== 1920 || b.readUInt16BE(pos + 7) !== 1080) invalid();
      return;
    }
    if (marker !== 0xdb && marker !== 0xc4 && marker !== 0xfe && (marker < 0xe0 || marker > 0xef))
      invalid();
    pos += 2 + size;
  }
  invalid();
}

export function prepareScene(scene) {
  const { jpeg, pcm, frames } = scene ?? {};
  if (
    !Number.isInteger(frames) ||
    frames < 90 ||
    frames > 900 ||
    typeof jpeg !== "string" ||
    jpeg.length < 20 ||
    typeof pcm !== "string"
  )
    invalid();
  const image = Buffer.from(jpeg, "base64");
  checkFrame(image);
  const voice = Buffer.from(pcm, "base64");
  // Mono signed 16-bit 24 kHz. Each video frame spans exactly 800 samples.
  if (voice.length < 12000 || voice.length % 2 || voice.length > frames * 1600) invalid();
  let audible = 0;
  for (let i = 0; i < voice.length; i += 2) if (Math.abs(voice.readInt16LE(i)) > 150) audible++;
  if (audible < 1200) invalid();
  const audio = Buffer.alloc(frames * 1600);
  voice.copy(audio);
  return { image, audio, frames };
}

export async function render(input, signal) {
  if (!Array.isArray(input?.scenes) || input.scenes.length < 1 || input.scenes.length > 6)
    invalid();
  const scenes = input.scenes.map(prepareScene);
  const total = scenes.reduce((n, s) => n + s.frames, 0);
  if (total > 3600) invalid();
  if (!(await rendererStatus()).ready)
    throw new RequestError(503, "Render MP4 tidak tersedia. Periksa FFmpeg dan FFprobe di server.");
  signal.throwIfAborted();
  const cwd = await mkdtemp(join(tmpdir(), "drimit-"));
  const opts = { cwd, signal, timeout: 150000, maxBuffer: 1048576 };
  try {
    const args = [
      "-nostdin",
      "-hide_banner",
      "-loglevel",
      "error",
      "-xerror",
      "-filter_complex_threads",
      "2",
    ];
    const filters = [];
    for (const [i, scene] of scenes.entries()) {
      const file = i + ".jpg";
      await writeFile(join(cwd, file), scene.image);
      args.push("-threads", "1", "-f", "mjpeg", "-framerate", "30", "-i", file);
      filters.push(
        "[" +
          i +
          ":v]format=yuv420p,setsar=1,tpad=stop_mode=clone:stop=" +
          (scene.frames - 1) +
          ",setpts=N/(30*TB)[s" +
          i +
          "]",
      );
    }
    await writeFile(join(cwd, "audio.raw"), Buffer.concat(scenes.map((s) => s.audio)));
    const n = scenes.length;
    filters.push(scenes.map((_, i) => "[s" + i + "]").join("") + "concat=n=" + n + ":v=1:a=0[v]");
    await run(
      ffmpeg,
      [
        ...args,
        "-f",
        "s16le",
        "-ar",
        "24000",
        "-ac",
        "1",
        "-i",
        "audio.raw",
        "-filter_complex",
        filters.join(";"),
        "-map",
        "[v]",
        "-map",
        n + ":a",
        "-c:v",
        "libx264",
        "-threads",
        "2",
        "-preset",
        "veryfast",
        "-crf",
        "18",
        "-pix_fmt",
        "yuv420p",
        "-r",
        "30",
        "-c:a",
        "aac",
        "-b:a",
        "96k",
        "-movflags",
        "+faststart",
        "film.mp4",
      ],
      opts,
    );
    const { stdout } = await run(
      ffprobe,
      ["-v", "error", "-show_streams", "-of", "json", "film.mp4"],
      opts,
    );
    const streams = JSON.parse(stdout).streams;
    const video = streams.find((s) => s.codec_type === "video");
    const audio = streams.find((s) => s.codec_type === "audio");
    if (
      video?.codec_name !== "h264" ||
      video.width !== 1080 ||
      video.height !== 1920 ||
      Number(video.nb_frames) !== total ||
      video.avg_frame_rate !== "30/1" ||
      audio?.codec_name !== "aac" ||
      ![video, audio].every((s) => Math.abs(Number(s.duration) - total / 30) < 0.05)
    )
      invalid();
    await run(
      ffmpeg,
      ["-nostdin", "-v", "error", "-xerror", "-threads", "2", "-i", "film.mp4", "-f", "null", "-"],
      opts,
    );
    return await readFile(join(cwd, "film.mp4"));
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError(
      error.code === "ENOENT" ? 503 : 502,
      error.code === "ENOENT"
        ? "Server memerlukan FFmpeg dan FFprobe."
        : "Render belum berhasil. Periksa media dan coba lagi.",
    );
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}
