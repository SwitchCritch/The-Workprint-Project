# The Workprint Project
A static personal film catalogue. No backend or authentication. Cloudflare Pages: framework None, no build command, output directory public. Cloudflare Workers: deploy with npx wrangler deploy (static assets configured in wrangler.jsonc). Preview locally: python -m http.server 8000 --directory public.

## Editing the catalogue
Edit public/collection.json, a JSON array. Each record has a unique id, title, year (number or null), category (one of the eight exact category labels), version, runtime, format, quality (integer 1–5 or null if unknown), notes, and added (YYYY-MM-DD). Append new entries; same-date newest entries can be placed first. Multiple versions of the same film can have different ids. Do not add private details, media files or download links.
News: edit public/news.json, a JSON array of objects with title, body and date (YYYY-MM-DD).
The previous code is preserved in archive-before-catalogue-rebuild. The new catalogue starts empty; previous external database contents are not migrated.
