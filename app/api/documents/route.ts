// Backend: list and save documents.
// Storage: a `data/documents/` directory at the project root, one PDF + one
// JSON metadata file per document. Good for self-hosted / Docker / VPS.
//
// For Vercel/Netlify (read-only FS), swap the read/write helpers for an
// object-storage client (S3, Vercel Blob, Supabase Storage, etc).

import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";

const DATA_DIR = path.join(process.cwd(), "data", "documents");

async function ensureDir() {
  await fs.mkdir(DATA_DIR, { recursive: true });
}

interface DocMeta {
  id: string;
  name: string;
  size: number;
  createdAt: string;
  updatedAt: string;
}

async function readMeta(id: string): Promise<DocMeta | null> {
  try {
    const raw = await fs.readFile(path.join(DATA_DIR, `${id}.json`), "utf8");
    return JSON.parse(raw) as DocMeta;
  } catch {
    return null;
  }
}

export async function GET() {
  try {
    await ensureDir();
    const entries = await fs.readdir(DATA_DIR);
    const items: DocMeta[] = [];
    for (const file of entries) {
      if (!file.endsWith(".json")) continue;
      const meta = await readMeta(file.replace(/\.json$/, ""));
      if (meta) items.push(meta);
    }
    items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return NextResponse.json({ items });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureDir();
    const buf = Buffer.from(await req.arrayBuffer());
    if (!buf.length) {
      return NextResponse.json({ error: "Empty body" }, { status: 400 });
    }
    // Light sniff: PDF magic bytes start with %PDF-
    if (!(buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46)) {
      return NextResponse.json({ error: "Body is not a PDF" }, { status: 400 });
    }
    const id = randomUUID();
    const name = (req.nextUrl.searchParams.get("name") || "Untitled.pdf").slice(0, 200);
    const now = new Date().toISOString();
    const meta: DocMeta = { id, name, size: buf.length, createdAt: now, updatedAt: now };
    await fs.writeFile(path.join(DATA_DIR, `${id}.pdf`), buf);
    await fs.writeFile(path.join(DATA_DIR, `${id}.json`), JSON.stringify(meta, null, 2));
    return NextResponse.json(meta);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
