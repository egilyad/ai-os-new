# AI Graph Builder — P7b: durable text evidence and citation spans

Date: 2026-12-20
Branch: `feat/component-registry-core`

## Goal

Attach generated graph claims to exact, verifiable excerpts from the extracted source text, rather than treating a source URL alone as a citation.

## Data model

- `KnowledgeGraph.sources` stores source snapshots with ID, kind, source reference, title, capture time and optional extracted text (up to 50,000 characters per text source).
- `GraphNode.metadata.evidence` stores an evidence ID, source snapshot ID, source reference, verbatim quote and text locator.
- Text locators use JavaScript UTF-16 code-unit offsets into the persisted extracted-text snapshot.
- Graph Zod validation checks that the evidence source exists, source references match, offsets are in range, and the exact snapshot substring equals the stored quote.

## Ingestion behavior

- The source-generation prompt asks for an exact `evidenceQuote` per node, or an empty value when the model cannot provide an exact quote.
- The application ignores model-provided offsets. It finds the quote in the extracted text and computes offsets itself.
- If the quote is absent, paraphrased, or the source has no extracted text, no evidence span is stored for that node.
- Source snapshots and evidence IDs are retained when a source branch is merged into an existing graph.
- JSON export contains source snapshots. Markdown export includes each saved quote, source reference and text offsets.
- The selected-node inspector displays the Source evidence block and a link to the source.

## Modality boundaries

URL and YouTube currently use the Browser Use text extraction path and can receive text spans. YouTube extraction does not currently provide timestamped transcript segments. PDF and image ingestion still use Gemini multimodal inline data without a stable extracted-text/page/region representation; they therefore retain source provenance but do not receive invented page numbers, OCR offsets, image regions or timecodes. Those locators remain follow-up work.

## Validation

- Added exact-quote offset assertion for URL ingestion.
- Added assertions that source snapshots persist and that PDF ingestion does not fabricate text evidence.
- Added merge assertions for evidence/source snapshot preservation.
- GitHub Actions run #36 completed successfully: all five focused suites passed (56/56 tests).
- `npm run typecheck:fast` was executed. The repository-wide check still reports unrelated existing errors in BatchProcessingPanel, MemoryPanel, PermissionMatrix, cross-tab services, missing notification/overview contracts, role-stochastic-search, permission middleware and memory worker. No diagnostics remain in the Graph Builder service/contracts/panel/Canvas files touched in this batch.
- The focused test job is green; the overall repository is not globally type-clean.
- PR #57 remains draft and unmerged.
