# Archive maintenance

- Cloudflare Pages: `sh build-pages.sh`; output directory: `dist`.
- Run `npm test` and then build before publishing.
- The visitor app loads the lightweight `dist/catalog.json`. The build moves embedded images out of the catalog and the HTML fallback into content-addressed files.
- Each successful build replaces `dist` with a fresh output directory. Images no longer referenced by the latest public catalog or homepage fallback, and source files removed from the build inputs, are omitted from that release. A failed build leaves the previous output intact. This does not alter Git history, older deployments, or original files.
- The editor reads `works.json` from GitHub first. It accepts the original project array and the versioned export with `albums` and `projects`. For album changes, upload the exported **whole** `works.json` to GitHub; do not replace only its projects array.
- Album routes use stable IDs. Deleting an occupied album requires a destination; it moves memberships, including hidden works, and preserves the projects themselves.
- In this public repository, "hidden" means excluded from site navigation, not private. Do not put confidential draft text or media in the repository or the Pages build. The existing editor does not store a GitHub token.
- `archive-app.js` owns routing and interactions; `archive-detail.js` owns detail markup and galleries; `archive-media.js` owns players and error messages. The old D1/R2 API is separate and is not the source of the GitHub-backed editor.

## PNG/PDF previews

Under **미디어 링크**, select PNG or PDF to create optimized images locally in the browser. New PNG attachments have no watermark and preserve transparency; PDF pages still get watermarked. PNG previews saved before this change must be replaced from the original to remove baked-in watermarks. Apply the edit, then publish the exported catalog as usual. The PNG/PDF originals and original filenames are not exported. PDF conversion uses a locked, self-hosted Mozilla PDF.js build (Apache-2.0), loaded only in the admin when a PDF is selected. The visitor receives only flattened preview images and never loads the renderer as part of navigation. The browser context menu and dragging are blocked only on artwork images; PDF previews retain additional print restrictions, but a web page cannot prevent screenshots or extraction of an image it displays.

Limits: 20 MiB per source file, 24 PDF pages per file, 12 attachments per work, 1,600 pixels per preview edge, 240 KiB per encoded preview and 20 MiB per catalog export. To adjust visibility, use the existing draft control; it is not private storage.
