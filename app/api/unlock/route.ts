// Server-side PDF password decryption using mupdf.
// POST /api/unlock?password=...   body: encrypted application/pdf
// Returns: decrypted PDF bytes on success, 401 on wrong password.

import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  // Empty password is allowed — many "secured" PDFs (signed documents with
  // permission locks) unlock with an empty user password. mupdf will return
  // a failure if the document genuinely requires a non-empty password.
  const password = req.nextUrl.searchParams.get("password") ?? "";

  const buf = Buffer.from(await req.arrayBuffer());
  if (!buf.length) {
    return NextResponse.json({ error: "Empty body" }, { status: 400 });
  }

  try {
    const mupdf: any = await import("mupdf");
    const doc = mupdf.Document.openDocument(buf, "application/pdf");
    try {
      // authenticatePassword returns 0 on failure, non-zero on success.
      const result = doc.authenticatePassword(password);
      if (!result) {
        return NextResponse.json({ error: "Incorrect password" }, { status: 401 });
      }
      // Strip encryption from the saved copy so the editor can open the
      // bytes without re-prompting for a password.
      const out = doc.saveToBuffer({ encrypt: "none" });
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
    return NextResponse.json({ error: e?.message || "Failed to unlock" }, { status: 500 });
  }
}
