# Public Demo Pages deployment fix — Pass 142

Date: 2026-12-28
Base commit: `a8885756ae830720ee3533de1957299387ce58f5`

## Finding

The GitHub Pages workflow built both Vite entry points, but its push path filters did not include `demo.html`, `src/**` or `vite.config.ts`. Consequently, changes that created and expanded the public Demo could be committed without triggering a Pages deployment. The existing website under `/website/` is a separate static page and does not contain the six-workspace Demo menu.

The Demo HTML also used a root-absolute source path. It is changed to a document-relative entry path so the entry remains correctly rooted under the repository Pages path.

## Changes

- Trigger the Pages workflow for `demo.html`, all `src/**` Demo dependencies and `vite.config.ts`.
- Preserve the existing `VITE_BASE_PATH=/ai-os-new/` production build setting.
- Change the Demo entry script to `./src/demo-main.tsx`; Vite resolves and bundles it during the existing multi-page build.
- Keep the public Demo as a separate Vite entry and do not change the local desktop app or its navigation.
- Keep the website, Wiki and Dev Hub assembly steps intact.

## Verification

This is a GitHub API source change. The workflow must run on the resulting commit and its Pages deployment must complete before the public URL can be treated as updated. No browser/device verification or build execution is claimed in this pass.
