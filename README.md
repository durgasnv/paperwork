# Paperwork

A browser-based PDF toolbox inspired by iLovePDF’s select → configure → process → download workflow, with an original responsive interface. All document processing runs locally; no backend or account is needed.

## Run

Requires Node.js 20+ and Python 3.

```sh
npm install
npm run build
npm run dev
```

Open http://localhost:5173 for the landing page or http://localhost:5173/app.html for the tool dashboard. The deployable static site is `dist/`; serve it over HTTP rather than opening index.html directly. Fonts are fetched from Google Fonts, with system font fallbacks. PDF libraries are bundled locally.

## Tools

- Merge PDFs, with file ordering controls
- Split selected pages into one PDF or individual PDFs in a ZIP, with selectable thumbnails
- Compress one or multiple PDFs with lossless optimization, balanced or strong image compression
- PNG/JPG to PDF, with A4 or image-sized pages
- PDF pages to JPG in a ZIP
- Rotate all pages
- Extract or remove selected page ranges using thumbnails or typed ranges
- Visually organize pages: drag to reorder, rotate or remove individual pages, and reset to the original layout. Arrow buttons support keyboard and touch use.
- Text watermarks with nine positions, size, color and opacity controls
- Page numbering
- Pages per sheet with automatic orientation, A4/Letter output and live sheet previews

Files are limited to 50 MB each. Password-protected PDFs must be unlocked first. Image compression converts pages to JPEG, removing selectable text, forms, links and vector detail. Lossless optimization may not reduce an already optimized PDF. Compression returns the original when the result would be larger. Watermarks support Latin text through the standard Helvetica font. Large documents may require substantial browser memory.

## Validation

`npm test` tests page selection validation, ordering, removal, rotation, and PDF serialization. `node scripts/browser-check.mjs` exercises all twelve tools and downloads in Chromium; adjust its browser path for your machine. `node scripts/comparison-check.mjs` checks comparison rendering, page navigation, zoom, actual savings and exported PDF validity across all three compression modes.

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

## Custom text watermarks

Open **Watermark PDF**, choose a PDF, and enter up to 80 characters of Latin text. Choose one of nine positions, a text size from 8–120 points, a color, and opacity from 5–100%. The watermark is applied to every page and aligned to its visible crop box, including pages rotated by 90, 180 or 270 degrees. Long text shrinks to stay inside each page. Changing a setting invalidates the previous download; process the document again to export the new style. PNG/JPG image watermarks are also available; custom fonts are not included.

`npm test` covers watermark validation, placement on rotated/cropped pages, long-text fitting and PDF color/opacity operators. `node scripts/watermark-check.mjs` verifies the controls and exported PDF in Chromium; adjust the browser executable path for your machine.

## Full-page workspace

Choose a quick-start action or a tool from the dashboard directory to open the workbench. Desktop uses horizontal tool navigation, a left file/settings desk and a large document canvas on the right. On smaller screens the tool ribbon scrolls horizontally and controls stack above the documents. Process and download actions remain visible in the bottom bar while content scrolls.

Switching tools in the ribbon keeps compatible files and resets tool-specific settings and results. **All tools** or Escape returns to the home grid; closing releases previews. Read-only original-page thumbnails are also available for Watermark, Rotate, Page Numbers and PDF to JPG. These original previews do not show edits before export.

`node scripts/workspace-check.mjs` checks the layout, file retention, persistent controls, download invalidation, keyboard exit and narrow-screen layouts.

## Dashboard layout

The home dashboard provides quick starts for Merge, Compress and Organize, followed by a task-filtered tool directory with search. Categories appear vertically beside the desktop directory and horizontally on mobile; mobile tools use compact rows. The top navigation links to the directory and three-step process. Tangerine accents, dark navigation bars and a dotted document canvas distinguish the dashboard from the processing workbench.

## Landing page and app routes

`/` serves the public introduction, workspace screenshot, tool highlights, process overview, local-processing explanation and FAQs. It has its own `landing.css` and loads no PDF processing scripts. `/app.html` serves the existing dashboard and workbench with `style.css` and `app.js`. Dashboard branding and the About link return to the landing page.

Landing CTAs lead into the dashboard; feature links can open a specific tool with `app.html?tool=organize` (or another supported tool ID). Unknown IDs leave the dashboard open. `dist/assets/workbench-preview.png` is a screenshot made with illustrative sample documents. No user documents are included. Both HTML files and stylesheets must be served when deploying `dist/`.

`node scripts/landing-check.mjs` verifies responsive layout, preview loading, FAQs, internal links, dashboard navigation and tool deep links. Existing browser checks target `/app.html`.

## Split selection feedback

Split previews show a SELECTED badge and orange highlight for chosen source pages. The output summary updates when ranges, thumbnail selections or split mode change, showing the selected page order and whether the download is one PDF or separate PDFs in a ZIP. Invalid or empty ranges disable processing until corrected. The source grid continues to show all original pages so selections can be changed without reloading the file.

`node scripts/split-check.mjs` checks rendered thumbnail pixels, input/change/click synchronization, displayed output order, real PDF and ZIP contents, invalid ranges, replacement PDFs and mobile layout.

## Pages per sheet

Open **Pages per sheet** from the Organize category (or `/app.html?tool=sheets`), add a PDF, and choose 1, 2, 4, 6, 9 or 16 pages per sheet. Auto orientation uses landscape for 2 and 6, and portrait for 1, 4, 9 and 16. You can override it with Portrait or Landscape. Select A4 or Letter paper. The preview regroups pages immediately when the layout changes.

Export preserves page content as PDF objects rather than rasterizing it. Source crop boxes and 90-degree rotations are respected. Pages flow left to right, top to bottom; the last sheet leaves unused positions blank. Interactive form widgets and annotations/links are not copied onto the combined sheets.

`npm test` checks layout choices, dimensions, rotations and blank/partial sheets. `node scripts/sheets-check.mjs` checks live previews, exported page counts, automatic orientation, extracted text order, Letter paper and mobile layout.

## Advanced document workflows

- **Split onto sheets:** select page ranges in Split, then choose pages per sheet, paper, orientation, margin, gap and borders. Keep original pages preserves the existing split behavior. Combined output creates one PDF of sheets; separate output creates a ZIP of one PDF per sheet. The selection summary shows which source pages belong to each sheet.
- **Sheet controls:** Auto, Portrait or Landscape orientation; margins 0–72 points; gaps 0–36 points; optional cell borders. Sheet previews update immediately.
- **Actual output preview:** after processing, choose Preview finished PDF. It renders the same PDF bytes offered for download, with page navigation and zoom. For PDF ZIPs, use Output file to inspect each entry. Compression also retains its original/result comparison. Changes to files, settings or page edits invalidate previous output. JPG ZIPs have no PDF preview.
- **Organizer undo/redo:** undo and redo page moves, removals, rotations and resets. Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z and Ctrl/Cmd+Y work while the organizer is active and focus is outside text fields. History holds up to 100 states and resets when the document changes. A new edit after undo discards the redo branch.
- **Image watermarks:** choose Image in Watermark PDF, upload PNG/JPG up to 5 MB, set image width (5–80% of page), position and opacity. PNG transparency is preserved. The finished PDF preview shows the actual result; the approximate text overlay is hidden in image mode.

`node scripts/extended-check.mjs` exercises these combined browser flows and exported PDF/ZIP content. `tests/extended.test.mjs` covers sheet options, undo/redo branching, and image watermark validation and embedding. Offline installation is not implemented.
