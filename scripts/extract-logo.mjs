// Extract the WCGTX logo from a faded watermark PDF and produce a usable
// header logo PNG. Strategy:
//   1. Render the PDF page at high resolution.
//   2. Find the bounding box of any non-white pixel.
//   3. Apply an "un-fade" levels adjustment: the watermark blends the original
//      logo colour with white, so each pixel is roughly:
//          watermark = white * (1-a) + originalColour * a       (a small)
//      To recover the original colour we amplify each channel's distance
//      from white by 1/a.
//   4. Save as PNG at ~512px wide.
//
// Run: node scripts/extract-logo.mjs <input.pdf> [out.png] [amp]
import fs from "fs";
import path from "path";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const { fileURLToPath } = await import("url");
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
const { createCanvas } = require("canvas");

const inputPath = process.argv[2];
const outputPath = process.argv[3] || path.join(__dirname, "..", "public", "brand-logo.png");
// Amplification factor — multiplies the "darkness from white" to un-fade the watermark.
// 6–10 works well for most watermark PDFs.
const amp = Number(process.argv[4] || 8);

if (!inputPath) {
  console.error("usage: node extract-logo.mjs <input.pdf> [out.png] [amp]");
  process.exit(1);
}

class NodeCanvasFactory {
  create(width, height) {
    const c = createCanvas(width, height);
    return { canvas: c, context: c.getContext("2d") };
  }
  reset(ctx, width, height) { ctx.canvas.width = width; ctx.canvas.height = height; }
  destroy(ctx) { ctx.canvas.width = 0; ctx.canvas.height = 0; }
}

const data = new Uint8Array(fs.readFileSync(inputPath));
const doc = await pdfjsLib.getDocument({
  data,
  useSystemFonts: true,
  disableFontFace: true,
}).promise;
const page = await doc.getPage(1);
const scale = 4;
const viewport = page.getViewport({ scale });
const factory = new NodeCanvasFactory();
const { canvas, context } = factory.create(viewport.width, viewport.height);
context.fillStyle = "#ffffff";
context.fillRect(0, 0, canvas.width, canvas.height);
await page.render({ canvasContext: context, viewport, canvasFactory: factory }).promise;

const img = context.getImageData(0, 0, canvas.width, canvas.height);

// 1. Bounding box of any pixel that isn't pure white.
let minX = canvas.width, minY = canvas.height, maxX = 0, maxY = 0;
const NEAR_WHITE = 248;
for (let y = 0; y < canvas.height; y++) {
  for (let x = 0; x < canvas.width; x++) {
    const i = (y * canvas.width + x) * 4;
    const r = img.data[i], g = img.data[i + 1], b = img.data[i + 2];
    if (r >= NEAR_WHITE && g >= NEAR_WHITE && b >= NEAR_WHITE) continue;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
}
if (maxX < minX || maxY < minY) {
  console.error("No non-white pixels found — is this PDF blank?");
  process.exit(1);
}
const padX = 14, padY = 14;
minX = Math.max(0, minX - padX);
minY = Math.max(0, minY - padY);
maxX = Math.min(canvas.width - 1, maxX + padX);
maxY = Math.min(canvas.height - 1, maxY + padY);
const cw = maxX - minX, ch = maxY - minY;
console.log("Bounds:", { x: minX, y: minY, w: cw, h: ch, scale, amp });

const cropImg = context.getImageData(minX, minY, cw, ch);

// 2. Un-fade: amplify distance from white.
for (let i = 0; i < cropImg.data.length; i += 4) {
  const r = cropImg.data[i];
  const g = cropImg.data[i + 1];
  const b = cropImg.data[i + 2];
  // How far each channel is from white, scaled up.
  const dr = Math.min(255, (255 - r) * amp);
  const dg = Math.min(255, (255 - g) * amp);
  const db = Math.min(255, (255 - b) * amp);
  cropImg.data[i] = 255 - dr;
  cropImg.data[i + 1] = 255 - dg;
  cropImg.data[i + 2] = 255 - db;
  cropImg.data[i + 3] = 255;
}

// 3. Downscale to a sensible header size (~512px wide max).
const targetW = Math.min(cw, 512);
const targetH = Math.round(ch * (targetW / cw));
const out = createCanvas(targetW, targetH);
const octx = out.getContext("2d");
octx.imageSmoothingEnabled = true;
octx.imageSmoothingQuality = "high";

// Draw cropped image data into a temp canvas first, then downscale.
const temp = createCanvas(cw, ch);
temp.getContext("2d").putImageData(cropImg, 0, 0);
octx.drawImage(temp, 0, 0, cw, ch, 0, 0, targetW, targetH);

fs.writeFileSync(outputPath, out.toBuffer("image/png"));
console.log(`Wrote ${outputPath} (${fs.statSync(outputPath).size} bytes, ${targetW}x${targetH})`);
