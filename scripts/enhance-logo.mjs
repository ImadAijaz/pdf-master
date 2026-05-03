// Crop the logo from the watermark page and boost contrast/saturation so it
// works as a header logo. Saves to /public/brand-logo.png.
import fs from "fs";
import path from "path";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const { fileURLToPath } = await import("url");
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
const { createCanvas, loadImage } = require("canvas");

const inputPath = process.argv[2];
const outputPath = process.argv[3] || path.join(__dirname, "..", "public", "brand-logo.png");
if (!inputPath) { console.error("usage: node enhance-logo.mjs <input.pdf> [out.png]"); process.exit(1); }

const data = new Uint8Array(fs.readFileSync(inputPath));

class NodeCanvasFactory {
  create(width, height) { const c = createCanvas(width, height); return { canvas: c, context: c.getContext("2d") }; }
  reset(ctx, width, height) { ctx.canvas.width = width; ctx.canvas.height = height; }
  destroy(ctx) { ctx.canvas.width = 0; ctx.canvas.height = 0; }
}

const doc = await pdfjsLib.getDocument({ data, useSystemFonts: true, disableFontFace: true }).promise;
const page = await doc.getPage(1);
const viewport = page.getViewport({ scale: 4 }); // higher resolution
const factory = new NodeCanvasFactory();
const { canvas, context } = factory.create(viewport.width, viewport.height);
// Fill white background.
context.fillStyle = "#ffffff";
context.fillRect(0, 0, canvas.width, canvas.height);
await page.render({ canvasContext: context, viewport, canvasFactory: factory }).promise;

// Find logo bounding box: any non-near-white pixel.
const img = context.getImageData(0, 0, canvas.width, canvas.height);
let minX = canvas.width, minY = canvas.height, maxX = 0, maxY = 0;
for (let y = 0; y < canvas.height; y++) {
  for (let x = 0; x < canvas.width; x++) {
    const i = (y * canvas.width + x) * 4;
    const r = img.data[i], g = img.data[i + 1], b = img.data[i + 2];
    if (r > 245 && g > 245 && b > 245) continue;
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
}
const padX = 10, padY = 10;
minX = Math.max(0, minX - padX); minY = Math.max(0, minY - padY);
maxX = Math.min(canvas.width - 1, maxX + padX); maxY = Math.min(canvas.height - 1, maxY + padY);
const cw = maxX - minX, ch = maxY - minY;
console.log("logo bounds:", { minX, minY, cw, ch });

// Crop and enhance.
const out = createCanvas(cw, ch);
const octx = out.getContext("2d");
octx.fillStyle = "#ffffff";
octx.fillRect(0, 0, cw, ch);
const cropImg = context.getImageData(minX, minY, cw, ch);

// Boost saturation + contrast: re-map near-white -> white, push every other pixel to its colored max.
for (let i = 0; i < cropImg.data.length; i += 4) {
  let r = cropImg.data[i], g = cropImg.data[i + 1], b = cropImg.data[i + 2];
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  // Background -> pure white.
  if (mx > 235 && mn > 220) {
    cropImg.data[i] = cropImg.data[i + 1] = cropImg.data[i + 2] = 255;
    cropImg.data[i + 3] = 0; // transparent background
    continue;
  }
  // Push the dominant channel toward 255, suppress the others.
  // Simple approach: scale around midpoint, then quantize.
  const lift = 255 / Math.max(1, mx);
  r = Math.min(255, Math.round(r * lift * 0.75));
  g = Math.min(255, Math.round(g * lift * 0.75));
  b = Math.min(255, Math.round(b * lift * 0.75));
  cropImg.data[i] = r; cropImg.data[i + 1] = g; cropImg.data[i + 2] = b; cropImg.data[i + 3] = 255;
}
octx.putImageData(cropImg, 0, 0);

fs.writeFileSync(outputPath, out.toBuffer("image/png"));
console.log("wrote", outputPath, fs.statSync(outputPath).size, "bytes");
