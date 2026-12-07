# Blogsy v2.0.0

Released December 8, 2026. [Live publication](https://blogsy.poddarji.com)

## Highlights

- Rebuilt Blogsy as a single-author publication with search, categories, tags, series, RSS, sitemap, canonical URLs, and editorial reading layouts.
- Added reader accounts, Google sign-in, My Library, moderated discussions, private feedback, and notifications.
- Added an MFA-protected Studio with a Tiptap editor, autosave and revisions, private media previews, scheduled publication, an ideas workspace, and optional Gemini writing assistance.
- Added consent-based newsletters, manual campaign dispatch, delivery reconciliation, reader management, and aggregate analytics.
- Consolidated the frontend, Express API, and job processor into one Render Web Service using MongoDB Atlas and private Cloudflare R2.

## Production verification

The owner completed production functional testing and approved the release. An anonymous public check confirmed that all 15 inaugural articles returned HTTP 200 and appeared in Blogsy search and the sitemap. All five category pages, 31 tag pages, 15 covers, seven diagrams, and article SEO and sharing metadata passed verification. The homepage shows one featured lead and six latest articles. The requested three articles are marked as featured.

The [project status](PROJECT_STATUS.md) records the production baseline and remaining operations checks. Render Free can delay scheduled work during idle periods. The [recovery runbook](technical/M8_RELEASE_READINESS.md#recovery-and-rollback) covers backup restoration, reconciliation, and rollback.

The initial articles were published through Studio and live in production data. Git retains the application and release documentation. [Compare with v1.0.0](https://github.com/abhishek-kr01/Blogsy/compare/v1.0.0...v2.0.0)
