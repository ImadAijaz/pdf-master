"use client";

import React, { useEffect, useRef, useState } from "react";
import { pdfjsLib } from "@/lib/pdfjs";
import type { PDFDocumentProxy } from "@/lib/pdfjs";
import { useStore, getActiveTab } from "@/lib/store";
import type { TextEdit } from "@/lib/types";

interface TextItem {
  itemKey: string;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  fontName: string;
  fontFamily: string;
  bold: boolean;
  italic: boolean;
}

// Detect bold/italic from the raw PDF font name (e.g. "Times-BoldItalic").
function parseFontWeightStyle(fontName: string): { bold: boolean; italic: boolean } {
  const f = (fontName || "").toLowerCase();
  return {
    bold: /bold|black|heavy|extrabold|semibold|demibold/.test(f),
    italic: /italic|oblique|slanted/.test(f),
  };
}

interface Props {
  doc: PDFDocumentProxy | null;
  originalPageIndex: number;
  pageDisplayIndex: number;
  zoom: number;
  baseHeight: number;
}

// Map a PDF.js styles entry to a CSS-friendly family name we can offer in the
// toolbar. PDF.js sometimes gives generic "sans-serif"; we try to do better
// by inspecting the original PDF font name.
function mapFontFamily(fontName: string, fallbackFamily: string): string {
  const f = (fontName || "").toLowerCase();
  if (f.includes("times") || f.includes("serif")) return "Times New Roman";
  if (f.includes("courier") || f.includes("mono")) return "Courier New";
  if (f.includes("georgia")) return "Georgia";
  if (f.includes("verdana")) return "Verdana";
  if (f.includes("trebuchet")) return "Trebuchet MS";
  if (f.includes("arial")) return "Arial";
  if (f.includes("helvetica")) return "Helvetica";
  // PDF.js generic fallback
  if (fallbackFamily && fallbackFamily !== "sans-serif" && fallbackFamily !== "serif") {
    return fallbackFamily;
  }
  return "Helvetica";
}

// Sample a few dark pixels in the bbox of a text item from the page canvas to
// approximate the original text color. Returns hex like "#1d4ed8" or null.
function sampleTextColor(canvas: HTMLCanvasElement | null, x: number, y: number, w: number, h: number): string | null {
  if (!canvas) return null;
  try {
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    const dpr = canvas.width / parseFloat(canvas.style.width || `${canvas.width}`);
    const cx = Math.max(0, Math.floor(x * dpr));
    const cy = Math.max(0, Math.floor(y * dpr));
    const cw = Math.max(1, Math.floor(w * dpr));
    const ch = Math.max(1, Math.floor(h * dpr));
    if (cx + cw > canvas.width || cy + ch > canvas.height) return null;
    const data = ctx.getImageData(cx, cy, cw, ch).data;
    let bestR = 0, bestG = 0, bestB = 0, bestLightness = 256 * 3;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
      if (a < 64) continue;
      const lightness = r + g + b;
      // ignore near-white backgrounds
      if (lightness > 720) continue;
      if (lightness < bestLightness) {
        bestLightness = lightness;
        bestR = r; bestG = g; bestB = b;
      }
    }
    if (bestLightness === 256 * 3) return null;
    return "#" + [bestR, bestG, bestB].map((n) => n.toString(16).padStart(2, "0")).join("");
  } catch {
    return null;
  }
}

