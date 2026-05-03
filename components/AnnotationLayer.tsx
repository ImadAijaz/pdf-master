"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { Rnd } from "react-rnd";
import { v4 as uuid } from "uuid";
import { X, MoveDiagonal } from "lucide-react";
import { useStore } from "@/lib/store";
import type {
  Annotation, DrawingAnnotation, ImageAnnotation, NoteAnnotation,
  RectAnnotation, MarkAnnotation, SignatureAnnotation, TextAnnotation, FormFieldAnnotation,
  HighlightAnnotation,
} from "@/lib/types";

interface Props {
  pageIndex: number;
  zoom: number;
  baseWidth: number;
  baseHeight: number;
}

export default function AnnotationLayer({ pageIndex, zoom, baseWidth, baseHeight }: Props) {
  const layerRef = useRef<HTMLDivElement>(null);
  const tool = useStore((s) => s.tool);
  const color = useStore((s) => s.toolColor);
  const stroke = useStore((s) => s.toolStroke);
  const fontSize = useStore((s) => s.toolFontSize);
  const opacity = useStore((s) => s.toolOpacity);
  const annotations = useStore((s) => {
    const t = s.tabs.find((x) => x.id === s.activeTabId);
    return (t?.annotations || []).filter((a) => a.pageIndex === pageIndex);
  });
  const formValues = useStore((s) => s.tabs.find((x) => x.id === s.activeTabId)?.formValues || {});
  const setFormValue = useStore((s) => s.setFormValue);
  const addAnnotation = useStore((s) => s.addAnnotation);
  const updateAnnotation = useStore((s) => s.updateAnnotation);
  const deleteAnnotation = useStore((s) => s.deleteAnnotation);
  const selectedId = useStore((s) => s.selectedAnnotationId);
  const select = useStore((s) => s.selectAnnotation);
  const pushHistory = useStore((s) => s.pushHistory);
  const setTool = useStore((s) => s.setTool);

  const switchToSelect = (id: string) => {
    // Auto-revert to select tool after creating an annotation so the user can
    // immediately move/resize/delete it instead of accidentally creating another.
    setTool("select");
    select(id);
  };

  const [drawingPoints, setDrawingPoints] = useState<{ x: number; y: number }[] | null>(null);
  const [shapeStart, setShapeStart] = useState<{ x: number; y: number } | null>(null);
  const [shapePreview, setShapePreview] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  const screenW = baseWidth * zoom;
  const screenH = baseHeight * zoom;

  const toPdfCoords = useCallback((e: MouseEvent) => {
    const rect = layerRef.current!.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    return { x: sx / zoom, y: sy / zoom };
  }, [zoom]);

  // Was the mousedown inside an existing annotation?
  const insideAnnotation = (target: EventTarget | null) => {
    return !!(target instanceof HTMLElement && target.closest("[data-ann]"));
  };

  const handleLayerMouseDown = (e: React.MouseEvent) => {
    const native = e.nativeEvent;
    if (insideAnnotation(e.target)) return;

    if (tool === "select") {
      if (e.target === layerRef.current) select(null);
      return;
    }

    const { x, y } = toPdfCoords(native);

    if (tool === "text") {
      const s = useStore.getState();
      const ann: TextAnnotation = {
        id: uuid(), kind: "text", pageIndex, x, y,
        width: 200, height: fontSize * 1.6,
        text: "Type here", fontSize,
        fontFamily: s.toolFontFamily,
        bold: s.toolBold, italic: s.toolItalic,
        color, opacity,
      };
      addAnnotation(ann); pushHistory("Add text"); switchToSelect(ann.id);
      return;
    }
    if (tool === "note") {
      const ann: NoteAnnotation = {
        id: uuid(), kind: "note", pageIndex, x, y,
        width: 160, height: 100, text: "Note", color: "#fde68a", opacity: 1,
      };
      addAnnotation(ann); pushHistory("Add note"); switchToSelect(ann.id);
      return;
    }
    if (tool === "draw") {
      setDrawingPoints([{ x, y }]);
      return;
    }
    if (
      tool === "highlight" || tool === "underline" || tool === "strikethrough" ||
      tool === "rectangle" || tool === "ellipse" ||
      tool === "checkmark" || tool === "xmark"
    ) {
      setShapeStart({ x, y });
      setShapePreview({ x, y, w: 0, h: 0 });
      return;
    }
  };

  const handleLayerMouseMove = (e: React.MouseEvent) => {
    if (!drawingPoints && !shapeStart) return;
    const { x, y } = toPdfCoords(e.nativeEvent);
    if (drawingPoints) {
      setDrawingPoints((prev) => (prev ? [...prev, { x, y }] : prev));
    }
    if (shapeStart) {
      setShapePreview({
        x: Math.min(shapeStart.x, x),
        y: Math.min(shapeStart.y, y),
        w: Math.abs(x - shapeStart.x),
        h: Math.abs(y - shapeStart.y),
      });
    }
  };

  const finishShape = () => {
    if (shapeStart && shapePreview) {
      if (shapePreview.w > 4 && shapePreview.h > 4) {
        if (tool === "highlight") {
          const ann: HighlightAnnotation = {
            id: uuid(), kind: "highlight", pageIndex,
            x: shapePreview.x, y: shapePreview.y, width: shapePreview.w, height: shapePreview.h,
            color: "#fff176",
            opacity: 0.6,
          };
          addAnnotation(ann); pushHistory("Highlight"); switchToSelect(ann.id);
        } else if (tool === "underline" || tool === "strikethrough") {
          const ann: any = {
            id: uuid(), kind: tool, pageIndex,
            x: shapePreview.x, y: shapePreview.y, width: shapePreview.w, height: shapePreview.h,
            color, strokeWidth: stroke, opacity,
          };
          addAnnotation(ann); pushHistory(tool === "underline" ? "Underline" : "Strikethrough"); switchToSelect(ann.id);
        } else if (tool === "rectangle" || tool === "ellipse") {
          const ann: RectAnnotation = {
            id: uuid(), kind: tool, pageIndex,
            x: shapePreview.x, y: shapePreview.y, width: shapePreview.w, height: shapePreview.h,
            color, strokeWidth: stroke, opacity,
          };
          addAnnotation(ann); pushHistory(tool === "rectangle" ? "Rectangle" : "Ellipse"); switchToSelect(ann.id);
        } else if (tool === "checkmark" || tool === "xmark") {
          // Default size if user just clicks (no real drag)
          const w = Math.max(shapePreview.w, 24);
          const h = Math.max(shapePreview.h, 24);
          const ann: MarkAnnotation = {
            id: uuid(), kind: tool, pageIndex,
            x: shapePreview.x, y: shapePreview.y, width: w, height: h,
            color: tool === "checkmark" ? "#16a34a" : "#dc2626",
            strokeWidth: Math.max(2, stroke), opacity,
          };
          addAnnotation(ann); pushHistory(tool === "checkmark" ? "Checkmark" : "Cross"); switchToSelect(ann.id);
        }
      }
    }
    setShapeStart(null);
    setShapePreview(null);
  };

  const finishDrawing = () => {
    if (!drawingPoints || drawingPoints.length < 2) {
      setDrawingPoints(null);
      return;
    }
    const xs = drawingPoints.map((p) => p.x);
    const ys = drawingPoints.map((p) => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const w = Math.max(1, maxX - minX), h = Math.max(1, maxY - minY);
    const norm = drawingPoints.map((p) => ({ x: (p.x - minX) / w, y: (p.y - minY) / h }));

    const ann: DrawingAnnotation = {
      id: uuid(), kind: "drawing", pageIndex,
      x: minX, y: minY, width: w, height: h,
      paths: [norm], strokeWidth: stroke, color, opacity,
    };
    addAnnotation(ann);
    pushHistory("Draw");
    setDrawingPoints(null);
    switchToSelect(ann.id);
  };

  const handleLayerMouseUp = () => {
    if (drawingPoints) finishDrawing();
    if (shapeStart) finishShape();
  };

  // Cancel in-progress drawing/shape on Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDrawingPoints(null);
        setShapeStart(null);
        setShapePreview(null);
      }
      if ((e.key === "Delete" || e.key === "Backspace") && selectedId) {
        const target = e.target as HTMLElement;
        const isEditable = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
        if (!isEditable) {
          e.preventDefault();
          deleteAnnotation(selectedId);
          pushHistory("Delete annotation");
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId, deleteAnnotation, pushHistory]);

  const cursor =
    tool === "text" ? "text" :
    ["note", "draw", "highlight", "rectangle", "ellipse"].includes(tool) ? "crosshair" :
    "default";

  // In select mode, the EMPTY area of the layer must be click-through so clicks
  // can reach the editable TextLayer beneath. Each annotation (Rnd) sets its own
  // pointer-events: auto so it stays interactive.
  const layerPointerEvents = tool === "select" ? "none" : "auto";

  return (
    <div
      ref={layerRef}
      className="absolute inset-0"
      style={{ width: screenW, height: screenH, cursor, pointerEvents: layerPointerEvents }}
      onMouseDown={handleLayerMouseDown}
      onMouseMove={handleLayerMouseMove}
      onMouseUp={handleLayerMouseUp}
      onMouseLeave={() => { if (drawingPoints) finishDrawing(); if (shapeStart) finishShape(); }}
    >
      {/* Live drag previews only — committed annotations now render through DraggableAnn below. */}
      <svg
        className="absolute inset-0 pointer-events-none"
        width={screenW} height={screenH}
        style={{ overflow: "visible" }}
      >
        {drawingPoints && (
          <polyline
            points={drawingPoints.map((p) => `${p.x * zoom},${p.y * zoom}`).join(" ")}
            fill="none" stroke={color} strokeWidth={stroke * zoom}
            strokeLinecap="round" strokeLinejoin="round"
          />
        )}
        {shapePreview && tool === "rectangle" && (
          <rect x={shapePreview.x * zoom} y={shapePreview.y * zoom}
                width={shapePreview.w * zoom} height={shapePreview.h * zoom}
                fill="none" stroke={color} strokeWidth={stroke * zoom} />
        )}
        {shapePreview && tool === "ellipse" && (
          <ellipse cx={(shapePreview.x + shapePreview.w / 2) * zoom}
                   cy={(shapePreview.y + shapePreview.h / 2) * zoom}
                   rx={(shapePreview.w / 2) * zoom}
                   ry={(shapePreview.h / 2) * zoom}
                   fill="none" stroke={color} strokeWidth={stroke * zoom} />
        )}
        {shapePreview && tool === "highlight" && (
          <rect x={shapePreview.x * zoom} y={shapePreview.y * zoom}
                width={shapePreview.w * zoom} height={shapePreview.h * zoom}
                fill={color} opacity={0.4} />
        )}
        {shapePreview && tool === "underline" && (
          <line x1={shapePreview.x * zoom} y1={(shapePreview.y + shapePreview.h) * zoom}
                x2={(shapePreview.x + shapePreview.w) * zoom} y2={(shapePreview.y + shapePreview.h) * zoom}
                stroke={color} strokeWidth={stroke * zoom} strokeLinecap="round" />
        )}
        {shapePreview && tool === "strikethrough" && (
          <line x1={shapePreview.x * zoom} y1={(shapePreview.y + shapePreview.h / 2) * zoom}
                x2={(shapePreview.x + shapePreview.w) * zoom} y2={(shapePreview.y + shapePreview.h / 2) * zoom}
                stroke={color} strokeWidth={stroke * zoom} strokeLinecap="round" />
        )}
        {shapePreview && tool === "checkmark" && (() => {
          const x = shapePreview.x * zoom, y = shapePreview.y * zoom, w = shapePreview.w * zoom, h = shapePreview.h * zoom;
          return (
            <polyline
              points={`${x + w * 0.15},${y + h * 0.55} ${x + w * 0.40},${y + h * 0.80} ${x + w * 0.90},${y + h * 0.15}`}
              fill="none" stroke="#16a34a" strokeWidth={Math.max(2, stroke) * zoom}
              strokeLinecap="round" strokeLinejoin="round" />
          );
        })()}
        {shapePreview && tool === "xmark" && (() => {
          const x = shapePreview.x * zoom, y = shapePreview.y * zoom, w = shapePreview.w * zoom, h = shapePreview.h * zoom;
          return (
            <g stroke="#dc2626" strokeWidth={Math.max(2, stroke) * zoom} strokeLinecap="round">
              <line x1={x + w * 0.15} y1={y + h * 0.15} x2={x + w * 0.85} y2={y + h * 0.85} />
              <line x1={x + w * 0.85} y1={y + h * 0.15} x2={x + w * 0.15} y2={y + h * 0.85} />
            </g>
          );
        })()}
      </svg>

      {annotations.map((a) => (
        <DraggableAnn key={a.id} ann={a} zoom={zoom}
          selected={selectedId === a.id}
          onSelect={() => select(a.id)}
          onChange={(patch) => updateAnnotation(a.id, patch)}
          onCommit={(label) => pushHistory(label)}
          onDelete={() => { deleteAnnotation(a.id); pushHistory("Delete annotation"); }}
          formValue={a.kind === "form" ? formValues[(a as FormFieldAnnotation).name] : undefined}
          onFormChange={(name, value) => setFormValue(name, value)}
        />
      ))}
    </div>
  );
}

