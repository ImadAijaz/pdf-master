// Backend: fetch / update / delete a single document by id.

import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";

const DATA_DIR = path.join(process.cwd(), "data", "documents");

interface DocMeta {
  id: string;
  name: string;
  size: number;
  createdAt: string;
  updatedAt: string;
}

// Allow only safe characters in the id segment to prevent path traversal.
function safeId(id: string): string | null {
  return /^[a-zA-Z0-9-_]+$/.test(id) ? id : null;
}

async function readMeta(id: string): Promise<DocMeta | null> {
  try {
    const raw = await fs.readFile(path.join(DATA_DIR, `${id}.json`), "utf8");
    return JSON.parse(raw) as DocMeta;
  } catch {
    return null;
  }
}

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const id = safeId(params.id);
  if (!id) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  try {
    const data = await fs.readFile(path.join(DATA_DIR, `${id}.pdf`));
    const meta = await readMeta(id);
    return new NextResponse(data, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${(meta?.name || id).replace(/"/g, "")}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
}

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const id = safeId(params.id);
  if (!id) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  try {
    const buf = Buffer.from(await req.arrayBuffer());
    if (!buf.length) return NextResponse.json({ error: "Empty body" }, { status: 400 });
    const existing = await readMeta(id);
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const meta: DocMeta = {
      ...existing,
      size: buf.length,
      updatedAt: new Date().toISOString(),
    };
    await fs.writeFile(path.join(DATA_DIR, `${id}.pdf`), buf);
    await fs.writeFile(path.join(DATA_DIR, `${id}.json`), JSON.stringify(meta, null, 2));
    return NextResponse.json(meta);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const id = safeId(params.id);
  if (!id) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  try {
    await fs.unlink(path.join(DATA_DIR, `${id}.pdf`)).catch(() => {});
    await fs.unlink(path.join(DATA_DIR, `${id}.json`)).catch(() => {});
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
