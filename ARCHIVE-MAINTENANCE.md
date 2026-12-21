# Archive maintenance

- Cloudflare Pages: `sh build-pages.sh`; output directory: `dist`.
- Run `node --test tests/archive-catalog.test.cjs` and then build before publishing.
- The visitor app loads the lightweight `dist/catalog.json`. The build moves embedded images out of the catalog and the HTML fallback into content-addressed files.
- The editor reads `works.json` from GitHub first. It accepts the original project array and the versioned export with `albums` and `projects`. For album changes, upload the exported **whole** `works.json` to GitHub; do not replace only its projects array.
- Album routes use stable IDs. Deleting an occupied album requires a destination; it moves memberships, including hidden works, and preserves the projects themselves.
- In this public repository, "hidden" means excluded from site navigation, not private. Do not put confidential draft text or media in the repository or the Pages build. The existing editor does not store a GitHub token.
- `archive-app.js` owns routing and interactions; `archive-detail.js` owns detail markup and galleries; `archive-media.js` owns players and error messages. The old D1/R2 API is separate and is not the source of the GitHub-backed editor.
