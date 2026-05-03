"use client";

import { create } from "zustand";
import { v4 as uuid } from "uuid";
import type {
  Annotation,
  PdfDocumentTab,
  ToolMode,
  HistoryEntry,
  TextEdit,
} from "./types";

interface State {
  tabs: PdfDocumentTab[];
  activeTabId: string | null;

  zoom: number;
  rotation: number;        // applied to all pages of active tab (0/90/180/270)
  fullscreen: boolean;
  showThumbnails: boolean;

  tool: ToolMode;
  toolColor: string;
  toolStroke: number;
  toolFontSize: number;
  toolFontFamily: string;
  toolBold: boolean;
  toolItalic: boolean;
  toolOpacity: number;

  selectedAnnotationId: string | null;

  // signatures saved across session
  savedSignatures: { id: string; src: string }[];

  // actions
  addTab: (tab: Omit<PdfDocumentTab, "history" | "historyIndex" | "annotations" | "pageOrder" | "formValues" | "textEdits"> & Partial<PdfDocumentTab>) => void;
  closeTab: (id: string) => void;
  setActiveTab: (id: string) => void;
  renameTab: (id: string, name: string) => void;

  setZoom: (z: number) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  rotateClockwise: () => void;
  toggleFullscreen: () => void;
  toggleThumbnails: () => void;

  setTool: (t: ToolMode) => void;
  setToolColor: (c: string) => void;
  setToolStroke: (n: number) => void;
  setToolFontSize: (n: number) => void;
  setToolFontFamily: (f: string) => void;
  setToolBold: (b: boolean) => void;
  setToolItalic: (i: boolean) => void;
  setToolOpacity: (n: number) => void;
  /** Sync the active drawing/text settings from an annotation or external source. */
  applyTextStyle: (style: { color?: string; fontSize?: number; fontFamily?: string; bold?: boolean; italic?: boolean }) => void;

  selectAnnotation: (id: string | null) => void;

  addAnnotation: (a: Annotation) => void;
  updateAnnotation: (id: string, patch: Partial<Annotation>) => void;
  deleteAnnotation: (id: string) => void;

  reorderPages: (newOrder: number[]) => void;
  removePage: (pageIndex: number) => void;
  duplicatePage: (pageIndex: number) => void;

  setFormValue: (name: string, value: string | boolean) => void;

  upsertTextEdit: (edit: TextEdit) => void;
  removeTextEdit: (id: string) => void;

  saveSignature: (src: string) => string;
  deleteSignature: (id: string) => void;

  pushHistory: (label: string) => void;
  undo: () => void;
  redo: () => void;
}

const updateActive = (
  state: State,
  fn: (tab: PdfDocumentTab) => PdfDocumentTab
): Partial<State> => {
  if (!state.activeTabId) return {};
  return {
    tabs: state.tabs.map((t) => (t.id === state.activeTabId ? fn(t) : t)),
  };
};

