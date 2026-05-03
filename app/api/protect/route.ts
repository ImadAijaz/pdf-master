// Server-side PDF password encryption using mupdf (works natively under Node).
// POST /api/protect?password=...   body: application/pdf
// Returns: encrypted PDF bytes (application/pdf)

import { NextRequest, NextResponse } from "next/server";

// Force the Node runtime — mupdf depends on node:fs / WASM bindings that
// aren't available on the Edge runtime.
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const password = req.nextUrl.searchParams.get("password") || "";
  if (password.length < 4) {
    return NextResponse.json({ error: "Password must be at least 4 characters" }, { status: 400 });
  }

  const buf = Buffer.from(await req.arrayBuffer());
  if (!buf.length) {
    return NextResponse.json({ error: "Empty body" }, { status: 400 });
  }
  if (!(buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46)) {
    return NextResponse.json({ error: "Body is not a PDF" }, { status: 400 });
  }

  try {
    const mupdf: any = await import("mupdf");
    // Document.openDocument is the entry point; for application/pdf magic the
    // returned object is a PDFDocument (subclass) so saveToBuffer is available.
    const doc = mupdf.Document.openDocument(buf, "application/pdf");
    try {
      const out = doc.saveToBuffer({
        // MuPDF write-option keys (see pdf-write-options docs).
        encrypt: "aes-256",
        "user-password": password,
        "owner-password": password,
        // Permissions bitmask: bit-positions per PDF spec table 24.
        // -1 (= 0xFFFFFFFC) = grant all standard permissions to owner; viewing
        // still requires the password.
        permissions: -1,
      });
      const outBytes = typeof out.asUint8Array === "function"
        ? new Uint8Array(out.asUint8Array())
        : (out instanceof Uint8Array ? out : new Uint8Array(out));
      return new NextResponse(Buffer.from(outBytes), {
        headers: {
          "Content-Type": "application/pdf",
          "Cache-Control": "no-store",
        },
      });
    } finally {
      if (typeof doc.destroy === "function") doc.destroy();
    }
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Encryption failed" }, { status: 500 });
  }
}
