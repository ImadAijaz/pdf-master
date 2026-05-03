"use client";

import { PDFDocument, StandardFonts, rgb, degrees, BlendMode } from "pdf-lib";
import type { Annotation, PdfDocumentTab } from "./types";

function hexToRgb(hex: string) {
  const m = hex.replace("#", "");
  const v = m.length === 3 ? m.split("").map((c) => c + c).join("") : m;
  const num = parseInt(v, 16);
  return { r: ((num >> 16) & 255) / 255, g: ((num >> 8) & 255) / 255, b: (num & 255) / 255 };
}

/** Parse a CSS color string (#rgb, #rrggbb, rgb(...), or simple named color)
 *  into a normalized {r,g,b} (0..1). Returns null for unrecognized input. */
function parseCssColor(input: string): { r: number; g: number; b: number } | null {
  const s = input.trim().toLowerCase();
  if (s.startsWith("#")) {
    const h = s.slice(1);
    if (h.length === 3) {
      const r = parseInt(h[0] + h[0], 16);
      const g = parseInt(h[1] + h[1], 16);
      const b = parseInt(h[2] + h[2], 16);
      if ([r, g, b].every((n) => !isNaN(n))) return { r: r / 255, g: g / 255, b: b / 255 };
    }
    if (h.length === 6) {
      const r = parseInt(h.slice(0, 2), 16);
      const g = parseInt(h.slice(2, 4), 16);
      const b = parseInt(h.slice(4, 6), 16);
      if ([r, g, b].every((n) => !isNaN(n))) return { r: r / 255, g: g / 255, b: b / 255 };
    }
    return null;
  }
  const rgbMatch = s.match(/rgba?\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (rgbMatch) {
    return {
      r: parseInt(rgbMatch[1]) / 255,
      g: parseInt(rgbMatch[2]) / 255,
      b: parseInt(rgbMatch[3]) / 255,
    };
  }
  const named: Record<string, [number, number, number]> = {
    black: [0, 0, 0], white: [255, 255, 255],
    red: [255, 0, 0], green: [0, 128, 0], blue: [0, 0, 255],
    yellow: [255, 255, 0], gray: [128, 128, 128], grey: [128, 128, 128],
  };
  if (named[s]) {
    const [r, g, b] = named[s];
    return { r: r / 255, g: g / 255, b: b / 255 };
  }
  return null;
}

interface RichTextRun {
  text: string;
  bold: boolean;
  italic: boolean;
  color: { r: number; g: number; b: number };
  family: string;
  size: number;
}

interface RichTextStyle {
  bold: boolean;
  italic: boolean;
  color: { r: number; g: number; b: number };
  family: string;
  size: number;
}

/** Walk an HTML string and produce flat runs with their inherited style.
 *  Handles tags emitted by document.execCommand: <b>, <strong>, <i>, <em>,
 *  <font color/face>, plus generic <span style="...">.
 *  Plain text passes through as a single run. */
function htmlToRuns(html: string, base: RichTextStyle): RichTextRun[] {
  const runs: RichTextRun[] = [];
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = doc.body.firstChild as HTMLElement | null;
  if (!root) return [{ ...base, text: "" }];

  const walk = (node: Node, style: RichTextStyle) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const t = (node as Text).data;
      if (t) runs.push({ ...style, text: t });
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (tag === "br") return;

    const s: RichTextStyle = { ...style, color: { ...style.color } };
    if (tag === "b" || tag === "strong") s.bold = true;
    if (tag === "i" || tag === "em") s.italic = true;

    // Inline `style="..."` attributes
    const inline = el.getAttribute("style") || "";
    const re = (k: string) => new RegExp(`(?:^|;)\\s*${k}\\s*:\\s*([^;]+)`, "i");
    const colorM = inline.match(re("color"));
    if (colorM) {
      const c = parseCssColor(colorM[1].trim());
      if (c) s.color = c;
    }
    const familyM = inline.match(re("font-family"));
    if (familyM) {
      s.family = familyM[1].trim().replace(/^['"]+|['"]+$/g, "").split(",")[0].trim();
    }
    const sizeM = inline.match(re("font-size"));
    if (sizeM) {
      const px = parseFloat(sizeM[1]);
      if (!isNaN(px)) s.size = px;
    }
    const weightM = inline.match(re("font-weight"));
    if (weightM) {
      const w = weightM[1].trim().toLowerCase();
      if (w === "bold" || (parseInt(w, 10) >= 600 && !isNaN(parseInt(w, 10)))) s.bold = true;
    }
    const styleM = inline.match(re("font-style"));
    if (styleM && /italic|oblique/.test(styleM[1].toLowerCase())) s.italic = true;

    // Legacy <font> attributes used by execCommand foreColor/fontName.
    if (tag === "font") {
      const fc = el.getAttribute("color");
      if (fc) {
        const c = parseCssColor(fc);
        if (c) s.color = c;
      }
      const face = el.getAttribute("face");
      if (face) s.family = face.split(",")[0].trim().replace(/['"]/g, "");
    }

    for (const child of Array.from(el.childNodes)) walk(child, s);
  };

  walk(root, base);
  return runs;
}

/** Draw rich-text HTML at (x, y) on the page, advancing horizontally per run.
 *  pickFont selects the right StandardFont for each run's family + bold/italic. */
async function drawRichText(
  page: any,
  html: string,
  x: number,
  yBaseline: number,
  defaultSize: number,
  defaultColor: { r: number; g: number; b: number },
  defaultFamily: string,
  defaultBold: boolean,
  defaultItalic: boolean,
  pickFont: (n: string | undefined, b: boolean | undefined, i: boolean | undefined) => Promise<any>,
) {
  const runs = htmlToRuns(html, {
    bold: defaultBold,
    italic: defaultItalic,
    color: defaultColor,
    family: defaultFamily,
    size: defaultSize,
  });
  let cursorX = x;
  for (const run of runs) {
    if (!run.text) continue;
    const font = await pickFont(run.family, run.bold, run.italic);
    page.drawText(run.text, {
      x: cursorX,
      y: yBaseline,
      size: run.size,
      font,
      color: rgb(run.color.r, run.color.g, run.color.b),
    });
    cursorX += font.widthOfTextAtSize(run.text, run.size);
  }
}

export async function bakeAnnotationsAndExport(tab: PdfDocumentTab): Promise<Uint8Array> {
  const src = await PDFDocument.load(tab.bytes);
  const out = await PDFDocument.create();

  // Copy in the order specified by pageOrder (supports reorder/duplicate/remove).
  const copied = await out.copyPages(src, tab.pageOrder);
  copied.forEach((p) => out.addPage(p));

  const helv = await out.embedFont(StandardFonts.Helvetica);
  const helvBold = await out.embedFont(StandardFonts.HelveticaBold);

  // Lazily-loaded font cache so we don't embed unused families.
  const fontCache: Partial<Record<string, any>> = {
    [StandardFonts.Helvetica]: helv,
    [StandardFonts.HelveticaBold]: helvBold,
  };
  const getFont = async (name: StandardFonts) => {
    if (!fontCache[name]) fontCache[name] = await out.embedFont(name);
    return fontCache[name]!;
  };

  // Pick the closest StandardFont for a given PDF.js font name + weight/style.
  const pickFont = async (
    fontName: string | undefined,
    bold: boolean | undefined,
    italic: boolean | undefined
  ) => {
    const f = (fontName || "").toLowerCase();
    const isMono = /courier|mono/.test(f);
    const isSerif = /times|serif/.test(f) && !isMono;
    if (isMono) {
      if (bold && italic) return getFont(StandardFonts.CourierBoldOblique);
      if (bold) return getFont(StandardFonts.CourierBold);
      if (italic) return getFont(StandardFonts.CourierOblique);
      return getFont(StandardFonts.Courier);
    }
    if (isSerif) {
      if (bold && italic) return getFont(StandardFonts.TimesRomanBoldItalic);
      if (bold) return getFont(StandardFonts.TimesRomanBold);
      if (italic) return getFont(StandardFonts.TimesRomanItalic);
      return getFont(StandardFonts.TimesRoman);
    }
    if (bold && italic) return getFont(StandardFonts.HelveticaBoldOblique);
    if (bold) return getFont(StandardFonts.HelveticaBold);
    if (italic) return getFont(StandardFonts.HelveticaOblique);
    return getFont(StandardFonts.Helvetica);
  };

  const pages = out.getPages();

  // 1. Apply existing-text edits per page.
  // textEdits are keyed by *original* page index — apply them to every output
  // page that came from that original page (handles duplicate-page case).
  for (const edit of tab.textEdits) {
    const editColor = hexToRgb(edit.color || "#000000");

    for (let i = 0; i < tab.pageOrder.length; i++) {
      const origIdx = tab.pageOrder[i];
      if (origIdx !== edit.originalPageIndex) continue;
      const page = pages[i];
      if (!page) continue;
      const { height: ph } = page.getSize();
      const yPdf = ph - (edit.y + edit.height);
      // White-out original area.
      page.drawRectangle({
        x: edit.x - 1,
        y: yPdf - 1,
        width: edit.width + 2,
        height: edit.height + 2,
        color: rgb(1, 1, 1),
      });
      // Draw new text. edit.newText may be plain text or rich HTML
      // (with <b>/<i>/<font>/<span style> after per-character formatting).
      // drawRichText handles both transparently.
      await drawRichText(
        page,
        edit.newText || "",
        edit.x,
        ph - edit.y - edit.fontSize,
        edit.fontSize,
        editColor,
        edit.fontFamily || "Helvetica",
        edit.bold || false,
        edit.italic || false,
        pickFont,
      );
    }
  }

  // Render annotations baked at original size
  for (const a of tab.annotations) {
    const targetIdx = a.pageIndex;
    if (targetIdx < 0 || targetIdx >= pages.length) continue;
    const page = pages[targetIdx];
    const { width: pw, height: ph } = page.getSize();

    // Annotation coordinates in our app are stored in PDF-space top-left origin.
    // pdf-lib uses bottom-left origin. Convert: yPdf = ph - (y + height)
    const x = a.x;
    const yPdf = ph - (a.y + a.height);

    if (a.kind === "text") {
      const c = hexToRgb(a.color || "#000000");
      // a.text now holds rich HTML. Walk it and draw each run with its own
      // bold/italic/color/family/size on top of the annotation's baseline style.
      await drawRichText(
        page,
        a.text || "",
        x,
        ph - a.y - a.fontSize,
        a.fontSize,
        c,
        a.fontFamily,
        a.bold || false,
        a.italic || false,
        pickFont,
      );
    } else if (a.kind === "highlight") {
      const c = hexToRgb(a.color || "#fff176");
      page.drawRectangle({
        x, y: yPdf, width: a.width, height: a.height,
        color: rgb(c.r, c.g, c.b),
        // Multiply blend + reduced opacity matches the on-screen look:
        // text stays crisp underneath, empty space gets pale yellow.
        blendMode: BlendMode.Multiply,
        opacity: a.opacity ?? 0.6,
      });
    } else if (a.kind === "underline") {
      const c = hexToRgb(a.color || "#1d4ed8");
      const sw = (a as any).strokeWidth || 2;
      page.drawLine({
        start: { x, y: yPdf },
        end: { x: x + a.width, y: yPdf },
        thickness: sw,
        color: rgb(c.r, c.g, c.b),
        opacity: a.opacity ?? 1,
      });
    } else if (a.kind === "strikethrough") {
      const c = hexToRgb(a.color || "#dc2626");
      const sw = (a as any).strokeWidth || 2;
      page.drawLine({
        start: { x, y: yPdf + a.height / 2 },
        end: { x: x + a.width, y: yPdf + a.height / 2 },
        thickness: sw,
        color: rgb(c.r, c.g, c.b),
        opacity: a.opacity ?? 1,
      });
    } else if (a.kind === "rectangle") {
      const stroke = hexToRgb(a.color || "#ef4444");
      page.drawRectangle({
        x, y: yPdf, width: a.width, height: a.height,
        borderColor: rgb(stroke.r, stroke.g, stroke.b),
        borderWidth: a.strokeWidth ?? 2,
        opacity: a.opacity ?? 1,
      });
    } else if (a.kind === "ellipse") {
      const stroke = hexToRgb(a.color || "#ef4444");
      page.drawEllipse({
        x: x + a.width / 2,
        y: yPdf + a.height / 2,
        xScale: a.width / 2,
        yScale: a.height / 2,
        borderColor: rgb(stroke.r, stroke.g, stroke.b),
        borderWidth: a.strokeWidth ?? 2,
        opacity: a.opacity ?? 1,
      });
    } else if (a.kind === "checkmark") {
      const c = hexToRgb(a.color || "#16a34a");
      const sw = (a as any).strokeWidth || 3;
      // Three points (PDF y-axis is bottom-up, so flip the relative offsets).
      const w = a.width, h = a.height;
      const p1x = x + w * 0.15, p1y = ph - (a.y + h * 0.55);
      const p2x = x + w * 0.40, p2y = ph - (a.y + h * 0.80);
      const p3x = x + w * 0.90, p3y = ph - (a.y + h * 0.15);
      page.drawLine({ start: { x: p1x, y: p1y }, end: { x: p2x, y: p2y }, thickness: sw, color: rgb(c.r, c.g, c.b), opacity: a.opacity ?? 1 });
      page.drawLine({ start: { x: p2x, y: p2y }, end: { x: p3x, y: p3y }, thickness: sw, color: rgb(c.r, c.g, c.b), opacity: a.opacity ?? 1 });
    } else if (a.kind === "xmark") {
      const c = hexToRgb(a.color || "#dc2626");
      const sw = (a as any).strokeWidth || 3;
      const w = a.width, h = a.height;
      const x1 = x + w * 0.15, y1 = ph - (a.y + h * 0.15);
      const x2 = x + w * 0.85, y2 = ph - (a.y + h * 0.85);
      const x3 = x + w * 0.85, y3 = ph - (a.y + h * 0.15);
      const x4 = x + w * 0.15, y4 = ph - (a.y + h * 0.85);
      page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: sw, color: rgb(c.r, c.g, c.b), opacity: a.opacity ?? 1 });
      page.drawLine({ start: { x: x3, y: y3 }, end: { x: x4, y: y4 }, thickness: sw, color: rgb(c.r, c.g, c.b), opacity: a.opacity ?? 1 });
    } else if (a.kind === "drawing") {
      const c = hexToRgb(a.color || "#ef4444");
      const sw = a.strokeWidth || 2;
      // points are normalized 0..1 within the bounding box
      for (const path of a.paths) {
        for (let i = 1; i < path.length; i++) {
          const p0 = path[i - 1], p1 = path[i];
          const x0 = x + p0.x * a.width;
          const y0 = ph - (a.y + p0.y * a.height);
          const x1 = x + p1.x * a.width;
          const y1 = ph - (a.y + p1.y * a.height);
          page.drawLine({
            start: { x: x0, y: y0 },
            end: { x: x1, y: y1 },
            thickness: sw,
            color: rgb(c.r, c.g, c.b),
            opacity: a.opacity ?? 1,
          });
        }
      }
    } else if (a.kind === "note") {
      const c = hexToRgb(a.color || "#fde047");
      page.drawRectangle({
        x, y: yPdf, width: a.width, height: a.height,
        color: rgb(c.r, c.g, c.b),
        opacity: 0.85,
      });
      page.drawText(a.text || "", {
        x: x + 6,
        y: yPdf + a.height - 14,
        size: 10,
        font: helv,
        color: rgb(0, 0, 0),
        maxWidth: a.width - 12,
      });
    } else if (a.kind === "image" || a.kind === "signature") {
      try {
        const bytes = dataUrlToUint8(a.src);
        const isPng = a.src.startsWith("data:image/png");
        const img = isPng ? await out.embedPng(bytes) : await out.embedJpg(bytes);
        page.drawImage(img, {
          x, y: yPdf, width: a.width, height: a.height,
          opacity: a.opacity ?? 1,
        });
      } catch (e) {
        console.error("Failed to embed image", e);
      }
    } else if (a.kind === "form") {
      // Draw form value text or checkmark on top of the field box.
      const v = tab.formValues[a.name];
      if (a.fieldType === "checkbox") {
        if (v === true) {
          page.drawText("X", {
            x: x + 2, y: yPdf + 2,
            size: Math.min(a.width, a.height) - 4,
            font: helvBold,
            color: rgb(0, 0, 0),
          });
        }
        page.drawRectangle({
          x, y: yPdf, width: a.width, height: a.height,
          borderColor: rgb(0, 0, 0), borderWidth: 1,
        });
      } else if (a.fieldType === "text" || a.fieldType === "date") {
        // Draw a thin border line (only on the bottom for visual fields, full box for explicit text fields).
        if (a.fieldType === "text") {
          page.drawRectangle({
            x, y: yPdf, width: a.width, height: a.height,
            borderColor: rgb(0.5, 0.5, 0.5), borderWidth: 0.5,
          });
        }
        if (typeof v === "string" && v.length) {
          page.drawText(v, {
            x: x + 4, y: yPdf + 4, size: 12, font: helv, color: rgb(0, 0, 0),
            maxWidth: a.width - 8,
          });
        }
      } else if (a.fieldType === "signature") {
        if (typeof v === "string" && v.startsWith("data:image")) {
          const bytes = dataUrlToUint8(v);
          const img = v.startsWith("data:image/png") ? await out.embedPng(bytes) : await out.embedJpg(bytes);
          page.drawImage(img, { x, y: yPdf, width: a.width, height: a.height });
        }
        // Empty signature fields render as nothing in the export — no border, no
        // placeholder. Matches the borderless UI; users who want a signature
        // line can use the Underline tool.
      }
    }
  }

  return await out.save();
}

export function dataUrlToUint8(dataUrl: string): Uint8Array {
  const base = dataUrl.split(",")[1] || "";
  const binary = atob(base);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function mergePdfs(buffers: Uint8Array[]): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  for (const buf of buffers) {
    const src = await PDFDocument.load(buf);
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach((p) => out.addPage(p));
  }
  return await out.save();
}

export async function splitPdf(bytes: Uint8Array, ranges: { from: number; to: number }[]): Promise<Uint8Array[]> {
  const src = await PDFDocument.load(bytes);
  const results: Uint8Array[] = [];
  for (const r of ranges) {
    const out = await PDFDocument.create();
    const indices: number[] = [];
    for (let i = r.from; i <= r.to; i++) indices.push(i);
    const pages = await out.copyPages(src, indices);
    pages.forEach((p) => out.addPage(p));
    results.push(await out.save());
  }
  return results;
}

export async function compressPdf(bytes: Uint8Array): Promise<Uint8Array> {
  // pdf-lib re-save with object stream tends to reduce size moderately.
  const src = await PDFDocument.load(bytes);
  return await src.save({ useObjectStreams: true });
}

/**
 * Try to detect whether a PDF is password-protected without decrypting it.
 * Reads the trailer for an /Encrypt entry — fast, no full parse.
 */
export function isPdfEncrypted(bytes: Uint8Array): boolean {
  // Look for "/Encrypt" in the trailer area (last 8 KB of the file).
  const tailLen = Math.min(8192, bytes.length);
  const tail = bytes.subarray(bytes.length - tailLen);
  // ASCII bytes for "/Encrypt"
  const needle = [0x2f, 0x45, 0x6e, 0x63, 0x72, 0x79, 0x70, 0x74];
  outer: for (let i = 0; i <= tail.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (tail[i + j] !== needle[j]) continue outer;
    }
    return true;
  }
  return false;
}

export async function getPageCount(bytes: Uint8Array): Promise<number> {
  const doc = await PDFDocument.load(bytes);
  return doc.getPageCount();
}

export async function rotatePages(bytes: Uint8Array, degreesAmt: number): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes);
  src.getPages().forEach((p) => p.setRotation(degrees((p.getRotation().angle + degreesAmt) % 360)));
  return await src.save();
}