function DraggableAnn({
  ann, zoom, selected, onSelect, onChange, onCommit, onDelete, formValue, onFormChange,
}: {
  ann: Annotation; zoom: number; selected: boolean;
  onSelect: () => void;
  onChange: (patch: Partial<Annotation>) => void;
  onCommit: (label: string) => void;
  onDelete: () => void;
  formValue?: string | boolean;
  onFormChange: (name: string, value: string | boolean) => void;
}) {
  const tool = useStore((s) => s.tool);
  const isInteractable = tool === "select";
  const [editing, setEditing] = useState(false);

  // For text annotations: don't drag while the user is editing the text.
  // For form fields: don't drag when typing in inputs/textareas (otherwise the
  // user can't type). Buttons (signature / date / checkbox) are NOT canceled —
  // react-draggable distinguishes click from drag by movement, so a click
  // without movement still fires the button's onClick.
  const cancelSelector =
    ann.kind === "text"
      ? "[data-editing-text]"
      : ann.kind === "form"
      ? "input, textarea, [data-no-drag]"
      : "[data-no-drag]";

  return (
    <Rnd
      bounds="parent"
      cancel={cancelSelector}
      disableDragging={!isInteractable}
      enableResizing={isInteractable}
      size={{ width: ann.width * zoom, height: ann.height * zoom }}
      position={{ x: ann.x * zoom, y: ann.y * zoom }}
      onDragStop={(_, d) => {
        onChange({ x: d.x / zoom, y: d.y / zoom });
        onCommit("Move");
      }}
      onResizeStop={(_, __, ref, ___, position) => {
        onChange({
          width: parseFloat(ref.style.width) / zoom,
          height: parseFloat(ref.style.height) / zoom,
          x: position.x / zoom,
          y: position.y / zoom,
        });
        onCommit("Resize");
      }}
      style={{
        zIndex: selected ? 30 : 10,
        outline: selected ? "2px solid rgba(37,99,235,0.7)" : "1px dashed rgba(37,99,235,0)",
        outlineOffset: 1,
        background: ann.kind === "note" ? (ann.color || "#fde68a") : "transparent",
        borderRadius: ann.kind === "note" ? 4 : 0,
        boxShadow: ann.kind === "note" ? "0 2px 6px rgba(0,0,0,0.12)" : "none",
        // Always interactive even when the AnnotationLayer container is click-through.
        pointerEvents: "auto",
      }}
      onMouseDown={(e: any) => { e.stopPropagation(); onSelect(); }}
    >
      <div
        data-ann
        className="w-full h-full group/ann"
        onDoubleClick={(e) => {
          if (ann.kind === "text") {
            e.stopPropagation();
            setEditing(true);
          }
        }}
      >
        <AnnotationContent ann={ann} zoom={zoom}
          editing={editing}
          onEndEditing={() => setEditing(false)}
          onChange={onChange} onCommit={onCommit}
          formValue={formValue} onFormChange={onFormChange}
        />
        {/* Delete cross: visible on hover OR when selected */}
        {isInteractable && (
          <button
            title="Delete"
            className={`absolute -top-3 -right-3 bg-red-600 hover:bg-red-700 text-white rounded-full p-1 shadow-lg transition-opacity ${
              selected ? "opacity-100" : "opacity-0 group-hover/ann:opacity-100"
            }`}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); onDelete(); }}
          >
            <X size={14} />
          </button>
        )}
        {selected && isInteractable && (
          <div className="absolute -bottom-3 -right-3 text-blue-600 pointer-events-none bg-white rounded">
            <MoveDiagonal size={14} />
          </div>
        )}
      </div>
    </Rnd>
  );
}

