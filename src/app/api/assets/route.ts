import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import { localStorageAdapter } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function DELETE(req: Request) {
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Parameter id wajib diisi." }, { status: 400 });
  }

  const db = getDb();
  const asset = db
    .select()
    .from(schema.assetVersions)
    .where(eq(schema.assetVersions.id, id))
    .get();

  if (!asset) {
    return NextResponse.json({ error: "Aset tidak ditemukan." }, { status: 404 });
  }

  localStorageAdapter.deleteFile(asset.storageKey);
  db.delete(schema.assetVersions).where(eq(schema.assetVersions.id, id)).run();

  return NextResponse.json({ ok: true });
}
