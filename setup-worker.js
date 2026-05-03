// Copies the PDF.js worker into /public so it can be served at /pdf.worker.min.mjs.
// Run after `npm install`.
const fs = require("fs");
const path = require("path");

const candidates = [
  "node_modules/pdfjs-dist/build/pdf.worker.min.mjs",
  "node_modules/pdfjs-dist/build/pdf.worker.mjs",
  "node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs",
];

const src = candidates.find((p) => fs.existsSync(p));
if (!src) {
  console.error("Could not find pdfjs-dist worker. Did you run npm install?");
  process.exit(1);
}

const publicDir = path.join(process.cwd(), "public");
if (!fs.existsSync(publicDir)) fs.mkdirSync(publicDir, { recursive: true });

const dest = path.join(publicDir, "pdf.worker.min.mjs");
fs.copyFileSync(src, dest);
console.log(`PDF.js worker copied: ${src} -> ${dest}`);
