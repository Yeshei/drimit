import type { DetailedScene } from "../components/views/StudioView";

export type Media = {
  image?: string;
  voice?: string;
  imageSource?: string;
  voiceSource?: string;
  approved?: boolean;
};
export type Cut = { items: Media[]; movie?: Blob };

export async function localCut(id: string, change?: Cut | null): Promise<Cut | undefined> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open("drimit-production", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("cuts");
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("cuts", change === undefined ? "readonly" : "readwrite");
      const store = tx.objectStore("cuts");
      const op =
        change === undefined
          ? store.get(id)
          : change === null
            ? store.delete(id)
            : store.put(change, id);
      tx.oncomplete = () => resolve(change === undefined ? op.result : (change ?? undefined));
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

function string64(bytes: Uint8Array) {
  let raw = "";
  for (let offset = 0; offset < bytes.length; offset += 16384)
    raw += String.fromCharCode(...bytes.subarray(offset, offset + 16384));
  return btoa(raw);
}

export function voiceFile(pcm: string) {
  const size = atob(pcm).length;
  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  const text = (offset: number, s: string) =>
    [...s].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, size + 36, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 24000, true);
  view.setUint32(28, 48000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, size, true);
  return (
    "data:audio/wav;base64," + btoa(String.fromCharCode(...new Uint8Array(header)) + atob(pcm))
  );
}

export async function prepareVoice(blob: Blob) {
  const context = new OfflineAudioContext(1, 1, 24000);
  const audio = await context.decodeAudioData(await blob.arrayBuffer());
  if (audio.duration > 30 || audio.duration < 0.25)
    throw new Error("Gunakan narasi 0,25–30 detik.");
  const samples = new Float32Array(audio.length);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const src = audio.getChannelData(c);
    for (let i = 0; i < samples.length; i++) samples[i] += src[i] / audio.numberOfChannels;
  }
  let peak = 0;
  for (const v of samples) peak = Math.max(peak, Math.abs(v));
  const gain = Math.min(4, 0.92 / peak);
  const bytes = new Uint8Array(audio.length * 2);
  const out = new DataView(bytes.buffer);
  let audible = 0;
  for (let i = 0; i < samples.length; i++) {
    const value = Math.round(samples[i] * gain * 32767);
    if (Math.abs(value) > 150) audible++;
    out.setInt16(i * 2, value, true);
  }
  if (audible < 1200) throw new Error("Narasi terlalu pelan atau hening. Periksa rekaman.");
  return string64(bytes);
}

export function frameCount(scene: DetailedScene, item: Media) {
  const samples = item.voice ? atob(item.voice).length / 2 : 0;
  return Math.max(Math.round(scene.targetDurationMs * 0.03), Math.ceil(samples / 800), 90);
}

function lines(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const rows: string[] = [];
  let line = "";
  for (const word of text.trim().split(/\s+/)) {
    const combined = line ? line + " " + word : word;
    if (line && ctx.measureText(combined).width > width) {
      rows.push(line);
      line = "";
    }
    line = line ? combined : word;
    if (ctx.measureText(line).width > width) {
      let chunk = "";
      for (const char of line) {
        if (ctx.measureText(chunk + char).width > width) {
          rows.push(chunk);
          chunk = "";
        }
        chunk += char;
      }
      line = chunk;
    }
  }
  if (line) rows.push(line);
  return rows;
}

// The editor reviews the very same flattened frame that goes into the MP4.
export async function prepareImage(blob: Blob, scene: DetailedScene, badge: boolean) {
  if (!scene.displayText.trim()) throw new Error("Isi teks layar di tab Script terlebih dahulu.");
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#151619";
  ctx.fillRect(0, 0, 1080, 1920);
  const scale = Math.max(1080 / bitmap.width, 1920 / bitmap.height);
  const w = bitmap.width * scale,
    h = bitmap.height * scale;
  ctx.drawImage(bitmap, (1080 - w) / 2, (1920 - h) / 2, w, h);
  bitmap.close();
  await document.fonts.ready;
  const box = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 20);
    ctx.fill();
  };
  if (badge) {
    box(72, 190, 390, 64, "rgba(18,18,22,0.92)");
    ctx.font = "bold 29px sans-serif";
    ctx.fillStyle = "#fff";
    ctx.fillText("ILUSTRASI EDUKASI", 102, 233);
  }
  let size = 54;
  ctx.font = "bold " + size + "px sans-serif";
  let rows = lines(ctx, scene.displayText, 774);
  while (rows.length > 5 && size > 36) {
    size -= 2;
    ctx.font = "bold " + size + "px sans-serif";
    rows = lines(ctx, scene.displayText, 774);
  }
  if (rows.length > 6) throw new Error("Ringkas teks layar agar muat di zona aman.");
  const step = Math.ceil(size * 1.22);
  const top = 1480 - rows.length * step - 58;
  box(72, top, 840, 1480 - top, "rgba(14,15,18,0.91)");
  box(106, top - 5, 108, 12, "#ff6432");
  ctx.fillStyle = "#fff";
  rows.forEach((line, i) => ctx.fillText(line, 105, top + size + 22 + step * i));
  const pin = scene.callouts[0];
  if (pin?.label) {
    ctx.font = "bold 32px sans-serif";
    const width = Math.min(810, ctx.measureText(pin.label).width + 64);
    const x = Math.max(72, Math.min(912 - width, 10.8 * pin.x - width / 2));
    const y = Math.max(280, Math.min(top - 100, 19.2 * pin.y - 34));
    box(x, y, width, 68, "#ff703d");
    ctx.fillStyle = "#151619";
    ctx.fillText(pin.label, x + 32, y + 45, width - 64);
  }
  return canvas.toDataURL("image/jpeg", 0.9);
}
