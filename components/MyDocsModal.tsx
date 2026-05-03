"use client";

import React, { useEffect, useState } from "react";
import { Modal } from "./Modals";
import { Trash2, FileText, FolderOpen, Cloud } from "lucide-react";

interface DocMeta {
  id: string;
  name: string;
  size: number;
  createdAt: string;
  updatedAt: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onLoad: (id: string, name: string) => void | Promise<void>;
}

export default function MyDocsModal({ open, onClose, onLoad }: Props) {
  const [items, setItems] = useState<DocMeta[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/documents", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      setItems(json.items || []);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) refresh();
  }, [open]);

  const remove = async (id: string) => {
    if (!confirm("Delete this document from the cloud? This cannot be undone.")) return;
    try {
      const res = await fetch(`/api/documents/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      refresh();
    } catch (e) {
      alert("Delete failed: " + (e as Error).message);
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <Modal open={open} onClose={onClose} title="My Documents">
      <p className="text-sm text-slate-600 mb-4 flex items-center gap-2">
        <Cloud size={14} className="text-slate-500" />
        Saved to your organization&apos;s cloud storage.
      </p>

      {error && (
        <div className="mb-3 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          Couldn&apos;t load documents: {error}
        </div>
      )}

      {loading && (
        <div className="py-12 text-center text-slate-500 text-sm flex items-center justify-center gap-2">
          <span className="w-3 h-3 rounded-full border-2 border-slate-400 border-t-transparent animate-spin" />
          Loading…
        </div>
      )}

      {!loading && !error && items.length === 0 && (
        <div className="py-10 text-center">
          <FolderOpen size={36} className="mx-auto text-slate-300 mb-3" />
          <p className="text-sm text-slate-500">
            No documents saved yet. Use the <strong>Save</strong> button in the header to save the open PDF.
          </p>
        </div>
      )}

      {!loading && items.length > 0 && (
        <ul className="space-y-2 max-h-[420px] overflow-y-auto scrollbar pr-1">
          {items.map((item) => (
            <li
              key={item.id}
              className="group flex items-center justify-between p-3 rounded-xl bg-slate-50 hover:bg-white hover:border-slate-300 border border-slate-200 transition cursor-pointer"
              onClick={() => onLoad(item.id, item.name)}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-500 shrink-0">
                  <FileText size={18} />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 truncate">{item.name}</div>
                  <div className="text-xs text-slate-500">
                    {formatSize(item.size)} · {new Date(item.updatedAt).toLocaleString()}
                  </div>
                </div>
              </div>
              <button
                className="icon-btn opacity-0 group-hover:opacity-100 hover:!text-red-600 hover:!bg-red-50"
                onClick={(e) => { e.stopPropagation(); remove(item.id); }}
                title="Delete"
              >
                <Trash2 size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
