# FEK evidence index (V8.4 preview)

Free, no keys and no user/project addresses stored. The browser resolves FEK references from the exact TEE point records and e-Poleodomia metadata (tables 28/29). The publicly documented National Printing House API exposes PDFs but does not currently return CORS headers for GitHub Pages; therefore document text is extracted at build time.

Run from repository root:
```sh
python3 tools/update_fek_index.py --reuse --embed index.html
# OCR when Tesseract Greek is available:
python3 tools/update_fek_index.py --reuse --ocr --embed index.html
```

Dependencies: Python 3.9+, poppler-utils; for OCR tesseract-ocr and tesseract-ocr-ell. Greek OCR is limited to scans of at most 20 pages. Keep the source list bounded and use the documented ET rate limits.

The index is **not comprehensive**. It contains exact official gazette IDs listed in tools/fek-sources.json, independently downloaded with a SHA-256 hash. Keyword leads and OCR are not legal determinations; the app must not infer authorization or absence of authorization from them. In particular, general statutory language or old G.P.S. incentive areas do not prove a modern zone adopted under article 196(6) of Law 5306/2026.

Possible scheduled GitHub Actions update uses standard runners for this public repository, without paid API keys. The draft below is deliberately not activated. It updates an explicit list plus a bounded discovery query for recent GIS metadata, not the whole national corpus. Expanding the exact-source list requires an authoritative current source for plans, and reviewed local rules plus parcel geometry and design conditions before budget inclusion. The app remains usable as a single HTML document.
