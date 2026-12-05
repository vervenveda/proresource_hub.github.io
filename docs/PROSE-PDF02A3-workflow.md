# PRO-PDF02A.3 — live commissioning gate
PR #61 merged at 133ecaf5f0554519c0d76af44bc539ebb9658c87; Actions 47527343452 succeeded. No approved deployed processor origin is available in the verified repository record. No hosting or DNS changed. Add owner-run live verification script using normal HTTPS certificate validation, no redirects, exact frame/worker headers and committed asset hashes, denied routes and POST, then synthetic Chromium extraction using the committed adapter. Synthetic parent is intercepted at the approved editor origin; processor assets are fetched live. No user file is used. Network routing is supplemental and does not independently prove all egress paths. Test actual editorial page separately before activation.
After deploying the service from PRO-PDF02A.1 on a dedicated approved HTTPS hostname:
1. From repository root on Node 24, install pinned test dependency: npm install --no-save --no-package-lock --ignore-scripts playwright@1.56.1
2. npx --no-install playwright install chromium
3. Set PROSE_PARENT_ORIGIN and PROSE_PROCESSOR_ORIGIN to the actual canonical HTTPS origins (no trailing slash); run node scripts/verify-prose-pdf-deployment.mjs
4. Record commit, approved host, date and terminal output; do not activate picker until verification and editor preview/persistence tests pass.
The live gate intentionally has no default hostname. CI syntax check only; live execution requires owner-approved endpoint. No editor/storage/DOCX changes.
