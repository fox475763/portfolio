#!/bin/sh
set -eu
mkdir -p dist
cp index.html ilsan-v113.html archive-seed.json works.json admin.html admin.js case-studies.js _routes.json _headers dist/
if [ -d assets ]; then cp -R assets dist/; fi
node build-catalog.cjs
