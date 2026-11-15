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
- Split selected pages into one PDF or individual PDFs in a ZIP, with selectable thumbnails
- Compress one or multiple PDFs with lossless optimization, balanced or strong image compression
- PNG/JPG to PDF, with A4 or image-sized pages
- PDF pages to JPG in a ZIP
- Rotate all pages
- Extract or remove selected page ranges using thumbnails or typed ranges
- Visually organize pages: drag to reorder, rotate or remove individual pages, and reset to the original layout. Arrow buttons support keyboard and touch use.
- Text watermarks
- Page numbering

Files are limited to 50 MB each. Password-protected PDFs must be unlocked first. Image compression converts pages to JPEG, removing selectable text, forms, links and vector detail. Lossless optimization may not reduce an already optimized PDF. Compression returns the original when the result would be larger. Watermarks support Latin text through the standard Helvetica font. Large documents may require substantial browser memory.

## Validation

`npm test` tests page selection validation, ordering, removal, rotation, and PDF serialization. `node scripts/browser-check.mjs` exercises all eleven tools and downloads in Chromium; adjust its browser path for your machine. `node scripts/comparison-check.mjs` checks comparison rendering, page navigation, zoom, actual savings and exported PDF validity across all three compression modes.

## Research

Public reference pages inspected on November 7, 2026:
- https://www.ilovepdf.com/merge_pdf — ordered multi-file merging
- https://www.ilovepdf.com/split_pdf — ranges and page selection
- https://www.ilovepdf.com/compress_pdf — compression levels

REA was not available among the connected tools in this environment; public web inspection was used. This implementation does not claim access to iLovePDF’s internal algorithms, and does not implement Office conversion, OCR, signatures or password security.

## Page previews and organization

Open **Organize PDF**, choose a PDF, then drag its page cards to reorder them. Use the arrow buttons as an alternative to dragging, the rotate button for 90-degree clockwise turns, and the remove button to omit a page. Download the arranged PDF when ready. Reset restores every page and its original order and rotation. At least one page must remain.

Split, Extract, and Remove show selectable page previews synchronized with the page-range input. Highlighted pages are the pages to include (Split/Extract) or discard (Remove). Thumbnails render as they come into view to limit memory use. Preview errors are shown without uploading the file anywhere.

## Batch compression

Open **Compress PDF**, select multiple PDFs (or add more with the file picker), choose a shared compression level, and click **Compress all**. Files are processed sequentially on your device. The workspace shows each file’s progress, size savings, or error. A single input downloads as a PDF; multiple inputs download as a ZIP containing separate successful PDFs and `batch-report.json`. Failed files are excluded from the ZIP and listed in the report. If every file fails, no archive is produced.

Duplicate filenames receive numbered suffixes. Already optimized files retain their original bytes. A batch supports up to 50 PDFs, 50 MB per file and 200 MB total. ZIP assembly and output files still use browser memory. Image compression has the same text, form, link and quality tradeoffs described above. Batch processing currently applies to compression.

## Compression comparison

After compression finishes, click **Compare** beside any successful result to view its original and output pages. The panel displays size savings (or **original kept** when no smaller output was available), matched previous/next page controls, and zoom up to 200%. Scroll positions stay synchronized between the two previews; on narrow screens they stack vertically. Downloads remain available independently of preview rendering.

Only the selected file pair is opened for comparison. Switching files, changing settings, removing inputs or closing the workspace releases its PDF workers and clears stale previews. Preview rendering is local and does not upload documents. For image-based compression, inspect text and fine details before downloading; previews do not restore selectable text, forms or links.
