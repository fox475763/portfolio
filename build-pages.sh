#!/bin/sh
set -eu
mkdir -p dist
cp index.html ilsan-v113.html archive-seed.json works.json admin.html admin.js case-studies.js _routes.json _headers dist/
if [ -d assets ]; then cp -R assets dist/; fi
# Cloudflare usually installs package.json automatically. A fresh local checkout
# uses the same locked dependency when the PDF renderer is not present yet.
if [ ! -f node_modules/pdfjs-dist/legacy/build/pdf.min.mjs ]; then
  npm ci --omit=optional --ignore-scripts --no-audit --no-fund
fi
pdfjs=dist/assets/pdfjs
mkdir -p "$pdfjs"
cp node_modules/pdfjs-dist/legacy/build/pdf.min.mjs node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs node_modules/pdfjs-dist/LICENSE "$pdfjs/"
for dir in cmaps standard_fonts iccs; do
  if [ -d "node_modules/pdfjs-dist/$dir" ]; then cp -R "node_modules/pdfjs-dist/$dir" "$pdfjs/"; fi
done
node build-catalog.cjs
