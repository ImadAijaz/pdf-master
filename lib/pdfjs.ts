"use client";

// PDF.js loader: configures worker once and exposes a typed import.
import * as pdfjsLib from "pdfjs-dist";

if (typeof window !== "undefined") {
  // Use the bundled worker URL from Next.js asset import path.
  // We rely on the public folder copy.
  pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
}

export { pdfjsLib };
export type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
