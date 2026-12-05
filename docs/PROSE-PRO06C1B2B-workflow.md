# PROSE-PRO06C.1B.2B — Independent artifact verification and owner installation handoff

PR 48 merged f14dcb7d228e83cef56404ede7a8b2f45ed21aac. No sidebar or editor changes. Retrieved artifact 15876694971 from successful run 47402695079. Independently verified ZIP SHA-256 f0620a4419c8986be64f6f1947a19d15b03bb81fb034a9a65509782cc83a1187, compressed 9529987 bytes, expanded 37711790 bytes, 571 entries including manifest; all 570 manifest-listed files match byte size and SHA-256. package.json version 6.5.438 and Apache-2.0; root LICENSE and cmaps, iccs, standard_fonts, wasm license files present; legal review not complete. No vendor entries on main. Current connector supports UTF-8 file writes but no direct bulk binary artifact-to-tree transfer; installation requires owner Git checkout or separately authorized bulk commit mechanism. Do not represent candidate as installed.

Added receipt verification and read-only manually dispatched staging workflow, pinned Actions SHAs from successful acquisition run. No repository-write credentials or deployment. Receipt verifies registry integrity and count in addition to existing per-file checks; not independent publisher authentication or browser security certification. Workflow not executed yet.

Owner installation after merging this PR, from trusted repository checkout, with clean working tree:
```sh
git switch main
git pull --ff-only
git switch -c feature/prose-pdfjs-6.5.438-vendor
node scripts/acquire-prose-pdfjs.mjs
node scripts/verify-prose-pdfjs.mjs
node scripts/verify-prose-pdfjs-receipt.mjs
git add -- Protools/shared/vendor/pdfjs/6.5.438
git diff --cached --stat
git commit -m "Vendor verified PDF.js 6.5.438 distribution"
git push -u origin feature/prose-pdfjs-6.5.438-vendor
gh pr create --base main --head feature/prose-pdfjs-6.5.438-vendor --title "PROSE PDF.js verified vendor distribution" --body "Pinned distribution; integrity verification passed; no editor integration."
```
Review all licenses and contents before committing. If any command fails stop; do not overwrite a preexisting vendor directory. Next B.3 isolated browser harness, network denial and malformed PDF tests before enabling import.
