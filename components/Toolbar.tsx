"use client";

import React from "react";
import {
  MousePointer, Type, Highlighter, Pen, ImagePlus,
  Square, Circle, ZoomIn, ZoomOut, RotateCw, Undo2, Redo2, Maximize2,
  Sidebar, Download, FileText, FilePlus, Combine, Scissors,
  Underline, Strikethrough, Check, XCircle, Signature, CalendarDays,
  Bold, Italic, CheckSquare, Lock,
} from "lucide-react";
import clsx from "clsx";
import { useStore, getActiveTab } from "@/lib/store";
import type { ToolMode, TextAnnotation } from "@/lib/types";

/**
 * Wrap the current Selection range in a span carrying an inline style. Used
 * for per-character formatting that document.execCommand can't do directly
 * (e.g. exact pixel font-size).
 */
function wrapSelectionWithStyle(styleText: string): void {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return;
  const range = sel.getRangeAt(0);
  if (range.collapsed) return;
  const span = document.createElement("span");
  span.setAttribute("style", styleText);
  try {
    span.appendChild(range.extractContents());
    range.insertNode(span);
    // Keep the new span selected so the user can see the result.
    range.selectNodeContents(span);
    sel.removeAllRanges();
    sel.addRange(range);
  } catch {
    /* noop — wrapping can fail if the selection crosses element boundaries */
  }
}

interface Props {
  onUploadClick: () => void;
  onImageClick: () => void;
  onMergeClick: () => void;
  onSplitClick: () => void;
  onCompressClick: () => void;
  onExportClick: () => void;
  onProtectClick: () => void;
  onAddFormFieldClick: (type: "text" | "checkbox" | "signature" | "date") => void;
}