export const useStore = create<State>((set, get) => ({
  tabs: [],
  activeTabId: null,

  zoom: 1.25,
  rotation: 0,
  fullscreen: false,
  showThumbnails: true,

  tool: "select",
  toolColor: "#0f172a",
  toolStroke: 2,
  toolFontSize: 16,
  toolFontFamily: "Helvetica",
  toolBold: false,
  toolItalic: false,
  toolOpacity: 1,

  selectedAnnotationId: null,
  savedSignatures: [],

  addTab: (tab) =>
    set((state) => {
      const id = tab.id ?? uuid();
      const newTab: PdfDocumentTab = {
        id,
        name: tab.name,
        bytes: tab.bytes,
        pageCount: tab.pageCount,
        pageOrder: tab.pageOrder ?? Array.from({ length: tab.pageCount }, (_, i) => i),
        annotations: tab.annotations ?? [],
        textEdits: tab.textEdits ?? [],
        formValues: tab.formValues ?? {},
        history: [],
        historyIndex: -1,
      };
      return { tabs: [...state.tabs, newTab], activeTabId: id };
    }),

  closeTab: (id) =>
    set((state) => {
      const tabs = state.tabs.filter((t) => t.id !== id);
      const activeTabId =
        state.activeTabId === id ? (tabs[0]?.id ?? null) : state.activeTabId;
      return { tabs, activeTabId };
    }),

  setActiveTab: (id) => set({ activeTabId: id, selectedAnnotationId: null }),

  renameTab: (id, name) =>
    set((state) => ({ tabs: state.tabs.map((t) => (t.id === id ? { ...t, name } : t)) })),

  setZoom: (z) => set({ zoom: Math.max(0.25, Math.min(5, z)) }),
  zoomIn: () => set((s) => ({ zoom: Math.min(5, +(s.zoom + 0.1).toFixed(2)) })),
  zoomOut: () => set((s) => ({ zoom: Math.max(0.25, +(s.zoom - 0.1).toFixed(2)) })),
  rotateClockwise: () => set((s) => ({ rotation: (s.rotation + 90) % 360 })),
  toggleFullscreen: () => set((s) => ({ fullscreen: !s.fullscreen })),
  toggleThumbnails: () => set((s) => ({ showThumbnails: !s.showThumbnails })),

  setTool: (t) => set({ tool: t, selectedAnnotationId: null }),
  setToolColor: (c) => set({ toolColor: c }),
  setToolStroke: (n) => set({ toolStroke: n }),
  setToolFontSize: (n) => set({ toolFontSize: n }),
  setToolFontFamily: (f) => set({ toolFontFamily: f }),
  setToolBold: (b) => set({ toolBold: b }),
  setToolItalic: (i) => set({ toolItalic: i }),
  setToolOpacity: (n) => set({ toolOpacity: n }),
  applyTextStyle: (style) =>
    set((s) => ({
      toolColor: style.color ?? s.toolColor,
      toolFontSize: style.fontSize ?? s.toolFontSize,
      toolFontFamily: style.fontFamily ?? s.toolFontFamily,
      toolBold: style.bold ?? s.toolBold,
      toolItalic: style.italic ?? s.toolItalic,
    })),

  selectAnnotation: (id) => set({ selectedAnnotationId: id }),

  addAnnotation: (a) =>
    set((state) => updateActive(state, (t) => ({ ...t, annotations: [...t.annotations, a] }))),

  updateAnnotation: (id, patch) =>
    set((state) =>
      updateActive(state, (t) => ({
        ...t,
        annotations: t.annotations.map((a) => (a.id === id ? ({ ...a, ...patch } as Annotation) : a)),
      }))
    ),

  deleteAnnotation: (id) =>
    set((state) => ({
      ...updateActive(state, (t) => ({ ...t, annotations: t.annotations.filter((a) => a.id !== id) })),
      selectedAnnotationId: state.selectedAnnotationId === id ? null : state.selectedAnnotationId,
    })),

  reorderPages: (newOrder) =>
    set((state) => updateActive(state, (t) => ({ ...t, pageOrder: newOrder }))),

  removePage: (pageIndex) =>
    set((state) =>
      updateActive(state, (t) => ({
        ...t,
        pageOrder: t.pageOrder.filter((_, i) => i !== pageIndex),
        annotations: t.annotations
          .filter((a) => a.pageIndex !== pageIndex)
          .map((a) => (a.pageIndex > pageIndex ? { ...a, pageIndex: a.pageIndex - 1 } : a)),
      }))
    ),

  duplicatePage: (pageIndex) =>
    set((state) =>
      updateActive(state, (t) => {
        const order = [...t.pageOrder];
        order.splice(pageIndex + 1, 0, t.pageOrder[pageIndex]);
        return { ...t, pageOrder: order };
      })
    ),

  setFormValue: (name, value) =>
    set((state) =>
      updateActive(state, (t) => ({ ...t, formValues: { ...t.formValues, [name]: value } }))
    ),

  upsertTextEdit: (edit) =>
    set((state) =>
      updateActive(state, (t) => {
        const existing = t.textEdits.findIndex((e) => e.id === edit.id);
        const next = [...t.textEdits];
        if (existing >= 0) next[existing] = edit;
        else next.push(edit);
        return { ...t, textEdits: next };
      })
    ),

  removeTextEdit: (id) =>
    set((state) =>
      updateActive(state, (t) => ({ ...t, textEdits: t.textEdits.filter((e) => e.id !== id) }))
    ),

  saveSignature: (src) => {
    const id = uuid();
    set((s) => ({ savedSignatures: [...s.savedSignatures, { id, src }] }));
    return id;
  },

  deleteSignature: (id) =>
    set((s) => ({ savedSignatures: s.savedSignatures.filter((x) => x.id !== id) })),

  pushHistory: (label) =>
    set((state) =>
      updateActive(state, (t) => {
        const entry: HistoryEntry = {
          label,
          annotations: t.annotations.map((a) => ({ ...a })),
          pageOrder: [...t.pageOrder],
          textEdits: t.textEdits.map((e) => ({ ...e })),
          formValues: { ...t.formValues },
        };
        const history = t.history.slice(0, t.historyIndex + 1);
        history.push(entry);
        // cap history at 50
        const trimmed = history.slice(-50);
        return { ...t, history: trimmed, historyIndex: trimmed.length - 1 };
      })
    ),

  undo: () =>
    set((state) =>
      updateActive(state, (t) => {
        if (t.historyIndex <= 0) return t;
        const idx = t.historyIndex - 1;
        const entry = t.history[idx];
        return {
          ...t,
          historyIndex: idx,
          annotations: entry.annotations.map((a) => ({ ...a })),
          pageOrder: [...entry.pageOrder],
          textEdits: entry.textEdits.map((e) => ({ ...e })),
          formValues: { ...entry.formValues },
        };
      })
    ),

  redo: () =>
    set((state) =>
      updateActive(state, (t) => {
        if (t.historyIndex >= t.history.length - 1) return t;
        const idx = t.historyIndex + 1;
        const entry = t.history[idx];
        return {
          ...t,
          historyIndex: idx,
          annotations: entry.annotations.map((a) => ({ ...a })),
          pageOrder: [...entry.pageOrder],
          textEdits: entry.textEdits.map((e) => ({ ...e })),
          formValues: { ...entry.formValues },
        };
      })
    ),
}));

export const getActiveTab = (s: State): PdfDocumentTab | null =>
  s.tabs.find((t) => t.id === s.activeTabId) ?? null;
