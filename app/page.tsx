"use client";

import React, { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import download from "downloadjs";
import { v4 as uuid } from "uuid";
import { X, FileText, FileSearch } from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import { useStore, getActiveTab } from "@/lib/store";
import { pdfjsLib } from "@/lib/pdfjs";
import {
  bakeAnnotationsAndExport, mergePdfs, splitPdf, compressPdf,
  detectFormFields, detectVisualFormFields, isPdfEncrypted,
  type DetectedField,
} from "@/lib/pdfOps";
import PasswordModal from "@/components/PasswordModal";
import type { ImageAnnotation, SignatureAnnotation, FormFieldAnnotation } from "@/lib/types";
import StatusBanner from "@/components/StatusBanner";
import { ToastProvider, useToast } from "@/components/Toast";

const Toolbar = dynamic(() => import("@/components/Toolbar"), { ssr: false });
const Viewer = dynamic(() => import("@/components/Viewer"), { ssr: false });
const Thumbnails = dynamic(() => import("@/components/Thumbnails"), { ssr: false });
const SignatureModal = dynamic(() => import("@/components/SignatureModal"), { ssr: false });
import { MergeModal, SplitModal, Modal } from "@/components/Modals";

export default function Page() {
  return (
    <ToastProvider>
      <Home />
    </ToastProvider>
  );
}

function Home() {
  const tabs = useStore((s) => s.tabs);
  const activeTab = useStore(getActiveTab);
  const addTab = useStore((s) => s.addTab);
  const closeTab = useStore((s) => s.closeTab);
  const setActiveTab = useStore((s) => s.setActiveTab);
  const showThumbnails = useStore((s) => s.showThumbnails);
  const fullscreen = useStore((s) => s.fullscreen);
  const addAnnotation = useStore((s) => s.addAnnotation);
  const pushHistory = useStore((s) => s.pushHistory);
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [signatureOpen, setSignatureOpen] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);
  const [formFieldsOpen, setFormFieldsOpen] = useState(false);
  const [detectedFields, setDetectedFields] = useState<DetectedField[]>([]);
  const [pdfDocCache, setPdfDocCache] = useState<any>(null);
  const [currentPage, setCurrentPage] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  type PendingPlacement =
    | { kind: "image"; src: string; mime: "image/png" | "image/jpeg"; label: string }
    | { kind: "signature"; src: string; mime: "image/png" | "image/jpeg"; label: string }
    | { kind: "form"; fieldType: "checkbox" | "signature" | "date"; label: string };
  const [pendingPlacement, setPendingPlacement] = useState<PendingPlacement | null>(null);
  const [signFormFieldName, setSignFormFieldName] = useState<string | null>(null);
  const [protectOpen, setProtectOpen] = useState(false);
  // Password prompt state for opening an encrypted PDF.
  const [unlockState, setUnlockState] = useState<
    | { bytes: Uint8Array; name: string; error?: string }
    | null
  >(null);
  const setFormValue = useStore((s) => s.setFormValue);
  const setTool = useStore((s) => s.setTool);
  const selectAnnotation = useStore((s) => s.selectAnnotation);
  const applyTextStyle = useStore((s) => s.applyTextStyle);
  const selectedAnnotationId = useStore((s) => s.selectedAnnotationId);
  const [dragOver, setDragOver] = useState(false);
  const toast = useToast();

  // Track PDF doc for thumbnails sidebar
  useEffect(() => {
    if (!activeTab) { setPdfDocCache(null); return; }
    let cancelled = false;
    (async () => {
      try {
        const doc = await pdfjsLib.getDocument({ data: activeTab.bytes.slice() }).promise;
        if (!cancelled) setPdfDocCache(doc);
      } catch (e) {
        toast.push("error", "Failed to open document: " + (e as Error).message);
      }
    })();
    return () => { cancelled = true; };
  }, [activeTab?.id]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isEditable = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (isEditable) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault(); undo();
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === "y" || (e.shiftKey && e.key.toLowerCase() === "z"))) {
        e.preventDefault(); redo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault(); handleExport();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "o") {
        e.preventDefault(); fileInputRef.current?.click();
      } else if (e.key === "Escape" && pendingPlacement) {
        setPendingPlacement(null);
        document.body.style.cursor = "default";
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo, activeTab, pendingPlacement]);

  // Click-to-place flow for image / signature / form fields (capture phase
  // so it fires before AnnotationLayer's create handlers).
  useEffect(() => {
    if (!pendingPlacement) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const overlay = target.closest("[data-page-overlay]") as HTMLElement | null;
      const container = target.closest("[data-page-container]") as HTMLElement | null;
      if (!overlay || !container) return;
      e.preventDefault();
      e.stopPropagation();

      const pageIndex = Number(container.getAttribute("data-page-container"));
      const rect = overlay.getBoundingClientRect();
      const zoom = useStore.getState().zoom;
      const x = (e.clientX - rect.left) / zoom;
      const y = (e.clientY - rect.top) / zoom;

      const pending = pendingPlacement;
      const finalize = (placedId: string, label: string) => {
        pushHistory(label);
        setPendingPlacement(null);
        document.body.style.cursor = "default";
        setTool("select");
        selectAnnotation(placedId);
      };

      if (pending.kind === "form") {
        const dims =
          pending.fieldType === "checkbox" ? { w: 18, h: 18 } :
          pending.fieldType === "signature" ? { w: 200, h: 60 } :
          { w: 130, h: 28 }; // date
        const ann: FormFieldAnnotation = {
          id: uuid(),
          kind: "form",
          pageIndex,
          fieldType: pending.fieldType,
          x: Math.max(0, x - dims.w / 2),
          y: Math.max(0, y - dims.h / 2),
          width: dims.w,
          height: dims.h,
          name: `${pending.fieldType}_${Math.floor(Math.random() * 9999)}`,
        };
        addAnnotation(ann);
        toast.push("success", `${pending.fieldType[0].toUpperCase() + pending.fieldType.slice(1)} field placed.`);
        finalize(ann.id, "Add form field");
        return;
      }

      // image / signature: load to get natural dimensions, then place centered on click.
      const img = new Image();
      img.onload = () => {
        const maxW = 220;
        const ratio = img.height / img.width || 0.4;
        const w = Math.min(maxW, img.width || maxW);
        const h = Math.max(20, w * ratio);
        if (pending.kind === "image") {
          const ann: ImageAnnotation = {
            id: uuid(), kind: "image", pageIndex,
            x: Math.max(0, x - w / 2), y: Math.max(0, y - h / 2),
            width: w, height: h, src: pending.src, mime: pending.mime,
          };
          addAnnotation(ann);
          toast.push("success", "Image placed.");
          finalize(ann.id, "Insert image");
        } else {
          const ann: SignatureAnnotation = {
            id: uuid(), kind: "signature", pageIndex,
            x: Math.max(0, x - w / 2), y: Math.max(0, y - h / 2),
            width: w, height: h, src: pending.src,
          };
          addAnnotation(ann);
          toast.push("success", "Signature placed.");
          finalize(ann.id, "Place signature");
        }
      };
      img.onerror = () => {
        toast.push("error", "Couldn't load image.");
        setPendingPlacement(null);
      };
      img.src = pending.src;
    };
    window.addEventListener("mousedown", handler, true); // capture phase
    return () => window.removeEventListener("mousedown", handler, true);
  }, [pendingPlacement, addAnnotation, pushHistory, toast]);

  // When a text annotation is selected, sync the toolbar's font controls
  // to that annotation's properties so the user sees its current style and
  // any subsequent change applies to it.
  useEffect(() => {
    if (!selectedAnnotationId || !activeTab) return;
    const ann = activeTab.annotations.find((a) => a.id === selectedAnnotationId);
    if (!ann || ann.kind !== "text") return;
    applyTextStyle({
      color: ann.color,
      fontSize: ann.fontSize,
      fontFamily: ann.fontFamily,
      bold: ann.bold,
      italic: ann.italic,
    });
  }, [selectedAnnotationId, activeTab?.id, applyTextStyle]);

  // Click on empty page area in select mode: deselect any annotation,
  // commit any in-progress text edit (the contentEditable will blur naturally).
  // Capture phase runs BEFORE the AnnotationLayer's React handler so the tool
  // value we see is the tool the user actually had at click start.
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (useStore.getState().tool !== "select") return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest("[data-ann]")) return;
      if (target.closest("[data-text-edit]")) return;
      if (target.closest("button, input, textarea, select, [role='dialog']")) return;
      if (target.closest("header, [data-toolbar]")) return;
      if (!target.closest("[data-page-overlay]")) return;
      useStore.getState().selectAnnotation(null);
    };
    window.addEventListener("mousedown", handler, true);
    return () => window.removeEventListener("mousedown", handler, true);
  }, []);

  // Listen for "click to sign" on signature form fields
  useEffect(() => {
    const handler = (e: any) => {
      const name = (e as CustomEvent).detail?.name as string | undefined;
      if (!name) return;
      setSignFormFieldName(name);
      setSignatureOpen(true);
    };
    window.addEventListener("wcgtx-sign-form", handler as EventListener);
    return () => window.removeEventListener("wcgtx-sign-form", handler as EventListener);
  }, []);

  // Drag-and-drop file open (works anywhere on the window)
  useEffect(() => {
    const onDragOver = (e: DragEvent) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.items).some((it) => it.kind === "file")) {
        e.preventDefault();
        setDragOver(true);
      }
    };
    const onDragLeave = (e: DragEvent) => {
      if ((e.relatedTarget as Node | null) === null) setDragOver(false);
    };
    const onDrop = async (e: DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      if (!e.dataTransfer) return;
      const files = Array.from(e.dataTransfer.files).filter((f) => f.type === "application/pdf");
      if (files.length === 0) {
        toast.push("error", "Drop a PDF file to open.");
        return;
      }
      await loadFiles(files);
    };
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, []);

  const loadFiles = async (files: File[] | FileList) => {
    setBusy("Opening document…");
    try {
      for (const file of Array.from(files)) {
        const buf = new Uint8Array(await file.arrayBuffer());
        // Just try to open the PDF. pdf.js raises PasswordException only for
        // genuinely encrypted documents — the previous naive byte-scan for
        // "/Encrypt" was giving false positives on plain PDFs that happened
        // to contain that literal string somewhere in their object streams.
        try {
          const doc = await pdfjsLib.getDocument({ data: buf.slice() }).promise;
          addTab({
            id: uuid(), name: file.name, bytes: buf, pageCount: doc.numPages,
          });
          pushHistory("Open document");
        } catch (err: any) {
          if (err?.name !== "PasswordException") throw err;

          // Many signed / "secured" PDFs trip pdf.js's PasswordException even
          // though they open with an empty password (the publisher set an
          // owner password to lock down permissions but left the user
          // password blank). Try the server-side unlock with an empty
          // password as an automatic fallback — only prompt the user if
          // that also fails.
          try {
            const res = await fetch(`/api/unlock?password=${encodeURIComponent("")}`, {
              method: "POST",
              body: buf,
              headers: { "Content-Type": "application/pdf" },
            });
            if (res.ok) {
              const decrypted = new Uint8Array(await res.arrayBuffer());
              const doc = await pdfjsLib.getDocument({ data: decrypted.slice() }).promise;
              addTab({
                id: uuid(),
                name: file.name,
                bytes: decrypted,
                pageCount: doc.numPages,
              });
              pushHistory("Open document");
              continue;
            }
          } catch {
            /* fall through to user-password prompt */
          }
          setUnlockState({ bytes: buf, name: file.name });
        }
      }
      toast.push("success", `Opened ${Array.from(files).length} document${files.length > 1 ? "s" : ""}.`);
    } catch (e) {
      toast.push("error", "Could not open file: " + (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const handleExport = async () => {
    if (!activeTab) return;
    setBusy("Exporting…");
    try {
      const bytes = await bakeAnnotationsAndExport(activeTab);
      download(bytes, activeTab.name.replace(/\.pdf$/i, "") + "-edited.pdf", "application/pdf");
      toast.push("success", "Exported edited PDF.");
    } catch (e) {
      toast.push("error", "Export failed: " + (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const handleMerge = async (ids: string[]) => {
    setBusy("Merging…");
    try {
      const buffers: Uint8Array[] = [];
      for (const id of ids) {
        const t = tabs.find((x) => x.id === id);
        if (!t) continue;
        const out = await bakeAnnotationsAndExport(t);
        buffers.push(out);
      }
      const merged = await mergePdfs(buffers);
      setMergeOpen(false);
      download(merged, "WCGTX-merged.pdf", "application/pdf");
      const doc = await pdfjsLib.getDocument({ data: merged.slice() }).promise;
      addTab({ id: uuid(), name: "WCGTX-merged.pdf", bytes: merged, pageCount: doc.numPages });
      pushHistory("Merge");
      toast.push("success", "Merged successfully.");
    } catch (e) {
      toast.push("error", "Merge failed: " + (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const handleSplit = async (ranges: { from: number; to: number }[]) => {
    if (!activeTab) return;
    setBusy("Splitting…");
    try {
      const baked = await bakeAnnotationsAndExport(activeTab);
      const parts = await splitPdf(baked, ranges);
      parts.forEach((p, i) => {
        download(p, `${activeTab.name.replace(/\.pdf$/i, "")}-part-${i + 1}.pdf`, "application/pdf");
      });
      setSplitOpen(false);
      toast.push("success", `Created ${parts.length} parts.`);
    } catch (e) {
      toast.push("error", "Split failed: " + (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const handleProtect = async (password: string) => {
    if (!activeTab) return;
    setBusy("Protecting…");
    try {
      const baked = await bakeAnnotationsAndExport(activeTab);
      const res = await fetch(`/api/protect?password=${encodeURIComponent(password)}`, {
        method: "POST",
        body: baked,
        headers: { "Content-Type": "application/pdf" },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `HTTP ${res.status}`);
      }
      const encrypted = new Uint8Array(await res.arrayBuffer());
      const baseName = activeTab.name.replace(/\.pdf$/i, "");
      download(encrypted, `${baseName}-protected.pdf`, "application/pdf");
      setProtectOpen(false);
      toast.push("success", "Saved password-protected PDF.");
    } catch (e) {
      toast.push("error", "Protect failed: " + (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const handleUnlockSubmit = async (password: string) => {
    if (!unlockState) return;
    setBusy("Unlocking document…");
    try {
      const res = await fetch(`/api/unlock?password=${encodeURIComponent(password)}`, {
        method: "POST",
        body: unlockState.bytes,
        headers: { "Content-Type": "application/pdf" },
      });
      if (res.status === 401) {
        setUnlockState((s) => (s ? { ...s, error: "Incorrect password. Try again." } : s));
        return;
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `HTTP ${res.status}`);
      }
      const decrypted = new Uint8Array(await res.arrayBuffer());
      const doc = await pdfjsLib.getDocument({ data: decrypted.slice() }).promise;
      addTab({
        id: uuid(),
        name: unlockState.name,
        bytes: decrypted,
        pageCount: doc.numPages,
      });
      pushHistory("Open document");
      setUnlockState(null);
      toast.push("success", `Unlocked "${unlockState.name}".`);
    } catch (e) {
      setUnlockState((s) => (s ? { ...s, error: (e as Error).message } : s));
    } finally {
      setBusy(null);
    }
  };

  const handleCompress = async () => {
    if (!activeTab) return;
    setBusy("Compressing…");
    try {
      const baked = await bakeAnnotationsAndExport(activeTab);
      const before = baked.length;
      const compressed = await compressPdf(baked);
      const after = compressed.length;
      download(compressed, activeTab.name.replace(/\.pdf$/i, "") + "-compressed.pdf", "application/pdf");
      const pct = Math.max(0, Math.round((1 - after / before) * 100));
      toast.push("success", `Compressed (${pct}% smaller).`);
    } catch (e) {
      toast.push("error", "Compress failed: " + (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const onSignaturePicked = (src: string) => {
    if (signFormFieldName) {
      setFormValue(signFormFieldName, src);
      pushHistory("Sign form field");
      toast.push("success", "Signed.");
      setSignFormFieldName(null);
      return;
    }
    setPendingPlacement({ kind: "signature", src, mime: "image/png", label: "Click anywhere on a page to place your signature." });
    document.body.style.cursor = "crosshair";
  };

  const onImagePicked = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const src = reader.result as string;
      const mime = file.type.includes("png") ? "image/png" : "image/jpeg";
      setPendingPlacement({ kind: "image", src, mime, label: "Click anywhere on a page to place the image." });
      document.body.style.cursor = "crosshair";
    };
    reader.readAsDataURL(file);
  };

  const onAddFormField = (type: "text" | "checkbox" | "signature" | "date") => {
    if (!activeTab) return;
    // text fields aren't exposed in the toolbar anymore; if called, fall back to checkbox.
    const fieldType = (type === "text" ? "checkbox" : type) as "checkbox" | "signature" | "date";
    const labels: Record<typeof fieldType, string> = {
      checkbox: "Click anywhere on a page to place the checkbox.",
      signature: "Click anywhere on a page to place the signature field.",
      date: "Click anywhere on a page to place the date field.",
    };
    setPendingPlacement({ kind: "form", fieldType, label: labels[fieldType] });
    document.body.style.cursor = "crosshair";
  };

  const onDetectFormFields = async () => {
    if (!activeTab) return;
    setBusy("Detecting form fields…");
    try {
      // Combine: AcroForm widget detection + visual label heuristic (signature/date).
      const [widgetFields, visualFields] = await Promise.all([
        detectFormFields(activeTab.bytes, pdfjsLib),
        detectVisualFormFields(activeTab.bytes, pdfjsLib),
      ]);

      // Deduplicate visually-detected fields that overlap with already-detected widgets.
      const merged: DetectedField[] = [...widgetFields];
      const overlaps = (a: DetectedField, b: DetectedField) => {
        if (a.pageIndex !== b.pageIndex) return false;
        const ax2 = a.x + a.width, ay2 = a.y + a.height;
        const bx2 = b.x + b.width, by2 = b.y + b.height;
        return !(ax2 < b.x || bx2 < a.x || ay2 < b.y || by2 < a.y);
      };
      for (const v of visualFields) {
        if (!merged.some((m) => overlaps(m, v))) merged.push(v);
      }

      setDetectedFields(merged);
      setFormFieldsOpen(true);

      if (merged.length === 0) {
        toast.push("info", "No signature, date, or fillable fields found.");
        return;
      }

      // Auto-place form annotations at detected positions, skipping duplicates.
      let placed = 0;
      for (const f of merged) {
        activeTab.pageOrder.forEach((origIdx, displayIdx) => {
          if (origIdx !== f.pageIndex) return;
          const exists = activeTab.annotations.some(
            (a) =>
              a.kind === "form" &&
              (a as FormFieldAnnotation).name === f.name &&
              a.pageIndex === displayIdx
          );
          if (exists) return;
          const fieldType: FormFieldAnnotation["fieldType"] =
            f.type === "checkbox" || f.type === "signature" || f.type === "date"
              ? f.type
              : "text";
          const ann: FormFieldAnnotation = {
            id: uuid(),
            kind: "form",
            pageIndex: displayIdx,
            fieldType,
            name: f.name,
            x: f.x,
            y: f.y,
            width: Math.max(12, f.width),
            height: Math.max(12, f.height),
          };
          addAnnotation(ann);
          placed++;
        });
      }
      if (placed > 0) {
        pushHistory("Detect form fields");
        const sigCount = merged.filter((f) => f.type === "signature").length;
        const dateCount = merged.filter((f) => f.type === "date").length;
        const summary = [
          sigCount && `${sigCount} signature`,
          dateCount && `${dateCount} date`,
          (merged.length - sigCount - dateCount) && `${merged.length - sigCount - dateCount} other`,
        ].filter(Boolean).join(", ");
        toast.push("success", `Detected ${summary} field${merged.length > 1 ? "s" : ""}.`);
      } else {
        toast.push("info", `Found ${merged.length} field${merged.length > 1 ? "s" : ""} (already placed).`);
      }
    } catch (e) {
      toast.push("error", "Detection failed: " + (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={`h-screen flex flex-col bg-slate-100 ${fullscreen ? "fixed inset-0 z-50" : ""}`}>
      <header
        className="bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 py-2.5 flex items-center gap-3 sticky top-0 z-30"
        style={{ boxShadow: "0 1px 3px rgba(15,23,42,0.04), 0 1px 2px rgba(15,23,42,0.02)" }}
      >
        <div className="flex items-center gap-3">
          <BrandLogo variant="full" size={40} />
          <div className="hidden md:flex flex-col leading-tight border-l border-slate-200 pl-3">
            <span className="font-semibold tracking-tight text-slate-900 text-sm">
              <span className="brand-text">PDF Master</span>
            </span>
            <span className="text-[10px] uppercase tracking-wider text-slate-400">Organization Edition</span>
          </div>
        </div>

        <div className="flex-1 flex items-end overflow-x-auto scrollbar">
          {tabs.map((t) => (
            <div
              key={t.id}
              className={`tab ${t.id === activeTab?.id ? "active" : ""}`}
              onClick={() => setActiveTab(t.id)}
              title={t.name}
            >
              <FileText size={14} />
              <span className="truncate">{t.name}</span>
              <button
                className="text-slate-400 hover:text-slate-700"
                onClick={(e) => { e.stopPropagation(); closeTab(t.id); }}
              ><X size={14} /></button>
            </div>
          ))}
        </div>

        <button className="btn-secondary" onClick={onDetectFormFields} disabled={!activeTab} title="Detect form fields in this PDF">
          <FileSearch size={14} /> Detect Fields
        </button>
      </header>

      <Toolbar
        onUploadClick={() => fileInputRef.current?.click()}
        onImageClick={() => imageInputRef.current?.click()}
        onMergeClick={() => setMergeOpen(true)}
        onSplitClick={() => setSplitOpen(true)}
        onCompressClick={handleCompress}
        onExportClick={handleExport}
        onProtectClick={() => setProtectOpen(true)}
        onAddFormFieldClick={onAddFormField}
      />

      <div className="flex-1 flex overflow-hidden relative">
        {showThumbnails && activeTab && (
          <Thumbnails
            pdfDoc={pdfDocCache}
            currentPage={currentPage}
            onJumpTo={(i) => {
              setCurrentPage(i);
              const el = document.querySelector(`[data-page-container="${i}"]`) as HTMLElement | null;
              el?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          />
        )}
        <Viewer
          onCurrentPageChange={setCurrentPage}
          onPickFiles={(files) => loadFiles(files)}
        />

        {dragOver && (
          <div className="absolute inset-0 z-40 bg-blue-600/10 border-4 border-dashed border-blue-500 flex items-center justify-center pointer-events-none">
            <div className="bg-white rounded-xl px-6 py-4 shadow-xl text-blue-700 font-semibold">
              Drop PDF to open
            </div>
          </div>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="application/pdf"
        className="hidden"
        onChange={(e) => { if (e.target.files) loadFiles(e.target.files); e.currentTarget.value = ""; }}
      />
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImagePicked(f);
          e.currentTarget.value = "";
        }}
      />

      <SignatureModal open={signatureOpen}
                      onClose={() => { setSignatureOpen(false); setSignFormFieldName(null); }}
                      onPick={onSignaturePicked} />
      <PasswordModal
        open={protectOpen}
        mode="set"
        onCancel={() => setProtectOpen(false)}
        onConfirm={handleProtect}
      />
      <PasswordModal
        open={!!unlockState}
        mode="unlock"
        fileName={unlockState?.name}
        errorMessage={unlockState?.error}
        onCancel={() => setUnlockState(null)}
        onConfirm={handleUnlockSubmit}
      />
      <MergeModal open={mergeOpen} onClose={() => setMergeOpen(false)}
                  tabs={tabs.map((t) => ({ id: t.id, name: t.name }))}
                  onMerge={handleMerge} />
      <SplitModal open={splitOpen} onClose={() => setSplitOpen(false)}
                  pageCount={activeTab?.pageOrder.length || 0}
                  onSplit={handleSplit} />

      <Modal open={formFieldsOpen} onClose={() => setFormFieldsOpen(false)} title="Detected Form Fields">
        {detectedFields.length === 0 ? (
          <div className="text-sm text-slate-600 space-y-2">
            <p><strong>No fillable form fields found in this PDF.</strong></p>
            <p>This PDF doesn't have an AcroForm widget layer (most scanned/static PDFs don't).</p>
            <p>Use the toolbar buttons <strong>Field</strong>, <strong>Checkbox</strong>, and <strong>Sign</strong> to add fillable areas anywhere on the page.</p>
          </div>
        ) : (
          <>
            <p className="text-sm text-slate-600 mb-3">
              Found <strong>{detectedFields.length}</strong> form field{detectedFields.length === 1 ? "" : "s"}.
              They've been placed on the matching pages and are ready to fill.
            </p>
            <ul className="space-y-1 text-sm max-h-72 overflow-auto scrollbar">
              {detectedFields.map((f, i) => (
                <li key={i} className="flex justify-between items-center gap-3 border-b border-slate-200 py-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">p{f.pageIndex + 1}</span>
                    <span className="font-mono text-slate-900 truncate">{f.name}</span>
                  </div>
                  <span className="text-xs text-white px-2 py-0.5 rounded brand-bg uppercase tracking-wide">{f.type}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Modal>

      {pendingPlacement && (
        <StatusBanner
          message={pendingPlacement.label + "  (Esc to cancel)"}
          onCancel={() => { setPendingPlacement(null); document.body.style.cursor = "default"; }}
        />
      )}

      {busy && (
        <div className="fixed bottom-6 left-6 z-50 px-3 py-2 rounded-full bg-slate-900/90 text-white text-sm shadow-lg flex items-center gap-2">
          <span className="w-3 h-3 rounded-full border-2 border-white border-t-transparent animate-spin" />
          {busy}
        </div>
      )}
    </div>
  );
}
