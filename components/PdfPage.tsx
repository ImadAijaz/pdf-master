"use client";

import React, { useEffect, useRef, useState } from "react";
import { pdfjsLib } from "@/lib/pdfjs";
import type { PDFDocumentProxy } from "@/lib/pdfjs";

interface Props {
  doc: PDFDocumentProxy | null;
  pageNumber: number;       // 1-based as per pdf.js
  zoom: number;
  rotation: number;
  onSize?: (w: number, h: number) => void;
  children?: React.ReactNode; // overlay content
}

export default function PdfPage({ doc, pageNumber, zoom, rotation, onSize, children }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0, baseW: 0, baseH: 0 });

  useEffect(() => {
    let cancelled = false;
    let renderTask: any = null;
    if (!doc) return;

    (async () => {
      const page = await doc.getPage(pageNumber);
      const baseViewport = page.getViewport({ scale: 1, rotation });
      const viewport = page.getViewport({ scale: zoom, rotation });
      if (cancelled) return;

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = viewport.width * dpr;
      canvas.height = viewport.height * dpr;
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      renderTask = page.render({ canvasContext: ctx as any, viewport });
      try {
        await renderTask.promise;
      } catch (e: any) {
        if (e?.name !== "RenderingCancelledException") throw e;
      }
      if (cancelled) return;
      const next = { w: viewport.width, h: viewport.height, baseW: baseViewport.width, baseH: baseViewport.height };
      setSize(next);
      onSize?.(next.baseW, next.baseH);
    })();

    return () => {
      cancelled = true;
      try { renderTask?.cancel?.(); } catch {}
    };
  }, [doc, pageNumber, zoom, rotation, onSize]);

  return (
    <div
      className="relative bg-white pdf-page-shadow rounded"
      style={{ width: size.w || 600, height: size.h || 800 }}
      data-page-overlay={pageNumber}
    >
      <canvas ref={canvasRef} className="block" />
      <div
        className="absolute inset-0"
        style={{ width: size.w, height: size.h }}
      >
        {children}
      </div>
    </div>
  );
}
