# Public Demo browser verification

The GitHub Pages workflow checks the exact deployed `/ai-os-new/demo.html` URL in Chromium after deployment.

The production smoke test covers both desktop and an Android-sized mobile viewport (412 × 915, touch enabled). It verifies the HTTP response, React shell, hero, six workspace cards, navigation, and absence of uncaught exceptions, console errors, or failed network requests. The mobile pass opens the hamburger navigation and selects Cognitive Lab through the mobile sidebar.

The workflow uploads the mobile screenshot as a diagnostic artifact even when the browser check fails. A successful desktop check alone is not sufficient to claim mobile rendering is verified.