export interface DetectedField {
  name: string;
  type: "text" | "checkbox" | "signature" | "date" | "radio" | "dropdown" | "unknown";
  pageIndex: number;          // 0-based original PDF page index
  // Coords in PDF points, top-left origin (matches our annotation system)
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Detect form widget annotations (AcroForm + XFA widget rects) using PDF.js.
 * Returns fields with their geometry so they can be auto-rendered as fillable
 * overlays on the page.
 */
export async function detectFormFields(
  bytes: Uint8Array,
  pdfjsLib: any
): Promise<DetectedField[]> {
  const fields: DetectedField[] = [];
  const doc = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
  for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
    const page = await doc.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1 });
    const annotations = await page.getAnnotations();
    let counter = 0;
    for (const ann of annotations) {
      if (ann.subtype !== "Widget") continue;
      counter++;
      const [x1, y1, x2, y2] = ann.rect;
      const xLeft = Math.min(x1, x2);
      const yMax = Math.max(y1, y2);
      const w = Math.abs(x2 - x1);
      const h = Math.abs(y2 - y1);
      // PDF coords have bottom-left origin. Our app uses top-left origin where
      // y_top = pageHeight - y_pdf_top.
      const xTop = xLeft;
      const yTop = viewport.height - yMax;

      let type: DetectedField["type"] = "unknown";
      const ft = (ann.fieldType || "").toString();
      if (ft === "Tx") type = "text";
      else if (ft === "Btn") {
        if (ann.checkBox) type = "checkbox";
        else if (ann.radioButton) type = "radio";
        else type = "checkbox"; // pushbutton -> render as checkbox-like clickable
      } else if (ft === "Ch") type = "dropdown";
      else if (ft === "Sig") type = "signature";

      fields.push({
        name: ann.fieldName || ann.id || `field_p${pageNum}_${counter}`,
        type,
        pageIndex: pageNum - 1,
        x: xTop,
        y: yTop,
        width: w,
        height: h,
      });
    }
  }
  return fields;
}

