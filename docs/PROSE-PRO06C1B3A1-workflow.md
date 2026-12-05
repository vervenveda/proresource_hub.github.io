# PROSE-PRO06C.1B.3A.1 — Browser runner compatibility correction

Production CUT01 PR 52 merged cdbd7142e2fd64d86aea6ffb03750c539a4f72bb; script integrity run 47463625032 and Pages deployment 47463624630 both succeeded. Official editor blob 9e417e4e37b4294486f272be9faca90632e1d64e; legacy preview is redirect only. Browser interaction and visual proof on official route outstanding.

PDF isolation run 47462419186 failed during Playwright dependency installation, after committed vendor integrity and receipt passed. ubuntu-latest resolved to Ubuntu 26.04, unsupported by pinned Playwright 1.56.1. Synthetic test skipped. Pin runner to ubuntu-24.04 rather than changing PDF.js, Playwright or isolation settings. No editor changes. Actual browser proof pending rerun; do not claim isolation certified. Free interoperability remains independent of cloud service.