export default function TextLayer({ doc, originalPageIndex, zoom }: Props) {
  const tab = useStore(getActiveTab);
  const tool = useStore((s) => s.tool);
  const upsertTextEdit = useStore((s) => s.upsertTextEdit);
  const removeTextEdit = useStore((s) => s.removeTextEdit);
  const pushHistory = useStore((s) => s.pushHistory);
  const applyTextStyle = useStore((s) => s.applyTextStyle);
  const [items, setItems] = useState<TextItem[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!doc) return;
    let cancelled = false;
    (async () => {
      try {
        const page = await doc.getPage(originalPageIndex + 1);
        const viewport = page.getViewport({ scale: 1 });
        const tc = await page.getTextContent();
        const styles = (tc as any).styles || {};
        const out: TextItem[] = [];
        for (let i = 0; i < tc.items.length; i++) {
          const it: any = tc.items[i];
          if (!it.str || !it.str.trim()) continue;
          const tx = pdfjsLib.Util.transform(viewport.transform, it.transform);
          const fontSize = Math.hypot(tx[2], tx[3]);
          const x = tx[4];
          const y = tx[5] - fontSize;
          const width = it.width || (it.str.length * fontSize * 0.5);
          const height = fontSize;
          const fontName = it.fontName || "";
          const fallback = (styles[fontName]?.fontFamily as string | undefined) || "";
          const { bold, italic } = parseFontWeightStyle(fontName);
          out.push({
            itemKey: `p${originalPageIndex}-i${i}`,
            text: it.str,
            x, y, width, height, fontSize,
            fontName,
            fontFamily: mapFontFamily(fontName, fallback),
            bold, italic,
          });
        }
        if (!cancelled) setItems(out);
      } catch (e) {
        console.error("TextLayer extract failed", e);
      }
    })();
    return () => { cancelled = true; };
  }, [doc, originalPageIndex]);

  if (!tab) return null;

  const editsByKey = new Map<string, TextEdit>();
  for (const e of tab.textEdits) {
    if (e.originalPageIndex === originalPageIndex) editsByKey.set(e.itemKey, e);
  }

  const editable = tool === "select";

  return (
    <div
      ref={containerRef}
      className="absolute inset-0"
      style={{
        pointerEvents: "none",
        zIndex: 6,
      }}
    >
      {items.map((it) => {
        const existing = editsByKey.get(it.itemKey);
        return (
          <TextLayerSpan
            key={it.itemKey}
            it={it}
            zoom={zoom}
            editable={editable}
            existing={existing}
            tabId={tab.id}
            originalPageIndex={originalPageIndex}
            getCanvas={() => containerRef.current?.parentElement?.querySelector("canvas") as HTMLCanvasElement | null}
            applyTextStyle={applyTextStyle}
            upsertTextEdit={upsertTextEdit}
            removeTextEdit={removeTextEdit}
            pushHistory={pushHistory}
          />
        );
      })}
    </div>
  );
}

interface TextLayerSpanProps {
  it: TextItem;
  zoom: number;
  editable: boolean;
  existing: TextEdit | undefined;
  tabId: string;
  originalPageIndex: number;
  getCanvas: () => HTMLCanvasElement | null;
  applyTextStyle: (s: { color?: string; fontSize?: number; fontFamily?: string; bold?: boolean; italic?: boolean }) => void;
  upsertTextEdit: (e: TextEdit) => void;
  removeTextEdit: (id: string) => void;
  pushHistory: (label: string) => void;
}

/**
 * One editable span over an existing PDF text item.
 * Renders rich HTML via ref+useEffect so per-character bold/italic/color
 * applied through document.execCommand survives blur and re-renders.
 */
