"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { pdfjsLib } from "@/lib/pdfjs";
import type { PDFDocumentProxy } from "@/lib/pdfjs";
import { useStore, getActiveTab } from "@/lib/store";
import { FilePlus } from "lucide-react";
import PdfPage from "./PdfPage";
import AnnotationLayer from "./AnnotationLayer";
import BrandLogo from "./BrandLogo";

interface Props {
  onPageSize?: (i: number, w: number, h: number) => void;
  onCurrentPageChange?: (pageDisplayIndex: number) => void;
  onPickFiles?: (files: FileList) => void;
}

export default function Viewer({ onPageSize, onCurrentPageChange, onPickFiles }: Props) {
  const tab = useStore(getActiveTab);
  const zoom = useStore((s) => s.zoom);
  const rotation = useStore((s) => s.rotation);

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pageSizes, setPageSizes] = useState<Record<number, { w: number; h: number }>>({});
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!tab) { setPdfDoc(null); return; }
    let cancelled = false;
    let task: any = null;
    (async () => {
      task = pdfjsLib.getDocument({ data: tab.bytes.slice() });
      const doc = await task.promise;
      if (cancelled) return;
      setPdfDoc(doc);
    })();
    return () => {
      cancelled = true;
      try { task?.destroy?.(); } catch {}
    };
  }, [tab?.id]);

  // Track the currently most-visible page for "Add form field" placement.
  // Must be declared *above* the early return so the hook order is stable.
  useEffect(() => {
    const root = containerRef.current;
    if (!root || !onCurrentPageChange) return;
    const onScroll = () => {
      const containers = root.querySelectorAll("[data-page-container]");
      let bestIdx = 0;
      let bestVisibility = 0;
      const rootRect = root.getBoundingClientRect();
      containers.forEach((el) => {
        const r = (el as HTMLElement).getBoundingClientRect();
        const visibleH = Math.max(0, Math.min(r.bottom, rootRect.bottom) - Math.max(r.top, rootRect.top));
        if (visibleH > bestVisibility) {
          bestVisibility = visibleH;
          bestIdx = Number((el as HTMLElement).getAttribute("data-page-container"));
        }
      });
      onCurrentPageChange(bestIdx);
    };
    root.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => root.removeEventListener("scroll", onScroll);
  }, [onCurrentPageChange, tab?.id, tab?.pageOrder.length]);

  if (!tab) {
    return (
      <div
        className="flex-1 flex items-center justify-center relative overflow-hidden p-8"
        style={{
          background:
            "radial-gradient(ellipse 70% 50% at 50% 10%, #e0eaf5 0%, transparent 70%), " +
            "linear-gradient(180deg, #f8fafc 0%, #ffffff 100%)",
        }}
      >
        {/* Decorative ambient orbs */}
        <div className="absolute -top-32 -left-32 w-[28rem] h-[28rem] rounded-full bg-brand-200/30 blur-[120px] pointer-events-none" />
        <div className="absolute -bottom-32 -right-32 w-[28rem] h-[28rem] rounded-full bg-red-200/20 blur-[120px] pointer-events-none" />

        <div className="relative text-center max-w-xl px-6 fade-in-up">
          {/* Logo — full lockup, no square crop, original aspect ratio */}
          <div className="flex justify-center mb-8">
            <BrandLogo
              variant="full"
              size={96}
              className="drop-shadow-[0_18px_30px_rgba(12,74,110,0.18)]"
            />
          </div>

          <h2 className="text-4xl md:text-5xl font-semibold tracking-tight text-slate-900 mb-4 leading-[1.1]">
            <span className="brand-text">PDF Master</span>{" "}
            <span className="text-slate-900">for </span>
            <span style={{ color: "#7a0528" }}>WCGTX</span>
            <span className="text-slate-900"> team</span>
          </h2>
          <p className="text-base md:text-lg text-slate-600 mb-8 max-w-md mx-auto">
            View, edit, annotate, sign, and fill forms on PDF documents — all in your browser, all in one place.
          </p>

          <div className="flex flex-col sm:flex-row gap-3 justify-center items-center mb-6">
            <label className="btn cursor-pointer text-base px-6 py-3 rounded-xl shadow-lg shadow-blue-200 hover:shadow-xl hover:shadow-blue-300 transition-all">
              <FilePlus size={18} />
              Open a PDF
              <input
                type="file"
                accept="application/pdf"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && onPickFiles) onPickFiles(e.target.files);
                  e.currentTarget.value = "";
                }}
              />
            </label>
            <span className="text-sm text-slate-500 flex items-center gap-1.5">
              or drop one anywhere
            </span>
          </div>

          <div className="inline-flex items-center gap-2 text-xs text-slate-500 px-3.5 py-1.5 rounded-full bg-white/70 backdrop-blur-sm border border-slate-200 shadow-sm">
            <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-700 text-[10px] font-mono">Ctrl</kbd>
            <span className="text-slate-400">+</span>
            <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-700 text-[10px] font-mono">O</kbd>
            <span>to open from keyboard</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="flex-1 overflow-auto scrollbar bg-slate-100">
      <div className="p-6 flex flex-col items-center gap-6">
        {tab.pageOrder.map((origIdx, i) => {
          const sz = pageSizes[i] || { w: 595, h: 842 };
          return (
            <div key={`${origIdx}-${i}`} data-page-container={i} className="flex flex-col items-center">
              <PdfPage
                doc={pdfDoc}
                pageNumber={origIdx + 1}
                zoom={zoom}
                rotation={rotation}
                onSize={(w, h) => {
                  setPageSizes((prev) => ({ ...prev, [i]: { w, h } }));
                  onPageSize?.(i, w, h);
                }}
              >
                <AnnotationLayer
                  pageIndex={i}
                  zoom={zoom}
                  baseWidth={sz.w}
                  baseHeight={sz.h}
                />
              </PdfPage>
              <div className="text-xs text-slate-600 mt-1">Page {i + 1} of {tab.pageOrder.length}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
