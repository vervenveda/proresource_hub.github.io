# PROSE-PRO06C.1A — Local PDF architecture audit
Date: 2026-12-04. Owner prioritizes PDF as most frequent document format. Documentation-only; no executable changes.

## Source inventory
Recursive main tree returned 280 entries, not truncated. No PDF/OCR-named engine or packaged PDF.js distribution identified. Targeted source scan found no PDF parser/OCR markers in Atlas Evidence Analysis (c68bad745fd6e07baebb3507942b565426a52944), Evidence Citation Studio core (36b3e143bcafdb966a8416ea43eb1ab117007c26), KhaeClean (89db929c9a1d0074537ff45b66eaeddf41cbd83e), KhaeZip (d0931ef214e5f4e18e74905a78631cfc1272a209). This is not an exhaustive audit of every ecosystem repository.
PROSE core 32ec160c4d1e63e2f38091be2ddc136f6352bae3: Print/PDF buttons at lines 1726,2166; window.print handlers at 4598,4879. Preview fb12bbc345a2b0b72135fd27a5cfd7fa6505a113: TXT/HTML/DOCX file input and explicit PDF unsupported message. SixBit shared raster and DOCX modules supply reusable image validation but not PDF decoding. Existing DOCX reverse import repository tests passed; live round-trip remains pending.

## Engine decision (candidate, not installed)
Prefer locally vendored Mozilla PDF.js distribution, Apache-2.0 license and notices to be verified at acquisition. Upstream releases page observed v6.5.438 as latest displayed on 2026-12-04; verify exact current release, package integrity, licenses, browser compatibility and security advisories again before pinning. Do not use CDN or write a partial regex PDF parser.
Sources:
- https://github.com/mozilla/pdf.js/releases
- https://mozilla.github.io/pdf.js/getting_started/
- https://mozilla.github.io/pdf.js/api/draft/module-pdfjsLib.html
- https://github.com/mozilla/pdf.js/security/advisories/GHSA-wgrm-67xf-hhpq (CVE-2024-4367)
- https://github.com/mozilla/pdf.js/security/advisories/GHSA-hq66-cqwq-w95j (CVE-2026-16633, published July 28 2026, patched 6.2.108 per advisory)

## Isolation and security contract
Use local File/Uint8Array input only. Pin matched display/worker, CMaps, standard fonts, required WASM/other data with manifest hashes; no remote fallback. Prefer dedicated isolated origin or sandboxed processing context with restrictive CSP and no access to PROSE localStorage, narrowly validated messaging; disable document scripting, actions, external links/fetches, forms/XFA and eval where supported; confirm actual options in pinned API rather than assume flags. No arbitrary HTML from PDF. No telemetry or upload. Audit network requests including worker and asset loads; offline acceptance requires locally cached complete assets and offline test. Cancel/destroy tasks on timeout, error or document change. Proposed initial 12 MiB input, 100 pages, 250k extracted characters, 20 MP raster cap and existing PROSE storage limits; explicit user range selection for larger documents later. These are proposed limits, not implemented. Password-protected files initially report unsupported without storing credentials; malformed files fail without mutating current document. Keep original source immutable; source SHA-256 and page references are provenance, not authenticity.

## Phases
C.1B: acquire and verify pinned distribution, license notices, reproducible manifest, isolated worker harness; no editor integration until gate passes. Test synthetic text PDF, malformed PDF, encrypted PDF, worker mismatch, cancellation, network denial and browser compatibility.
C.1C: text extraction via page APIs; safe text nodes, reading order approximation, page markers, distinguish empty/scanned pages, no fabricated OCR. Preview import only with document identity and conservative storage preflight.
C.1D: supported image extraction via reviewed operator/resource APIs and SixBit; distinguish extracted original from decoded/re-encoded raster; never claim exact binary preservation if transformed.
C.1E: original-page viewing mode, bounded canvas rendering, no active PDF content, no automatic archival duplication.
C.1F: approximate formatting and geometry reconstruction, multi-column and tables explicit limitations.
C.2: local OCR candidate and separately pinned worker/model assets; confidence and manual review, no remote fallback.
C.3: audit existing browser print/PDF path then refine page breaks, headers and margins.
C.4: complete text/image/scan/export regression, storage and privacy proof; production promotion only after owner visual approval.
Resume BunLink/KhaeZip after PDF priority series. No changes to existing UI or production in this audit. No runtime tests performed for PDF.