function TextLayerSpan({
  it, zoom, editable, existing, tabId, originalPageIndex,
  getCanvas, applyTextStyle, upsertTextEdit, removeTextEdit, pushHistory,
}: TextLayerSpanProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const isEdited = !!existing;
  const effFamily = existing?.fontFamily || it.fontFamily;
  const effBold = existing?.bold ?? it.bold;
  const effItalic = existing?.italic ?? it.italic;
  const effColor = existing?.color || "#000000";
  const display = existing ? existing.newText : it.text;

  // Initialize / sync content via innerHTML so rich formatting survives.
  // Skip while the span is the focused editor — otherwise React re-renders
  // would clobber the user's typing mid-edit.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (document.activeElement === el) return;
    if (el.innerHTML !== display) el.innerHTML = display;
  }, [display]);

  return (
    <span
      ref={ref}
      data-text-edit
      data-text-edit-key={it.itemKey}
      data-text-edit-page={originalPageIndex}
      data-text-edit-original={it.text}
      data-text-edit-x={it.x}
      data-text-edit-y={it.y}
      data-text-edit-w={it.width}
      data-text-edit-h={it.height}
      data-text-edit-fs={it.fontSize}
      data-text-edit-fontname={it.fontName}
      data-text-edit-fontfamily={it.fontFamily}
      contentEditable={editable}
      suppressContentEditableWarning
      spellCheck={false}
      className="absolute outline-none whitespace-pre"
      style={{
        left: it.x * zoom,
        top: it.y * zoom,
        minWidth: it.width * zoom,
        height: it.height * zoom * 1.2,
        fontSize: it.fontSize * zoom,
        fontFamily: `${effFamily}, Arial, sans-serif`,
        fontWeight: effBold ? "bold" : "normal",
        fontStyle: effItalic ? "italic" : "normal",
        lineHeight: 1,
        color: isEdited ? effColor : "transparent",
        caretColor: effColor,
        background: isEdited ? "rgba(255,255,255,1)" : "transparent",
        padding: 0,
        borderRadius: 0,
        cursor: editable ? "text" : "default",
        pointerEvents: editable ? "auto" : "none",
        userSelect: editable ? "text" : "none",
      }}
      onMouseDown={(e) => e.stopPropagation()}
      onFocus={(e) => {
        // Reveal the text on a blue editing background so the user knows it's editable.
        e.currentTarget.style.color = "#0f172a";
        e.currentTarget.style.background = "rgba(219, 234, 254, 0.95)";
        if (!isEdited && (e.currentTarget.textContent ?? "").trim() !== it.text) {
          e.currentTarget.textContent = it.text;
        }
        // Sync toolbar to this text's properties.
        const canvas = getCanvas();
        const sampled = sampleTextColor(canvas, it.x * zoom, it.y * zoom, it.width * zoom, it.height * zoom);
        applyTextStyle({
          color: sampled || "#000000",
          fontSize: Math.round(it.fontSize),
          fontFamily: it.fontFamily,
          bold: it.bold,
          italic: it.italic,
        });
      }}
      onBlur={(e) => {
        // innerHTML preserves <b>/<i>/<font>/<span style> emitted by execCommand,
        // so per-character formatting survives.
        const newHtml = e.currentTarget.innerHTML;
        const newText = e.currentTarget.textContent || "";
        if (newText === it.text && newHtml === it.text) {
          if (!isEdited) {
            e.currentTarget.style.color = "transparent";
            e.currentTarget.style.background = "transparent";
            e.currentTarget.textContent = it.text;
          }
          return;
        }
        if (newText.trim() === "" && isEdited) {
          removeTextEdit(existing!.id);
          pushHistory("Revert text edit");
          e.currentTarget.style.color = "transparent";
          e.currentTarget.style.background = "transparent";
          e.currentTarget.textContent = it.text;
          return;
        }
        const canvas = getCanvas();
        const sampledColor =
          sampleTextColor(canvas, it.x * zoom, it.y * zoom, it.width * zoom, it.height * zoom) ||
          "#000000";
        upsertTextEdit({
          id: existing?.id ?? `${tabId}:${it.itemKey}`,
          originalPageIndex,
          itemKey: it.itemKey,
          originalText: it.text,
          newText: newHtml,
          x: it.x,
          y: it.y,
          width: it.width,
          height: it.height,
          fontSize: it.fontSize,
          fontName: it.fontName,
          fontFamily: it.fontFamily,
          bold: it.bold,
          italic: it.italic,
          color: existing?.color || sampledColor,
        });
        pushHistory("Edit PDF text");
      }}
    />
  );
}
