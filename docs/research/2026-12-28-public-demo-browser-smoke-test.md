# Public Demo browser smoke test

## Why

The public Demo bundle deployed successfully, but that does not prove React mounted in a browser. A JavaScript exception or missing runtime asset can still leave a blank page.

## Change

Added a dedicated Playwright E2E shard for `demo.html`. It checks that the explorer shell and hero render, all six workspace cards appear, a workspace can be opened, and no uncaught page exceptions or console errors occur.

The test runs against the production Vite preview build in CI, after the normal build job. It does not import or start the local application runtime.

## Production deployment verification

The GitHub Pages workflow installs Chromium and runs `scripts/smoke-public-demo.mjs` after deployment. It opens the exact published `/ai-os-new/demo.html` URL and verifies the HTTP response, React shell, hero, six workspace cards and workspace navigation.

The first production run confirmed that the page deployed and rendered all six cards. The check itself then failed because its accessible-name locator matched both the sidebar link and the workspace card named Cognitive Lab. This was an ambiguity in the test selector, not a reported application exception or missing asset.

The selector now scopes the click to the `.demo-workspace-card` element. The production check still fails on uncaught browser or console errors and retries briefly for Pages/CDN propagation.

A deployment is not considered browser-verified until the post-deploy Chromium check succeeds.
