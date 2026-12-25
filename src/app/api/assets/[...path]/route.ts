import { NextResponse } from "next/server";
import { localStorageAdapter } from "@/lib/storage";

export const dynamic = "force-dynamic";

const MIME_BY_EXT: Record<string, string> = {
  svg: "image/svg+xml; charset=utf-8",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  wav: "audio/wav",
  mp3: "audio/mpeg",
  mp4: "video/mp4",
  json: "application/json; charset=utf-8",
};

export async function GET(
  req: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  try {
    const { path: segments } = await context.params;
    const storageKey = segments.join("/");
    const data = localStorageAdapter.readFile(storageKey);

    if (!data) {
      return NextResponse.json({ error: "Aset tidak ditemukan." }, { status: 404 });
    }

    const ext = storageKey.split(".").pop()?.toLowerCase() || "";
    const contentType = MIME_BY_EXT[ext] || "application/octet-stream";
    const url = new URL(req.url);
    const shouldDownload = url.searchParams.get("download") === "1";
    const fileName = segments[segments.length - 1] || "asset";

    const headers: Record<string, string> = {
      "Content-Type": contentType,
      "Cache-Control": "no-cache",
    };
    if (shouldDownload) {
      headers["Content-Disposition"] = `attachment; filename="${fileName}"`;
    }

    return new NextResponse(new Uint8Array(data), { status: 200, headers });
  } catch {
    return NextResponse.json({ error: "Akses aset ditolak." }, { status: 400 });
  }
}