function AnnotationContent({
  ann, zoom, onChange, onCommit, formValue, onFormChange, editing, onEndEditing,
}: {
  ann: Annotation; zoom: number;
  onChange: (patch: Partial<Annotation>) => void;
  onCommit: (l: string) => void;
  formValue?: string | boolean;
  onFormChange: (name: string, value: string | boolean) => void;
  editing?: boolean;
  onEndEditing?: () => void;
}) {
  // Text annotation: cursor-stable contentEditable using uncontrolled ref pattern
  if (ann.kind === "text") {
    const t = ann as TextAnnotation;
    return (
      <TextAnn
        t={t} zoom={zoom}
        editing={!!editing}
        onEndEditing={onEndEditing || (() => {})}
        onCommit={(text) => { onChange({ text }); onCommit("Edit text"); }}
      />
    );
  }
  if (ann.kind === "note") {
    const n = ann as NoteAnnotation;
    return (
      <textarea
        defaultValue={n.text}
        className="w-full h-full bg-transparent p-2 text-xs text-slate-900 resize-none outline-none"
        onMouseDown={(e) => e.stopPropagation()}
        onBlur={(e) => { onChange({ text: e.currentTarget.value }); onCommit("Edit note"); }}
      />
    );
  }
  if (ann.kind === "image") {
    const i = ann as ImageAnnotation;
    return <img src={i.src} className="w-full h-full object-contain pointer-events-none select-none" alt="" draggable={false} />;
  }
  if (ann.kind === "signature") {
    const s = ann as SignatureAnnotation;
    return <img src={s.src} className="w-full h-full object-contain pointer-events-none select-none" alt="signature" draggable={false} />;
  }

  // Shape annotations all render as SVG filling the Rnd box.
  // viewBox=0..100 lets us reuse percent-based coords; vectorEffect keeps strokes crisp.
  if (ann.kind === "highlight") {
    const h = ann as HighlightAnnotation;
    return (
      <div className="w-full h-full pointer-events-none" style={{
        background: h.color || "#fff176",
        // Multiply keeps dark text fully dark (text stays bold under the
        // highlight) while reduced opacity prevents empty space from going
        // solid bright yellow.
        mixBlendMode: "multiply",
        opacity: h.opacity ?? 0.6,
      }} />
    );
  }
  if (ann.kind === "underline") {
    const u = ann as any;
    return (
      <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none">
        <line x1="0" y1="100" x2="100" y2="100"
              stroke={u.color || "#1d4ed8"}
              strokeWidth={u.strokeWidth || 2}
              strokeLinecap="round" vectorEffect="non-scaling-stroke"
              opacity={u.opacity ?? 1} />
      </svg>
    );
  }
  if (ann.kind === "strikethrough") {
    const s = ann as any;
    return (
      <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none">
        <line x1="0" y1="50" x2="100" y2="50"
              stroke={s.color || "#dc2626"}
              strokeWidth={s.strokeWidth || 2}
              strokeLinecap="round" vectorEffect="non-scaling-stroke"
              opacity={s.opacity ?? 1} />
      </svg>
    );
  }
  if (ann.kind === "rectangle") {
    const r = ann as RectAnnotation;
    return (
      <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none">
        <rect x="0" y="0" width="100" height="100"
              fill="none" stroke={r.color || "#ef4444"}
              strokeWidth={r.strokeWidth || 2}
              vectorEffect="non-scaling-stroke"
              opacity={r.opacity ?? 1} />
      </svg>
    );
  }
  if (ann.kind === "ellipse") {
    const r = ann as RectAnnotation;
    return (
      <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none">
        <ellipse cx="50" cy="50" rx="50" ry="50"
                 fill="none" stroke={r.color || "#ef4444"}
                 strokeWidth={r.strokeWidth || 2}
                 vectorEffect="non-scaling-stroke"
                 opacity={r.opacity ?? 1} />
      </svg>
    );
  }
  if (ann.kind === "checkmark") {
    const m = ann as MarkAnnotation;
    return (
      <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none">
        <polyline points="15,55 40,80 90,15" fill="none"
                  stroke={m.color || "#16a34a"}
                  strokeWidth={m.strokeWidth || 6}
                  strokeLinecap="round" strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                  opacity={m.opacity ?? 1} />
      </svg>
    );
  }
  if (ann.kind === "xmark") {
    const m = ann as MarkAnnotation;
    return (
      <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none">
        <g stroke={m.color || "#dc2626"} strokeWidth={m.strokeWidth || 6}
           strokeLinecap="round" vectorEffect="non-scaling-stroke" opacity={m.opacity ?? 1}>
          <line x1="15" y1="15" x2="85" y2="85" />
          <line x1="85" y1="15" x2="15" y2="85" />
        </g>
      </svg>
    );
  }
  if (ann.kind === "drawing") {
    const d = ann as DrawingAnnotation;
    return (
      <svg width="100%" height="100%" viewBox="0 0 1 1" preserveAspectRatio="none" className="pointer-events-none">
        {d.paths.map((path, idx) => (
          <polyline key={idx}
            points={path.map((p) => `${p.x},${p.y}`).join(" ")}
            fill="none"
            stroke={d.color}
            strokeWidth={d.strokeWidth || 2}
            strokeLinecap="round" strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            opacity={d.opacity ?? 1}
          />
        ))}
      </svg>
    );
  }
  if (ann.kind === "form") {
    const f = ann as FormFieldAnnotation;
    if (f.fieldType === "checkbox") {
      return (
        <div className="w-full h-full bg-white/95 border-2 border-blue-500/60 flex items-center justify-center"
             onMouseDown={(e) => e.stopPropagation()}>
          <input
            type="checkbox"
            checked={!!formValue}
            onChange={(e) => onFormChange(f.name, e.target.checked)}
            className="scale-125 cursor-pointer"
          />
        </div>
      );
    }
    if (f.fieldType === "signature") {
      const hasSig = typeof formValue === "string" && formValue.startsWith("data:image");
      return (
        <button
          type="button"
          className={`w-full h-full text-[11px] flex items-center justify-center transition ${
            hasSig
              ? "bg-transparent"
              : "bg-blue-50/40 text-blue-700 hover:bg-blue-50"
          }`}
          title="Click to upload or draw your signature · drag to move"
          onClick={(e) => {
            e.stopPropagation();
            window.dispatchEvent(new CustomEvent("wcgtx-sign-form", { detail: { name: f.name } }));
          }}
        >
          {hasSig ? (
            <img src={formValue as string} className="w-full h-full object-contain pointer-events-none" alt="" />
          ) : "✍ Click to sign / upload"}
        </button>
      );
    }
    if (f.fieldType === "date") {
      const hasDate = typeof formValue === "string" && formValue.length > 0;
      const todayStr = () => {
        const d = new Date();
        const mm = String(d.getMonth() + 1).padStart(2, "0");
        const dd = String(d.getDate()).padStart(2, "0");
        return `${mm}/${dd}/${d.getFullYear()}`;
      };
      return (
        <button
          type="button"
          className={`w-full h-full text-xs flex items-center justify-center transition px-1 ${
            hasDate
              ? "bg-transparent text-slate-900"
              : "bg-blue-50/40 text-blue-700 hover:bg-blue-50"
          }`}
          title={hasDate ? "Click to refresh to today's date · drag to move" : "Click to insert today's date · drag to move"}
          onClick={(e) => {
            e.stopPropagation();
            onFormChange(f.name, todayStr());
          }}
        >
          {hasDate ? (formValue as string) : "📅 Click to insert today"}
        </button>
      );
    }
    // Text field (default)
    return (
      <input
        type="text"
        value={typeof formValue === "string" ? formValue : ""}
        placeholder={f.name}
        onChange={(e) => onFormChange(f.name, e.target.value)}
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full h-full bg-white/95 text-slate-900 text-sm px-1.5 border-2 border-blue-500/60 outline-none focus:border-blue-600"
      />
    );
  }
  return null;
}

