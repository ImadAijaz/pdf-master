"use client";

import React, { useEffect, useRef, useState } from "react";
import { pdfjsLib } from "@/lib/pdfjs";
import type { PDFDocumentProxy } from "@/lib/pdfjs";
import clsx from "clsx";
import { Trash2, Copy, GripVertical } from "lucide-react";
import { useStore, getActiveTab } from "@/lib/store";

interface Props {
  pdfDoc: PDFDocumentProxy | null;
  currentPage: number;
  onJumpTo: (pageIndex: number) => void;
}

export default function Thumbnails({ pdfDoc, currentPage, onJumpTo }: Props) {
  const tab = useStore(getActiveTab);
  const reorderPages = useStore((s) => s.reorderPages);
  const removePage = useStore((s) => s.removePage);
  const duplicatePage = useStore((s) => s.duplicatePage);
  const pushHistory = useStore((s) => s.pushHistory);
  const [thumbs, setThumbs] = useState<Record<number, string>>({});
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);

  useEffect(() => {
    if (!pdfDoc || !tab) return;
    let cancelled = false;
    (async () => {
      const out: Record<number, string> = {};
      const seen = new Set<number>();
      for (const origIdx of tab.pageOrder) {
        if (seen.has(origIdx)) continue;
        seen.add(origIdx);
        const page = await pdfDoc.getPage(origIdx + 1);
        const viewport = page.getViewport({ scale: 0.25 });
        const canvas = document.createElement("canvas");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext("2d")!;
        await page.render({ canvasContext: ctx as any, viewport }).promise;
        out[origIdx] = canvas.toDataURL("image/png");
        if (cancelled) return;
      }
      setThumbs(out);
    })();
    return () => { cancelled = true; };
  }, [pdfDoc, tab?.id]);

  if (!tab) return null;

  return (
    <aside className="w-48 border-r border-slate-200 bg-slate-50 flex flex-col">
      <div className="px-3 py-2 text-xs uppercase tracking-wide text-slate-500 border-b border-slate-200 bg-white">
        Pages ({tab.pageOrder.length})
      </div>
      <div className="flex-1 overflow-y-auto scrollbar p-2 space-y-2">
        {tab.pageOrder.map((origIdx, i) => (
          <div
            key={`${origIdx}-${i}`}
            draggable
            onDragStart={() => setDraggingIdx(i)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (draggingIdx === null || draggingIdx === i) return;
              const order = [...tab.pageOrder];
              const [m] = order.splice(draggingIdx, 1);
              order.splice(i, 0, m);
              reorderPages(order);
              pushHistory("Reorder pages");
              setDraggingIdx(null);
            }}
            className={clsx(
              "thumb-card relative group",
              i === currentPage && "active",
              draggingIdx === i && "opacity-50"
            )}
            onClick={() => onJumpTo(i)}
          >
            <div className="absolute top-1 left-1 bg-white/95 text-slate-700 text-[10px] rounded px-1 z-10 shadow-sm">
              {i + 1}
            </div>
            <div className="absolute top-1 right-1 z-10 opacity-0 group-hover:opacity-100 flex gap-0.5">
              <button
                title="Duplicate"
                className="p-0.5 rounded bg-white/95 text-slate-700 hover:bg-blue-600 hover:text-white shadow-sm"
                onClick={(e) => { e.stopPropagation(); duplicatePage(i); pushHistory("Duplicate page"); }}
              >
                <Copy size={10} />
              </button>
              <button
                title="Delete page"
                className="p-0.5 rounded bg-white/95 text-slate-700 hover:bg-red-600 hover:text-white shadow-sm"
                onClick={(e) => { e.stopPropagation(); if (confirm("Delete this page?")) { removePage(i); pushHistory("Delete page"); } }}
              >
                <Trash2 size={10} />
              </button>
            </div>
            <div className="absolute bottom-1 right-1 text-slate-400 z-10">
              <GripVertical size={10} />
            </div>
            {thumbs[origIdx]
              ? <img src={thumbs[origIdx]} alt={`p${i + 1}`} className="w-full block bg-white" />
              : <div className="aspect-[3/4] bg-slate-200 animate-pulse" />}
          </div>
        ))}
      </div>
    </aside>
  );
}
