# AI Graph Builder — P7c1: verified PDF page evidence contract

Date: 2026-12-20
Branch: `feat/component-registry-core`

## Goal

Prepare durable, verifiable page-level evidence for PDF sources without fabricating page numbers or offsets before a page-aware extractor exists.

## Audit findings

- Current PDF ingestion validates the file and sends the original bytes to the configured Gemini multimodal adapter as `inlineData`.
- The repository has no direct PDF text extraction dependency in `package.json`.
- The service does not currently receive extracted PDF page text or page boundaries.
- Asking the model to return page numbers would not independently verify the page assignment or quote.

## Implemented contract

- Added `GraphSourcePageSchema` with a positive, 1-based `pageNumber` and page-local text snapshot.
- Added optional `pages[]` to `KnowledgeGraphSource`; at most 500 pages and 50,000 combined text characters are accepted.
- Page numbers must be unique. Page-indexed snapshots are accepted only for PDF sources.
- Added a discriminated `pdf_page` evidence locator with page number and page-relative UTF-16 offsets; the existing `text` locator remains backward-compatible.
- Graph validation resolves the referenced page snapshot and checks that the exact substring equals the stored quote.
- The selected-node Evidence Viewer displays the exact quote and can expand up to 160 characters of surrounding source context from the persisted snapshot; PDF evidence also displays the page number and page-relative offsets.
- Markdown export displays the PDF page number and page-relative offsets.
- Updated the Markdown Wiki article and its TypeScript mirror.

## Important boundary

This batch does **not** yet create PDF page snapshots during ingestion. PDF files still go directly to Gemini, so real PDF page evidence remains unavailable until a page-aware extraction implementation is selected and integrated. No model-provided page number or offset is trusted.

## Tests added

- Valid PDF page evidence round-trip through `KnowledgeGraphSchema`.
- Rejection when the cited page is absent.
- Rejection of duplicate page numbers and page snapshots on non-PDF sources.
- UI assertion for page number and page-relative offsets.

## Validation

- GitHub Actions run #48 completed successfully: five focused suites passed, 59/59 tests.
- `npm run typecheck:fast` still reports unrelated repository-wide errors, but no diagnostics remain in the Graph Builder files changed by P7c1.
- An initial UI assertion failed because the exact quote now appears both in the citation and expanded context; the assertion was corrected and the final run passed.
- PR #57 remains Draft and unmerged.
