# Six new tools

**Why:** let people finish a whole job in Paperwork without visiting another PDF site. Approved 2026-12-31.

**Tools:** Redact (B), Add text (T), PDF to text (V), Header & footer (H), Grayscale (Y), Resize pages (Z). Crop already exists and is unchanged.

**Goals:** a preview for each, works offline and on phones, tests, and entries in search, shortcuts, "Continue with", landing page and README.
**Not included:** password tools and OCR (each needs a large new library), Office conversion.
**Must never happen:** a "redacted" file that still contains the covered text.

## Approaches
- **Build on pdf-lib and pdf.js (chosen).** No new downloads; fits the existing tool pattern.
- Add a full PDF engine compiled to WebAssembly. More powerful, but many MB added to the offline cache.
- For Redact, just draw black boxes over the page. Rejected: the text underneath can still be copied.

## Decisions
- **Redact:** pages with boxes become images, with the boxes painted before encoding. Everything goes into a new document, so bookmarks, attachments and document properties are left behind. Untouched pages keep their text, but drop links to redacted pages' content and any shared resources they do not use.
- **Add text:** items are placed, dragged, edited, nudged with arrow keys and removed. Helvetica, so Latin characters only.
- Redact and Add text show large pages, with a button per page so neither needs a mouse.
- **Resize:** scales the real page (text stays text), never stretches, keeps cropped-away areas hidden.
- **Grayscale:** pages become images, as in the JPEG Compress modes.
- **PDF to text:** reports pages with no text rather than exporting them silently.

## Plan
1. `page-tools.js` (PDF work, unit tested), then `page-marks.js` (placing text and boxes).
2. Wire into `app.js`, `page-preview.js`, `intent.js`, landing page and styles.
3. Browser check `newtools.check.mjs`, update tool counts, README, full test run.
