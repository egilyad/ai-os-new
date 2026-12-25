# AI Graph Builder — P7c2: page-aware PDF extraction

Date: 2026-12-20
Branch: `feat/component-registry-core`

## Goal

Connect the P7c1 PDF page-evidence contract to real text extracted from the uploaded PDF, while preserving Gemini multimodal understanding of the original document.

## Implementation

- Added `pdfjs-dist@5.4.394` as a pinned runtime dependency and recorded its tarball integrity in `package-lock.json`.
- Added `pdf-text-extractor.ts`. It lazy-loads PDF.js only when PDF ingestion is invoked and uses the Vite-resolved PDF.js worker asset.
- Converts the validated base64 PDF payload to bytes, loads the document, and extracts text independently for each 1-based page.
- Preserves line breaks reported by PDF.js and returns page-local text snapshots.
- Enforces the existing evidence snapshot limits explicitly: maximum 500 pages and 50,000 combined text characters. Oversized documents fail clearly rather than silently truncating evidence.
- Supports cancellation and cleans up each page and the PDF loading task.
- PDF ingestion continues sending the original PDF as Gemini inline data. The prompt additionally includes page-numbered extracted text and instructs the model to propose evidence quotes only from that text.
- The application searches each page snapshot for the exact quote and creates a `pdf_page` locator with page-relative UTF-16 offsets. Model-provided page numbers and offsets are never accepted.
- PDF page snapshots are persisted in `graph.sources[].pages`; they are not duplicated into the flat `extractedText` field.
- Added service integration tests and a dedicated extractor suite; included the new suite in the focused GitHub Actions workflow.
- Updated the Markdown Wiki and its TypeScript mirror.

## Boundaries

- PDF.js extracts the document's text layer. Scanned/image-only PDFs do not receive OCR evidence; Gemini may still analyze the attached PDF, but no page citation is stored unless the quote is verified against extracted text.
- Current source snapshot limits are 500 pages and 50,000 combined characters.
- PDF.js remains dynamically loaded so non-PDF workflows do not eagerly load the parser.

## Validation

GitHub Actions run #64 completed successfully:

- Six focused suites passed: 65/65 tests.
- `npm ci --legacy-peer-deps` completed successfully with the pinned PDF.js dependency and lockfile.
- `npm run typecheck:fast` executed. It still reports existing repository-wide errors in unrelated panels/services; no TypeScript diagnostics were reported in the Graph Builder files changed by P7c2.
- The PDF extractor suite passed all five tests, covering page numbering, line boundaries, page-count/text-size limits, cancellation and invalid base64.

PR #57 remains Draft and unmerged.
