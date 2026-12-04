# PROSE-PRO06B.3C.1 — SixBit Bun integration forensic audit

Read-only source comparison; this increment changes documentation only.
Source baseline blob SHA: SixBit_Bun_Studio_index.html f0ccfe6bcdf213090b33b4cecf7643f9f71c8ecc; editorial-suite_core.html 32ec160c4d1e63e2f38091be2ddc136f6352bae3; editingsuite_preview.html cf2e3528a1a9d33f2d46537296c48dcf559c6548.

## Findings
- SixBit lines 367, 386–405, 432–510, 584–619: local Base64, SHA-256 with fallback, raster preflight, SVG sanitizer, conversion, BunLink v4 producer and verifier. Existing window.SixBitBun interface is UI-coupled, not a reusable processing API.
- PROSE core lines 2275, 2397–2435, 3412 onward: separate sanitizer and image insertion, 5 MiB input, 20 MP, 16 images, 1800px resize target (ordinary raster path). GIF and SVG branches differ. Raster checks occur after decoding. Preview DOCX exporter independently inspects PNG/JPEG headers and embeds binary assets.
- SixBit verifier displays mismatch or missing checksum but still exposes download/copy actions. This is not a fail-closed import boundary. Claimed MIME/dimensions and checksum do not establish safe content or authenticity. SVG sanitizer must reject unsafe XML declarations and enforce namespace/element/attribute policy; verify original bytes before sanitization, separately hash transformed bytes. Existing header inspection is partial (e.g. VP8 lossy/AVIF coverage); unknown dimensions must not imply validated dimensions.
- PROSE saves active document, library map and snapshots in localStorage, duplicating inline image data; writes are not atomic. Base64 expansion and quota failures are material. Current image count selector only counts image blocks, not every img. Existing document sanitizer accepts raster data URLs by syntax, not signature/decode validation. Do not raise limits or claim encrypted storage.
- SixBit encoding/hash is not encryption. KhaeZip handoff is separate; ordinary DOCX needs ordinary binary image parts. No network image retrieval.

## Integration contract
Next C.2: extract DOM-independent byte decoding, signature/dimension inspection, SHA-256 and strict BunLink verification into a versioned local shared module with explicit policy parameters. Keep studio UI and editor runtime unchanged initially. Default deny unsupported formats, invalid/missing digest, mismatched length/MIME, excessive bytes/pixels, malformed data. Never trust declared dimensions alone. Test known digest vectors, corrupted/oversize/mislabeled fixtures and valid raster fixtures; no network/storage/UI side effects.
C.3: shared validation and conversion adapter for explicit local PROSE import, preserving current caps (5 MiB, 20 MP, 16 total images; 1800px ordinary raster target), check document identity across async work and storage budget before mutation; no remote fetch. Preserve originals when compatible, ask before lossy conversion/animation flattening. Browser decode and malicious SVG tests required.
C.4: bounded DOCX media relationship recovery, reject external image relationships, path traversal, duplicate parts and excessive decompression; validate bytes via module.
C.5: BunLink import/export, strict verification and separate transformed-output digest; provenance is integrity, not identity or encryption.
C.6: optional KhaeZip encrypted archive handoff, no changes to standard DOCX.
C.7: browser and round-trip fixtures; storage transaction and privacy audit remain release gates.

No executable changes, no runtime tests claimed. Production and approved workspace unchanged. Source inspection only; no live browser proof.