function TextAnn({
  t, zoom, onCommit, editing, onEndEditing,
}: {
  t: TextAnnotation; zoom: number;
  editing: boolean; onEndEditing: () => void;
  onCommit: (text: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  // Set initial HTML only once on mount, or when the underlying text changes
  // externally (e.g. via undo/redo). t.text now holds rich HTML so the user
  // can have per-character bold/italic/color via document.execCommand.
  useEffect(() => {
    if (ref.current && ref.current.innerHTML !== t.text) {
      ref.current.innerHTML = t.text || "";
    }
  }, [t.text]);

  // Auto-focus when editing flips on.
  useEffect(() => {
    if (editing && ref.current) {
      ref.current.focus();
      const range = document.createRange();
      range.selectNodeContents(ref.current);
      range.collapse(false);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    }
  }, [editing]);

  return (
    <div
      ref={ref}
      data-editing-text={editing ? "" : undefined}
      className="ann-text w-full h-full p-0.5"
      contentEditable={editing}
      suppressContentEditableWarning
      style={{
        color: t.color || "#000",
        fontSize: t.fontSize * zoom,
        fontFamily: t.fontFamily,
        fontWeight: t.bold ? "bold" : "normal",
        fontStyle: t.italic ? "italic" : "normal",
        opacity: t.opacity ?? 1,
        cursor: editing ? "text" : "move",
        userSelect: editing ? "text" : "none",
      }}
      title={editing ? "" : "Double-click to edit"}
      onMouseDown={(e) => { if (editing) e.stopPropagation(); }}
      onBlur={(e) => {
        // Save the full inner HTML so per-character bold / italic / color
        // (set via document.execCommand) survives blur and re-renders.
        onCommit(e.currentTarget.innerHTML);
        onEndEditing();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") (e.currentTarget as HTMLElement).blur();
      }}
    />
  );
}
