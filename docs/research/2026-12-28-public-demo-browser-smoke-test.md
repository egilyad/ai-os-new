# Public Demo browser smoke test

## Why

The public Demo bundle deployed successfully, but that does not prove React mounted in a browser. A JavaScript exception or missing runtime asset can still leave a blank page.

## Change

Added a dedicated Playwright E2E shard for `demo.html`. It checks that the explorer shell and hero render, all six workspace cards appear, a workspace can be opened, and no uncaught page exceptions or console errors occur.

The test runs against the production Vite preview build in CI, after the normal build job. It does not import or start the local application runtime.

## Verification

The test is committed as a regression guard. Its result must be read from the GitHub Actions E2E job for the exact commit; adding the test is not evidence that it passed.
