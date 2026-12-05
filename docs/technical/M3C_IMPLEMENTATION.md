# M3C publication and public reading

M3C started from `52bc97a956cae65ef5e1ad66a1f131dc09774e45` on `dev`. The final review found no material blockers. The reviewed implementation is in [`c2a72f7`](https://github.com/abhishek-kr01/Blogsy/commit/c2a72f711bae4f1f161ca4be7cd1504ff0a2a082).

## Publication and withdrawal

Studio validates the selected saved draft or retained revision, verifies ready private derivatives against the asset records, and commits the immutable publication revision, live projection, canonical slug, aliases, series membership, references, audit entry and idempotent result in one MongoDB transaction. Provider reads happen before the transaction. The transaction uses the administrator MFA session guard and rechecks the draft version, publication generation, taxonomy, slug, assets and references. Safe rendering is shared with draft validation. Required media failures preserve the previous live article.

The working draft and its expected version are independent of live metadata. A publication response can update the Studio live status without rebasing an open editor onto another tab's newer draft. Stable public article links use the current canonical slug. Historical aliases redirect only while the article has a valid live revision. Unpublishing clears the live projection and membership while preserving the private draft and retained revisions.

Taxonomy deactivation and deletion use the same transactional reference check. A private slug stays reserved while a retained revision uses it, and ordinary pruning releases it once no draft or retained revision needs it. Avatar replacement and removal share one pending guard in account settings.

## Delivery and public routes

The owner approved application-gated public delivery from private R2. There is one private bucket per environment. Public media requests load only verified derivative keys from assets referenced by the current committed live revision. The endpoint sets no-store, bounds concurrent downloads, and never serves original files. A shared asset stays eligible while at least one live revision references it. Private uploads, provider timeouts, and uncertain private-write fencing retain their M3B protections.

Public bucket provisioning, CDN promotion, and CDN retraction are deferred until measured traffic, cost or performance justify them. Withdrawal immediately removes new application requests' eligibility after the last live reference is cleared. Copies already downloaded cannot be recalled.

Home, discovery, search, category and tag pages, series, related content, public reading, canonical redirects, metadata and feeds use validated live data. The article body is rendered server-side. Search uses a MongoDB text index on the live projection. The [OpenAPI contract](m3c-publication.openapi.yml) covers public queries, media, publish, unpublish, and series order. The web surface also serves `/sitemap.xml`, `/robots.txt`, and `/rss.xml`.

## Design and remaining verification

Reviewed 16 HTML exports from the existing Stitch project, including homepage `node_13998680456616849111`, discovery `node_7660108680760752317`, search `node_586025762164780457`, mobile reading `node_5575599736735628569`, Publish confirmation `node_4657138570557693423`, Unpublish confirmation `node_16101959264410218962`, series order `node_9581500786949660143`, and Studio overview `node_3957086321119630536`. Original screenshot comparison and physical-device or assistive-technology verification remain open.

The complete local suite passed 56 unit tests, 50 integration tests on an isolated MongoDB replica set and 32 Chromium Playwright tests. The browser journey verified publication, JavaScript-disabled reading and discovery, live update, a true 308 alias, withdrawal, and preservation of local edits after a competing save. The suite ran a new axe scan on the published reading page in addition to existing coverage. Formatting passed for tracked and M3C files, ESLint and strict TypeScript passed, and the npm audit found zero vulnerabilities.

The local production build and smoke test passed. The smoke verified startup, health endpoints, secure owner access, production rejection of the test media adapter, server-rendered article metadata, public withdrawal, editor-bundle isolation and graceful shutdown.

Live isolated R2, Render memory and outbound bandwidth, representative staging latency, and release operations remain to be verified. Local deterministic test storage does not validate R2 behavior or hosted performance. The existing M4–M8 roadmap remains in scope for its scheduled milestones.

## Final review

The review traced publish, live update and withdrawal through the transaction and the public read path. It checked the committed live reference gate, retained private references, administrator MFA and cache controls. The existing integration and browser results cover the autosave conflict, taxonomy and slug retention, and avatar request ordering. The review clarified the SDD withdrawal policy to distinguish visibility from private retention. Application code was unchanged during the final review, so the 138-test evidence still applies.

The first hosted run stopped at a Gitleaks false positive on the SDD list of R2 environment variable names. The follow-up describes the settings and points to `.env.example` for the exact names. The secret scanner and its rules were preserved. [Initial hosted run](https://github.com/abhishek-kr01/Blogsy/actions/runs/47516719339)

## Hosted verification and closure

Foundation CI passed on `b3b9b9dc8b236eb515daf8c03a2d52a47ae1a05e`. Clean installation, Gitleaks, dependency audit, formatting, ESLint, strict TypeScript and the production build passed. Hosted logs confirmed 56 unit, 50 isolated MongoDB replica-set integration and 32 Chromium Playwright tests. GitHub recorded zero deployments for the implementation and documentation correction. [Passing hosted run](https://github.com/abhishek-kr01/Blogsy/actions/runs/47516806173)

The PRD and SDD milestone gates for secure owner publishing, guest reading and SEO are satisfied. M3C completes M3 on `dev`. The remaining live provider, performance, device and accessibility checks stay open for release verification.
