#!/bin/sh
set -eu
cd "$(dirname "$0")"
# Build from scratch so files from an earlier catalog never enter a new release.
# Keep the previous good dist until the full replacement has been validated.
stage=$(mktemp -d "$PWD/.pages-build.XXXXXX")
output="$stage/site"
cleanup() {
  if [ -d "$stage/previous" ] && [ ! -e dist ]; then
    mv "$stage/previous" dist || { echo "Previous output remains at $stage/previous" >&2; return 1; }
  fi
  rm -rf -- "$stage"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
mkdir "$output"
cp index.html ilsan-v113.html archive-seed.json works.json admin.html admin.js case-studies.js _routes.json _headers "$output/"
cp -R assets "$output/"
# Cloudflare usually installs package.json automatically. A fresh local checkout
# uses the same locked dependency when the PDF renderer is not present yet.
if [ ! -f node_modules/pdfjs-dist/legacy/build/pdf.min.mjs ]; then
  npm ci --omit=optional --ignore-scripts --no-audit --no-fund
fi
pdfjs="$output/assets/pdfjs"
mkdir -p "$pdfjs"
cp node_modules/pdfjs-dist/legacy/build/pdf.min.mjs node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs node_modules/pdfjs-dist/LICENSE "$pdfjs/"
for dir in cmaps standard_fonts iccs; do
  if [ -d "node_modules/pdfjs-dist/$dir" ]; then cp -R "node_modules/pdfjs-dist/$dir" "$pdfjs/"; fi
done
node build-catalog.cjs "$output"
if [ -e dist ]; then mv dist "$stage/previous"; fi
mv "$output" dist
