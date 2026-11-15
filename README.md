# Paperwork

A browser-based PDF toolbox inspired by iLovePDF’s select → configure → process → download workflow, with an original responsive interface. All document processing runs locally; no backend or account is needed.

## Run

Requires Node.js 20+ and Python 3.

```sh
npm install
npm run build
npm run dev
```

Open http://localhost:5173. The deployable static site is `dist/`; serve it over HTTP rather than opening index.html directly. Fonts are fetched from Google Fonts, with system font fallbacks. PDF libraries are bundled locally.

## Tools

- Merge PDFs, with file ordering controls
- Split selected pages into one PDF or individual PDFs in a ZIP
- Compress with lossless optimization, balanced or strong image compression
- PNG/JPG to PDF, with A4 or image-sized pages
- PDF pages to JPG in a ZIP
- Rotate all pages
- Extract or remove selected page ranges
- Text watermarks
- Page numbering

Files are limited to 50 MB each. Password-protected PDFs must be unlocked first. Image compression converts pages to JPEG, removing selectable text, forms, links and vector detail. Lossless optimization may not reduce an already optimized PDF. Compression returns the original when the result would be larger. Watermarks support Latin text through the standard Helvetica font. Large documents may require substantial browser memory.

## Validation

`npm test` tests page selection validation, ordering, removal, rotation, and PDF serialization. `node scripts/browser-check.mjs` exercises the ten tools and downloads in Chromium; adjust its browser path for your machine.

## Research

Public reference pages inspected on November 7, 2026:
- https://www.ilovepdf.com/merge_pdf — ordered multi-file merging
- https://www.ilovepdf.com/split_pdf — ranges and page selection
- https://www.ilovepdf.com/compress_pdf — compression levels

REA was not available among the connected tools in this environment; public web inspection was used. This implementation does not claim access to iLovePDF’s internal algorithms, and does not implement Office conversion, OCR, signatures or password security.
