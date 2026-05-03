# WCGTX PDF Master — Organization Edition

A complete in-browser PDF viewer, editor, annotator, signer, and form-filler.
Light theme. All processing happens client-side — PDFs never leave the user's browser.

---

## Features

### Viewing & Navigation
- Open PDFs (file picker or drag-and-drop anywhere on the window)
- Page thumbnails sidebar with drag-to-reorder, duplicate, delete
- Zoom (25%–500%), rotate, fullscreen, multi-tab document support

### Editing
- Add new text boxes with custom font size, color, opacity, bold/italic
- Insert images (PNG/JPEG) with click-to-place
- Freehand pen tool, sticky notes, rectangles, ellipses
- Drag-to-reposition and resize any annotation
- Undo / redo (50-step history per document)

### Markup
- Highlight, underline, strike-through (drag to mark a region)
- Configurable color, stroke width, opacity

### Signatures
- Draw / Type (4 fonts) / Upload signatures
- Reusable signature library (saved per session)
- Place anywhere on a page (click-to-place flow)

### Forms
- Detect existing AcroForm fields
- Add new fillable form fields: text, checkbox, signature
- Click-to-sign on signature form fields opens the signature pad
- Form values are baked into the exported PDF

### File Operations
- Merge multiple open PDFs into one
- Split by page ranges (e.g. `1-3, 4-4, 5-10`)
- Compress (re-saves with object streams to reduce size)
- Export edited PDF (all annotations, signatures, form values baked in)

### Keyboard Shortcuts
- `Ctrl+O` — Open file
- `Ctrl+S` — Export edited PDF
- `Ctrl+Z` / `Ctrl+Y` — Undo / Redo
- `Esc` — Cancel placement / drawing
- `Delete` — Remove selected annotation

---

## Stack
- Next.js 14 (App Router) + React 18 + TypeScript
- PDF.js for rendering · pdf-lib for editing & exporting
- Zustand state · Tailwind CSS · react-rnd · react-signature-canvas

---

## Local development

```bash
cd iccotx-pdf-master
npm install            # also copies the PDF.js worker into /public
npm run dev            # http://localhost:3000
```

## Production build

```bash
npm run build
npm start              # serves on port 3000 by default
```

## Backend (Cloud documents)

The app ships with a minimal backend via Next.js API routes for saving PDFs to
your organization's storage:

| Endpoint                       | Method | Purpose                                |
|--------------------------------|--------|----------------------------------------|
| `/api/documents`               | GET    | List saved documents (metadata only)   |
| `/api/documents`               | POST   | Save a PDF (raw `application/pdf` body, `?name=` query for filename) |
| `/api/documents/:id`           | GET    | Fetch a saved PDF                      |
| `/api/documents/:id`           | PUT    | Replace contents of an existing PDF    |
| `/api/documents/:id`           | DELETE | Remove a saved PDF                     |

The default storage backend is the local filesystem (`data/documents/` at the
project root, one `.pdf` + one `.json` metadata file per document). This works
out of the box on **self-hosted, Docker, VPS, or LAN** deployments.

### Swapping the storage backend
For serverless hosts (Vercel, Netlify) the filesystem is read-only or
ephemeral. Replace the `fs.readFile` / `fs.writeFile` calls in
[`app/api/documents/route.ts`](app/api/documents/route.ts) and
[`app/api/documents/[id]/route.ts`](app/api/documents/[id]/route.ts) with one of:

- **Vercel Blob** — `@vercel/blob` (recommended for Vercel deploys)
- **AWS S3** — `@aws-sdk/client-s3`
- **Supabase Storage** — `@supabase/supabase-js`
- **Cloudflare R2** — same S3 SDK with R2 endpoints
- **Postgres / SQLite** — store the bytes as `bytea` / `BLOB`

The frontend talks to the same JSON shape (`{id, name, size, createdAt, updatedAt}`)
so no UI changes are needed.

## Deploy for your organization

Because the app's backend is just Next.js API routes, you have several options:

### Option A — Internal server (recommended for in-house deploys)
Run the production build on any internal Linux/Windows host:

```bash
npm install --omit=dev
npm run build
PORT=80 npm start
```

Reverse-proxy through nginx/IIS at e.g. `https://pdf.yourcompany.local`.
The `data/` directory persists on this host's disk.

### Option B — Docker
```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
VOLUME ["/app/data"]
EXPOSE 3000
CMD ["npm", "start"]
```
Mount a host volume at `/app/data` so saved documents survive container restarts.

### Option C — Vercel / Netlify
Swap the filesystem storage backend (see "Swapping the storage backend" above)
for a managed object store, then `vercel deploy` or `netlify deploy --prod`.

---

## Privacy & data handling

- **No telemetry, no analytics.** No external requests beyond loading static assets.
- **All PDF parsing, editing, and export runs in the browser** via WebAssembly/JS.
  No file is ever uploaded to a server.
- **Saved signatures** persist only for the current browser session.
  (Add `localStorage` persistence to the Zustand store if you need them to survive reloads.)

## Branding
Edit the header in `app/page.tsx` (the `P` logo block and "WCGTX PDF Master" text)
to swap in your organization's logo and product name.

## Known limitations
- Editing **existing** PDF text content (rewriting the original text stream)
  is not supported — overlays are added on top instead. This matches how most
  free PDF tools work; full content-stream editing requires significantly
  more complex tooling (Adobe Acrobat-class).
- AcroForm field auto-rendering is not yet implemented; "Detect Fields"
  lists them but you'll add fillable overlays manually for now.