/**
 * Heuristic visual detection: scan the PDF text content for labels like
 * "Signature", "Sign here", "Initial", "Date", and place a corresponding
 * fillable field next to / below the label.
 */
export async function detectVisualFormFields(
  bytes: Uint8Array,
  pdfjsLib: any
): Promise<DetectedField[]> {
  const fields: DetectedField[] = [];
  const doc = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;

  // Match patterns. Order matters: more specific first.
  const matchers: Array<{
    re: RegExp;
    type: "signature" | "date";
    width: number;
    placement: "right" | "below";
  }> = [
    { re: /^\s*x\s*$/i,                         type: "signature", width: 240, placement: "right" },
    { re: /signature[s]?\s*[:\-]?\s*$/i,        type: "signature", width: 240, placement: "right" },
    { re: /^sign\s+(here|below)/i,              type: "signature", width: 240, placement: "right" },
    { re: /authorized\s+signature/i,            type: "signature", width: 240, placement: "right" },
    { re: /signed\s+by\s*[:\-]?\s*$/i,          type: "signature", width: 240, placement: "right" },
    { re: /^initial[s]?\s*[:\-]?\s*$/i,         type: "signature", width: 80,  placement: "right" },
    { re: /\bdate\s*[:\-]?\s*$/i,               type: "date",      width: 130, placement: "right" },
    { re: /^today'?s?\s+date/i,                 type: "date",      width: 130, placement: "right" },
    { re: /^date\s+signed/i,                    type: "date",      width: 130, placement: "right" },
  ];

  for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
    const page = await doc.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();

    for (let i = 0; i < tc.items.length; i++) {
      const it: any = tc.items[i];
      const str = (it.str || "").trim();
      if (!str) continue;

      const matched = matchers.find((m) => m.re.test(str));
      if (!matched) continue;

      const tx = pdfjsLib.Util.transform(viewport.transform, it.transform);
      const fontSize = Math.max(8, Math.hypot(tx[2], tx[3]));
      const labelX = tx[4];
      const labelY = tx[5] - fontSize;
      const labelW = it.width || (str.length * fontSize * 0.55);

      let fx: number, fy: number;
      const fh = Math.max(matched.type === "signature" ? 32 : fontSize * 1.6, fontSize * 1.6);
      const fw = matched.width;

      if (matched.placement === "right") {
        fx = labelX + labelW + 4;
        fy = labelY;
      } else {
        fx = labelX;
        fy = labelY + fontSize * 1.4;
      }

      // Stay within page bounds.
      if (fx + fw > viewport.width) {
        const overflow = (fx + fw) - viewport.width + 4;
        fx = Math.max(0, fx - overflow);
      }

      fields.push({
        name: `${matched.type}_p${pageNum}_${i}`,
        type: matched.type,
        pageIndex: pageNum - 1,
        x: fx, y: fy, width: fw, height: fh,
      });
    }
  }
  return fields;
}

// Kept for backward compatibility — shallow listing only.
export async function detectAcroFormFields(bytes: Uint8Array) {
  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const form = doc.getForm();
    return form.getFields().map((f) => ({
      name: f.getName(),
      type: f.constructor.name,
    }));
  } catch {
    return [];
  }
}
