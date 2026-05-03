export type ToolMode =
  | "select"
  | "text"
  | "highlight"
  | "underline"
  | "strikethrough"
  | "draw"
  | "note"
  | "image"
  | "signature"
  | "rectangle"
  | "ellipse"
  | "checkmark"
  | "xmark"
  | "eraser";

export type AnnotationKind =
  | "text"
  | "highlight"
  | "underline"
  | "strikethrough"
  | "drawing"
  | "note"
  | "image"
  | "signature"
  | "rectangle"
  | "ellipse"
  | "checkmark"
  | "xmark"
  | "form";

export interface BaseAnnotation {
  id: string;
  pageIndex: number;        // 0-based
  kind: AnnotationKind;
  // PDF-space coordinates (origin top-left). Multiply by zoom to get screen px.
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  color?: string;
  opacity?: number;
}

export interface TextAnnotation extends BaseAnnotation {
  kind: "text";
  text: string;
  fontSize: number;
  fontFamily: string;
  bold?: boolean;
  italic?: boolean;
}

export interface HighlightAnnotation extends BaseAnnotation {
  kind: "highlight";
}
export interface UnderlineAnnotation extends BaseAnnotation {
  kind: "underline";
  strokeWidth?: number;
}
export interface StrikethroughAnnotation extends BaseAnnotation {
  kind: "strikethrough";
  strokeWidth?: number;
}

export interface RectAnnotation extends BaseAnnotation {
  kind: "rectangle" | "ellipse";
  fill?: string;
  strokeWidth?: number;
}

export interface MarkAnnotation extends BaseAnnotation {
  kind: "checkmark" | "xmark";
  strokeWidth?: number;
}

export interface DrawingAnnotation extends BaseAnnotation {
  kind: "drawing";
  // points stored relative to PDF page, normalized 0..1 within bounding box
  paths: { x: number; y: number }[][];
  strokeWidth: number;
}

export interface NoteAnnotation extends BaseAnnotation {
  kind: "note";
  text: string;
}

export interface ImageAnnotation extends BaseAnnotation {
  kind: "image";
  src: string; // data URL
  mime: "image/png" | "image/jpeg";
}

export interface SignatureAnnotation extends BaseAnnotation {
  kind: "signature";
  src: string; // PNG data URL
}

export interface FormFieldAnnotation extends BaseAnnotation {
  kind: "form";
  fieldType: "text" | "checkbox" | "signature" | "date";
  name: string;
  value?: string | boolean;
}

export type Annotation =
  | TextAnnotation
  | HighlightAnnotation
  | UnderlineAnnotation
  | StrikethroughAnnotation
  | MarkAnnotation
  | DrawingAnnotation
  | NoteAnnotation
  | ImageAnnotation
  | SignatureAnnotation
  | RectAnnotation
  | FormFieldAnnotation;

// A single edit to existing PDF text. Coordinates are in PDF-space (top-left origin).
export interface TextEdit {
  id: string;            // stable id per text item per page (originalIdx)
  originalPageIndex: number; // original PDF page (NOT the reordered display index)
  itemKey: string;       // hash/index of the text item on that page
  originalText: string;
  newText: string;
  x: number;
  y: number;             // top-left in PDF-space
  width: number;
  height: number;
  fontSize: number;
  // Original text style — captured at the moment the edit is created so the
  // replacement keeps the look of the original PDF text (font family, weight,
  // style, color).
  fontName?: string;     // raw PDF.js font name, e.g. "Times-Bold"
  fontFamily?: string;   // CSS-friendly family for on-screen rendering
  bold?: boolean;
  italic?: boolean;
  color?: string;        // hex, sampled from the page canvas
}

export interface PdfDocumentTab {
  id: string;
  name: string;
  bytes: Uint8Array;        // original bytes
  pageCount: number;
  pageOrder: number[];      // current order of original page indices
  annotations: Annotation[];
  textEdits: TextEdit[];    // edits to existing PDF text
  history: HistoryEntry[];
  historyIndex: number;     // -1 means at base state
  formValues: Record<string, string | boolean>;
}

export interface HistoryEntry {
  label: string;
  annotations: Annotation[];
  pageOrder: number[];
  textEdits: TextEdit[];
  formValues: Record<string, string | boolean>;
}
