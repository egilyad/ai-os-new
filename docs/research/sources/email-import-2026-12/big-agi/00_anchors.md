# Research anchors (verified facts, first-hand)

## Repos (cloned 2026-12-24, full clones with history)

### big-AGI
- URL: https://github.com/enricoros/big-AGI, branch `main`
- HEAD SHA: 28291d7a8bca7df58bfb24a32fa5d47ccf1ddcdc (2026-12-24, "Beam: test what a queued merge takes. #1335")
- Version: package.json "version": "2.2.0"; tag v2.2.0 = b8cd3305e (2026-12-22, "2.2.0: Porcupine"); HEAD = v2.2.0 + 7 commits (`git describe`: v2.2.0-7-g28291d7a8)
- Commits: 9781 total; first 4d56d1a4a 2023-03-18 "Initial commit"
- Commits/year: 2023: 1814, 2024: 3087, 2025: 1990, 2026: 2890
- LICENSE: plain MIT, "Copyright (c) 2023-2026 Enrico Ros"; license text unchanged since first commit 4d56d1a4a (only the copyright-year line differs) - checked with diff of `git show 4d56d1a4a:LICENSE` vs HEAD.
- README points to third-party notices: src/modules/3rdparty/THIRD_PARTY_NOTICES.md (TO READ)
- Local clone path: /home/z/my-project/repos/big-AGI
- Size: src = 1188 files, 182312 lines (ts/tsx). Breakdown (files/lines): src/apps 207/32946 (chat 136/23519); src/common 469/47632 (stores 57/9833, util 61/9283, components 200/12449, attachment-drafts 30/5786); src/modules 493/99285 (aix 84/32581, llms 151/27965, beam 33/4969, blocks 48/6770, aifn 18/2435, t2i 30/3135, speex 30/4903, asrx 20/3518, trade 22/4924, news 8/2532, editor 14/1836, browse 8/1142, dblobs 4/532, google 8/639, youtube 6/429, promptMixer 3/248); src/server 18/2320 (trpc 8/1284, posthog 2/180, prisma 2/14)
- Stack (package.json): next ~15.5.29, react ^18, typescript ^6.0.3, zustand 5.0.16, @tanstack/react-query ^5.108.4, tRPC 11.22.1, prisma ~5.22.0 (+@prisma/client), dexie ~4.0.11, idb-keyval ^6.2.6, zod ^4.6.7, eventemitter3 ^5.0.4, tiktoken ^1.0.22, pdfjs-dist 5.4.54, tesseract.js ^7, mammoth, sharp, puppeteer-core ^25, aws4fetch, posthog, @mui/joy 5.0.0-beta.52, @emotion/*, @codemirror/*, @googleworkspace/drive-picker-react, diff ^9, dompurify, turndown, react-markdown, remark-math, rehype-katex, nanoid ^6, superjson.
- Node engines: ^26 || ^24 || ^22. Scripts: predev/prebuild run tools/develop/gen-llms-defs/generate-llms-defs.mjs (LLM definitions are GENERATED); test: `tsx --test "src/**/*.test.ts"`; prisma schema: src/server/prisma/schema.prisma.

### SuperAgents OS (ai-os-new)
- URL: https://github.com/egilyad/ai-os-new, branch `main`
- HEAD SHA: 632d98d8669b0d0ebc67152c8b8364f602954980 (2026-12-22, github-actions[bot], "chore(wiki): sync generated artifacts")
- Commits: 2317 (first commit shown by --reverse: 047d4d5b 2026-09-16 - note: history may be squashed/rewritten; README/CHANGELOG claim longer history)
- Local clone path: /home/z/my-project/repos/ai-os-new
- Size: src = 3606 files, 587256 lines (ts/tsx), of which test files 761, non-test ts/tsx 2835. Breakdown (files/lines incl. tests): src/components 1185/265117; src/kernel 2137/279066 (services 895/169933, contracts 364/19641, dal 39/4234, events 22/3819, service-registration 115/9429, workers 6/2578, state 21/2045, types 62/6799, instances 7/1170, agents 33/886, utils 35/2151); src/llm 81/12435 (registry 1/446, decorators 11/2885, http 2/778, core 7/644, anthropic 1/487, gemini 7/1066...); src/stores 53/9318; src/i18n 52/8982; src/hooks 21/1591; src/generated 23/2623.
- Top-level: AGENTS.md, README.md (45KB), README_EN.md, CHANGELOG.md, LICENSE, src/App.tsx, src/routes.tsx, route-registry*.ts (core/content/system/icons), plugin-panels.tsx, server/, cli/, docs/ (wiki, research, design, diagrams, roadmaps, prompts), website/publications/*, .superagents/skills/superagents-architecture
- src/components has hundreds of panels (e.g. CouncilPanel, DebatePanel, DebateLive, BayesianJudgePanel, GoTDeliberationPanel, BlindEvalPanel, SteelmanPanel, CounterfactualPanel, RivalsHub, RouterTraceView, TracesPanel, EventsTimeline, LiveCognition, StateInspectorPanel, MemoryCenterPanel, ProvenancePanel, MCPPanel, PluginManagerPanel, ServiceRegistryPanel ...)

## Rules for this research
- Never run interpreters/build tools inside the cloned repos (untrusted). Read-only: Read, grep/rg, git log/show.
- Scripts go to /home/z/my-project/scripts/ ; notes to /home/z/my-project/research_notes/ ; final deliverable to /home/z/my-project/download/
- Every `path:line` citation in the final report must be machine-verified (script) against the pinned SHA.
