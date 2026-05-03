"use client";

import React, { useState } from "react";
import { X } from "lucide-react";

export function Modal({ open, onClose, title, children }: {
  open: boolean; onClose: () => void; title: string; children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold">{title}</h3>
          <button className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function MergeModal({
  open, onClose, tabs, onMerge,
}: {
  open: boolean; onClose: () => void;
  tabs: { id: string; name: string }[];
  onMerge: (ids: string[]) => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);

  return (
    <Modal open={open} onClose={onClose} title="Merge PDFs">
      <p className="text-sm text-slate-600 mb-3">Select documents to merge into a new file (in selection order).</p>
      <div className="space-y-2 max-h-72 overflow-y-auto scrollbar pr-2">
        {tabs.map((t) => {
          const idx = selected.indexOf(t.id);
          return (
            <label key={t.id} className="flex items-center gap-2 cursor-pointer p-2 rounded hover:bg-slate-100">
              <input
                type="checkbox"
                checked={idx >= 0}
                onChange={(e) => {
                  setSelected((cur) => e.target.checked ? [...cur, t.id] : cur.filter((x) => x !== t.id));
                }}
              />
              <span className="text-sm">{idx >= 0 ? `[${idx + 1}] ` : ""}{t.name}</span>
            </label>
          );
        })}
      </div>
      <div className="flex justify-end gap-2 mt-4">
        <button className="btn-secondary" onClick={onClose}>Cancel</button>
        <button className="btn" disabled={selected.length < 2} onClick={() => onMerge(selected)}>Merge</button>
      </div>
    </Modal>
  );
}

export function SplitModal({
  open, onClose, pageCount, onSplit,
}: {
  open: boolean; onClose: () => void;
  pageCount: number;
  onSplit: (ranges: { from: number; to: number }[]) => void;
}) {
  const [text, setText] = useState("1-1");

  return (
    <Modal open={open} onClose={onClose} title="Split PDF">
      <p className="text-sm text-slate-600 mb-2">
        Document has <strong>{pageCount}</strong> pages. Enter ranges separated by commas, e.g.
        <span className="font-mono ml-1 text-slate-900">1-3, 4-4, 5-{pageCount}</span>
      </p>
      <input className="input w-full" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="flex justify-end gap-2 mt-4">
        <button className="btn-secondary" onClick={onClose}>Cancel</button>
        <button className="btn" onClick={() => {
          const ranges = text.split(",").map((p) => p.trim()).filter(Boolean).map((p) => {
            const [a, b] = p.split("-").map((n) => Number(n.trim()));
            return { from: Math.max(1, a) - 1, to: Math.max(a, b || a) - 1 };
          }).filter((r) => r.to < pageCount);
          if (ranges.length === 0) { alert("No valid ranges."); return; }
          onSplit(ranges);
        }}>Split & Download</button>
      </div>
    </Modal>
  );
}