export default function Toolbar(props: Props) {
  const tool = useStore((s) => s.tool);
  const setTool = useStore((s) => s.setTool);
  const color = useStore((s) => s.toolColor);
  const setColor = useStore((s) => s.setToolColor);
  const stroke = useStore((s) => s.toolStroke);
  const setStroke = useStore((s) => s.setToolStroke);
  const fontSize = useStore((s) => s.toolFontSize);
  const setFontSize = useStore((s) => s.setToolFontSize);
  const fontFamily = useStore((s) => s.toolFontFamily);
  const setFontFamily = useStore((s) => s.setToolFontFamily);
  const bold = useStore((s) => s.toolBold);
  const setBold = useStore((s) => s.setToolBold);
  const italic = useStore((s) => s.toolItalic);
  const setItalic = useStore((s) => s.setToolItalic);
  const opacity = useStore((s) => s.toolOpacity);
  const setOpacity = useStore((s) => s.setToolOpacity);
  const zoom = useStore((s) => s.zoom);
  const zoomIn = useStore((s) => s.zoomIn);
  const zoomOut = useStore((s) => s.zoomOut);
  const setZoom = useStore((s) => s.setZoom);
  const rotate = useStore((s) => s.rotateClockwise);
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const tabs = useStore((s) => s.tabs);
  const activeTab = useStore(getActiveTab);
  const selectedId = useStore((s) => s.selectedAnnotationId);
  const updateAnnotation = useStore((s) => s.updateAnnotation);
  const pushHistory = useStore((s) => s.pushHistory);
  const toggleFs = useStore((s) => s.toggleFullscreen);
  const toggleSb = useStore((s) => s.toggleThumbnails);

  // The currently selected text annotation, if any. Style controls (bold,
  // italic, color, font, size) apply directly to this annotation while it's
  // selected — so users see an immediate change instead of "the next text I
  // create will be bold."
  const selectedTextAnn: TextAnnotation | null = (() => {
    if (!activeTab || !selectedId) return null;
    const a = activeTab.annotations.find((x) => x.id === selectedId);
    return a && a.kind === "text" ? (a as TextAnnotation) : null;
  })();

  const upsertTextEdit = useStore((s) => s.upsertTextEdit);

  /** Apply a style patch: persist to the toolbar, and push it onto the
   *  selected text annotation OR the currently focused PDF-text span. */
  const applyStyle = (patch: Partial<TextAnnotation>) => {
    if (patch.color !== undefined) setColor(patch.color);
    if (patch.fontSize !== undefined) setFontSize(patch.fontSize);
    if (patch.fontFamily !== undefined) setFontFamily(patch.fontFamily);
    if (patch.bold !== undefined) setBold(patch.bold);
    if (patch.italic !== undefined) setItalic(patch.italic);

    if (selectedTextAnn) {
      updateAnnotation(selectedTextAnn.id, patch);
      pushHistory("Style change");
      return;
    }

    // If user is currently editing an existing PDF text span (TextLayer),
    // promote it to a saved edit (or update its existing edit) with the new style.
    const focused = document.activeElement as HTMLElement | null;
    if (focused?.matches?.("[data-text-edit]") && activeTab) {
      const itemKey = focused.getAttribute("data-text-edit-key") || "";
      const pageStr = focused.getAttribute("data-text-edit-page") || "";
      const orig = focused.getAttribute("data-text-edit-original") || "";
      if (itemKey && pageStr) {
        const pageIdx = Number(pageStr);
        const r = focused.getBoundingClientRect();
        // The TextLayer span's left/top positions are pre-multiplied by zoom;
        // for the saved edit we need PDF-space (zoom=1) coords. Read from the
        // dataset which we already capture during render.
        const x = Number(focused.getAttribute("data-text-edit-x") || "0");
        const y = Number(focused.getAttribute("data-text-edit-y") || "0");
        const w = Number(focused.getAttribute("data-text-edit-w") || `${r.width}`);
        const h = Number(focused.getAttribute("data-text-edit-h") || `${r.height}`);
        const fs = Number(focused.getAttribute("data-text-edit-fs") || "12");
        const fname = focused.getAttribute("data-text-edit-fontname") || "";
        const ffamily = focused.getAttribute("data-text-edit-fontfamily") || "Helvetica";
        const existingId = `${activeTab.id}:${itemKey}`;
        const tabState = useStore.getState();
        const existingEdit = activeTab.textEdits.find((e) => e.id === existingId);
        const newText = focused.innerText || existingEdit?.newText || orig;
        upsertTextEdit({
          id: existingId,
          originalPageIndex: pageIdx,
          itemKey,
          originalText: orig,
          newText,
          x, y, width: w, height: h,
          fontSize: fs,
          fontName: fname,
          fontFamily: ffamily,
          bold: patch.bold ?? existingEdit?.bold,
          italic: patch.italic ?? existingEdit?.italic,
          color: patch.color ?? existingEdit?.color ?? "#000000",
        });
        // Apply visual change immediately to the focused span so the user sees it.
        if (patch.bold !== undefined) focused.style.fontWeight = patch.bold ? "bold" : "normal";
        if (patch.italic !== undefined) focused.style.fontStyle = patch.italic ? "italic" : "normal";
        if (patch.color !== undefined) focused.style.color = patch.color;
        if (patch.fontFamily !== undefined) focused.style.fontFamily = `${patch.fontFamily}, Arial, sans-serif`;
        pushHistory("Style change");
      }
    }
  };

  // Toolbar buttons that affect a focused contentEditable (bold/italic)
  // need to NOT steal focus, otherwise the user gets kicked out of edit mode.
  const swallowFocus = (e: React.MouseEvent) => e.preventDefault();

  /** Apply per-character formatting to the current selection inside the focused
   *  contentEditable, falling back to whole-annotation toggle if there's no
   *  active edit context. */
  const handleInlineToggle = (cmd: "bold" | "italic") => {
    const ce = document.activeElement as HTMLElement | null;
    if (ce && ce.isContentEditable) {
      // execCommand applies the format to the current selection. With a
      // collapsed cursor it toggles the format on for subsequent typing.
      document.execCommand(cmd);
      // Trigger an input event so the parent contentEditable's React handler
      // can persist innerHTML if it's listening.
      ce.dispatchEvent(new InputEvent("input", { bubbles: true }));
      // Mirror the toggle state into the toolbar UI.
      if (cmd === "bold") setBold(document.queryCommandState("bold"));
      else setItalic(document.queryCommandState("italic"));
      return;
    }
    if (cmd === "bold") applyStyle({ bold: !(selectedTextAnn?.bold ?? bold) });
    else applyStyle({ italic: !(selectedTextAnn?.italic ?? italic) });
  };

  /** Apply a color/font/family change to either the selection inside a focused
   *  contentEditable (per-character) or the selected annotation. */
  const handleInlineStyle = (patch: Partial<TextAnnotation>) => {
    const ce = document.activeElement as HTMLElement | null;
    if (ce && ce.isContentEditable) {
      if (patch.color !== undefined) {
        document.execCommand("foreColor", false, patch.color);
      }
      if (patch.fontFamily !== undefined) {
        document.execCommand("fontName", false, patch.fontFamily);
      }
      if (patch.fontSize !== undefined) {
        // execCommand fontSize accepts 1..7 only; we wrap selection in a span
        // with the exact pixel size instead.
        wrapSelectionWithStyle(`font-size: ${patch.fontSize}px`);
      }
      ce.dispatchEvent(new InputEvent("input", { bubbles: true }));
      // Reflect the change in the toolbar state.
      if (patch.color !== undefined) setColor(patch.color);
      if (patch.fontSize !== undefined) setFontSize(patch.fontSize);
      if (patch.fontFamily !== undefined) setFontFamily(patch.fontFamily);
      return;
    }
    applyStyle(patch);
  };

  const ToolBtn = ({ id, icon, label }: { id: ToolMode; icon: React.ReactNode; label: string }) => (
    <button title={label} className={clsx("tool-btn", tool === id && "active")} onClick={() => setTool(id)}>
      {icon}<span className="hidden xl:inline">{label}</span>
    </button>
  );

  return (
    <div className="bg-white border-b border-slate-200 px-2 py-2 flex flex-wrap items-center gap-2">
      <button className="btn" onClick={props.onUploadClick}>
        <FilePlus size={16} /> Open
      </button>
      <button className="btn-secondary" onClick={props.onMergeClick} disabled={tabs.length < 1}>
        <Combine size={16} /> Merge
      </button>
      <button className="btn-secondary" onClick={props.onSplitClick} disabled={!activeTab}>
        <Scissors size={16} /> Split
      </button>
      <button className="btn-secondary" onClick={props.onCompressClick} disabled={!activeTab}>
        <FileText size={16} /> Compress
      </button>
      <button className="btn-secondary" onClick={props.onProtectClick} disabled={!activeTab}>
        <Lock size={16} /> Protect
      </button>
      <button className="btn-secondary" onClick={props.onExportClick} disabled={!activeTab}>
        <Download size={16} /> Download
      </button>

      <div className="w-px h-6 bg-slate-300 mx-1" />

      <ToolBtn id="select" icon={<MousePointer size={16} />} label="Select" />
      <ToolBtn id="text" icon={<Type size={16} />} label="Text" />
      <ToolBtn id="highlight" icon={<Highlighter size={16} />} label="Highlight" />
      <ToolBtn id="underline" icon={<Underline size={16} />} label="Underline" />
      <ToolBtn id="strikethrough" icon={<Strikethrough size={16} />} label="Strike" />
      <ToolBtn id="draw" icon={<Pen size={16} />} label="Draw" />
      <ToolBtn id="rectangle" icon={<Square size={16} />} label="Rect" />
      <ToolBtn id="ellipse" icon={<Circle size={16} />} label="Ellipse" />
      <ToolBtn id="checkmark" icon={<Check size={16} />} label="Check" />
      <ToolBtn id="xmark" icon={<XCircle size={16} />} label="Cross" />
      <button className="tool-btn" onClick={props.onImageClick} title="Insert image">
        <ImagePlus size={16} /><span className="hidden xl:inline">Image</span>
      </button>

      <div className="w-px h-6 bg-slate-300 mx-1" />

      <button className="tool-btn" onClick={() => props.onAddFormFieldClick("checkbox")} title="Add fillable checkbox">
        <CheckSquare size={16} /><span className="hidden xl:inline">Checkbox</span>
      </button>
      <button className="tool-btn" onClick={() => props.onAddFormFieldClick("signature")} title="Add signature field">
        <Signature size={16} /><span className="hidden xl:inline">Sign</span>
      </button>
      <button className="tool-btn" onClick={() => props.onAddFormFieldClick("date")} title="Add date field (click to fill with today)">
        <CalendarDays size={16} /><span className="hidden xl:inline">Date</span>
      </button>

      <div className="w-px h-6 bg-slate-300 mx-1" />

      <label className="flex items-center gap-1 text-xs text-slate-600">
        Color
        <input type="color"
               value={selectedTextAnn?.color || color}
               onMouseDown={swallowFocus}
               onChange={(e) => handleInlineStyle({ color: e.target.value })}
               className="w-7 h-7 rounded bg-white border border-slate-300 cursor-pointer" />
      </label>
      <label className="flex items-center gap-1 text-xs text-slate-600">
        Size
        <input type="range" min={1} max={20} value={stroke} onChange={(e) => setStroke(Number(e.target.value))} />
        <span className="w-6 text-right">{stroke}</span>
      </label>
      <label className="flex items-center gap-1 text-xs text-slate-600">
        Font
        <select
          value={selectedTextAnn?.fontFamily || fontFamily}
          onMouseDown={swallowFocus}
          onChange={(e) => handleInlineStyle({ fontFamily: e.target.value })}
          className="input"
          style={{ fontFamily: selectedTextAnn?.fontFamily || fontFamily }}
          title="Font family (applies to selected characters when editing)"
        >
          <option value="Helvetica">Helvetica</option>
          <option value="Times New Roman">Times New Roman</option>
          <option value="Courier New">Courier</option>
          <option value="Georgia">Georgia</option>
          <option value="Arial">Arial</option>
          <option value="Verdana">Verdana</option>
          <option value="Trebuchet MS">Trebuchet</option>
        </select>
        <input type="number" min={6} max={96}
          value={selectedTextAnn?.fontSize || fontSize}
          onMouseDown={swallowFocus}
          onChange={(e) => handleInlineStyle({ fontSize: Number(e.target.value) })}
          className="input w-14" title="Font size (applies to selected characters when editing)" />
        <button
          className={clsx("tool-btn", (selectedTextAnn?.bold ?? bold) && "active")}
          onMouseDown={swallowFocus}
          onClick={() => handleInlineToggle("bold")}
          title="Bold (works on selected characters when editing)"
        ><Bold size={14} /></button>
        <button
          className={clsx("tool-btn", (selectedTextAnn?.italic ?? italic) && "active")}
          onMouseDown={swallowFocus}
          onClick={() => handleInlineToggle("italic")}
          title="Italic (works on selected characters when editing)"
        ><Italic size={14} /></button>
      </label>
      <label className="flex items-center gap-1 text-xs text-slate-600">
        Opacity
        <input type="range" min={0.1} max={1} step={0.05} value={opacity}
          onChange={(e) => setOpacity(Number(e.target.value))} />
      </label>

      <div className="ml-auto flex items-center gap-1">
        <button className="icon-btn" onClick={undo} title="Undo (Ctrl+Z)"><Undo2 size={16} /></button>
        <button className="icon-btn" onClick={redo} title="Redo (Ctrl+Y)"><Redo2 size={16} /></button>
        <div className="w-px h-6 bg-slate-300 mx-1" />
        <button className="icon-btn" onClick={zoomOut}><ZoomOut size={16} /></button>
        <select
          className="input"
          value={zoom}
          onChange={(e) => setZoom(Number(e.target.value))}
        >
          {[0.5, 0.75, 1, 1.25, 1.5, 2, 3].map((z) => (
            <option key={z} value={z}>{Math.round(z * 100)}%</option>
          ))}
        </select>
        <button className="icon-btn" onClick={zoomIn}><ZoomIn size={16} /></button>
        <button className="icon-btn" onClick={rotate} title="Rotate"><RotateCw size={16} /></button>
        <button className="icon-btn" onClick={toggleSb} title="Toggle thumbnails"><Sidebar size={16} /></button>
        <button className="icon-btn" onClick={toggleFs} title="Fullscreen"><Maximize2 size={16} /></button>
      </div>
    </div>
  );
}
