# PROSE-PRO06C.1B.1 — Pinned acquisition and asset verification gate

PR #45 audit verified on main. npm release listing identifies pdfjs-dist 6.5.438; candidate pinned for acquisition, not installed. Added owner/CI acquisition script using official npm registry with lifecycle scripts disabled, registry SHA-512 comparison, archive member checks, complete local distribution and per-file SHA-256 manifest. Added offline manifest verifier. Registry integrity is transport/package consistency, not independent publisher authentication; review upstream release and notices before accepting. No user PDFs, no editor integration, no runtime assets installed. Scripts syntax checked in isolation only; npm/tar acquisition and actual asset verification not executed here. Next B.2 acquire distribution, inspect licenses/options, test isolated browser harness and network denial. Production and preview unchanged.

Commands from repository root:
```
node scripts/acquire-prose-pdfjs.mjs
node scripts/verify-prose-pdfjs.mjs
```
Review generated files before committing; do not run acquisition in an untrusted checkout. Do not enable PDF import until browser isolation and malformed/encrypted/cancellation tests pass.
