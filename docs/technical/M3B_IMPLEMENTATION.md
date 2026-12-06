# M3B private media and saved draft preview

Approved starting point on `dev` is `861faff220c8612cd421f4ba6c22f72c891ae1f7`. M3A publication gates remain in place.

M3B passed final review and hosted Foundation CI. [Implementation commit](https://github.com/abhishek-kr01/Blogsy/commit/04aad1c1c9c4288227b6086590ddcbdbc4ed60a3) · [Hosted Foundation CI](https://github.com/abhishek-kr01/Blogsy/actions/runs/47511299701)

## Configuration and storage

Use AWS SDK v3 against `https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com` with region `auto`. Set `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` and `R2_PRIVATE_BUCKET` together. The bucket must be private, with public development URLs and custom public domains disabled. In an authorized isolated environment, create a separate bucket and a bucket-scoped object read/write API token. Use different buckets and keys per environment. Configure server-only secrets through the existing environment configuration and use the existing canonical origin. `R2_PUBLIC_BUCKET` is a reserved, distinct name for M3C. Omitting all four private settings disables storage while the rest of Blogsy remains available.

`@aws-sdk/client-s3` 3.1185.0 provides S3-compatible signed server requests. `sharp` 0.35.6 provides native image decoding and resizing. Both packages use Apache-2.0. `busboy` 1.6.0 parses the bounded multipart stream and `@types/busboy` 1.5.5 supplies TypeScript definitions. Both use MIT. All four are scoped to the server workspace and compatible with the pinned Node 24.20.0 runtime.

`MEDIA_PROVIDER_TIMEOUT_MS` defaults to 5,000 per provider operation and accepts 1,000–15,000. `MEDIA_CONCURRENCY` defaults to one upload and processing slot per server, with a maximum configuration of two. Limits are 10 MiB (10,485,760 bytes) for article or brand images and 2 MiB (2,097,152 bytes) for avatars. The single-file multipart parser admits at most 32 KiB of request overhead and enforces a 15-second intake deadline after role, origin, CSRF and rate checks. Processing uses Sharp with one libvips worker thread per image and its operation cache disabled. Public access, browser storage credentials and public asset promotion are outside this phase.

JPEG, PNG, WebP and AVIF inputs must match the actual decoded format, fit within 32 million pixels and 12,000 pixels on either axis, and contain one frame. Sharp auto-orients, strips metadata and keeps a full-resolution private source in sRGB JPEG at quality 92 for opaque images or in PNG for alpha. This avoids full-resolution AVIF and WebP re-encoding and repeated decoding of the input for each derivative. The stored upload MIME describes the verified input. The private object Content-Type describes the canonical source. Canonical sources are bounded to 48 MiB. WebP derivatives use quality 82 and effort 3. Article and brand derivatives use widths up to 480, 960 and 1600 pixels with a 3200-pixel height cap. The avatar fits inside 256 × 256. Small sources stay at their actual size.

## Lifecycle and references

`mediaAssets` owns random private source and derivative object keys, content checksum, purpose, status and metadata. Derivative dimensions and byte counts are recorded on READY. `mediaReferences` has the unique asset/owner-type/owner-ID/field-key identity and an owner lookup index. Idempotent migrations register both collections. The application records the PROCESSING row and cleanup job before sending objects. A completed upload enters READY only after every write succeeds. Cleanup checks actual references and fences on the asset row. Unreferenced READY assets get a 24-hour grace period. The worker uses the existing claim, lease, attempt and generation fields. Exhausted cleanup remains reviewable.

For confirmed READY asset deletion, cleanup deletes the exact asset-owned keys. For interrupted or uncertain uploads, it replaces image data with private, zero-byte markers at those same keys. The initial upload uses create-only conditional PUT, so a pending upload cannot replace the marker. The keys remain tracked by the failed or deleted asset record. Keep these markers while the late-write risk remains. This conservative treatment avoids claiming an empty read or a delete can prove a timed-out PUT has stopped. No shared transaction exists between MongoDB and R2. [R2 consistency and conditional writes](https://developers.cloudflare.com/r2/reference/consistency/)

Draft saves, duplication, checkpoint creation, revision pruning, series covers, and profile avatar changes update reference records transactionally. Attachment writes the READY asset guard in the same transaction as the owner record. Revision pruning releases only the expired revision's records. Account deletion removes PROFILE references and queues eligible reader assets. An upload that was already in flight must pass the account and session fence before avatar replacement. A failed replacement leaves the current avatar in place.

## Routes and UI

- `/studio/media` lists private assets, accepts uploads, edits alt text and caption, shows usage and requests reference-aware deletion.
- The Studio editor shares the picker for image nodes, cover and SEO social images. Series settings use the same picker for cover references. Stored draft JSON uses asset IDs. Neutral render artifacts carry ID placeholders, and private preview resolves only validated references. Existing version 1 drafts load with empty media fields.
- `/studio/articles/[id]/preview` presents the saved draft version and independently requires MFA at both the Next.js and API boundaries. It uses the shared editorial layout and private same-origin image delivery. The editor offers preview after local changes have been saved. Next.js optimization accepts only bundled static paths, and private assets use direct delivery.
- My Library settings supports private avatar upload, replacement and removal. The delivery endpoint requires the active avatar to belong to the current verified reader. Public discussion attribution remains future work.

The [media API contract](m3b-media.openapi.json) documents five library operations, three avatar operations and the preview operation. Draft updates accept optional `coverAssetId`, `coverAlt` and `seo.socialAssetId`. Series accepts optional `coverAssetId`. Inline images are `assetImage` nodes with only `assetId`, `alt` and `caption`.

## Stitch references

Inspected 15 HTML exports from the approved project. The Stitch private preview family is EDT-04. The approved screen inventory maps the route under EDT-03. Original screenshot and remote asset comparison remains open.

| Frame                                                                               | Node                        |
| ----------------------------------------------------------------------------------- | --------------------------- |
| MED-01 — Media Library — Desktop — Light — Fresh Empty                              | `node_7897390240730675720`  |
| MED-01 — Media Library — Mobile — Light — Ready Private Asset                       | `node_9020032064457554922`  |
| MED-02 — Media Picker Upload And Details — Desktop — Light — Picker Existing Assets | `node_1560207856044388991`  |
| MED-02 — Media Picker Upload And Details — Mobile — Light — Picker Existing Assets  | `node_8614825347007800145`  |
| EDT-04 — Draft Preview — Desktop — Light                                            | `node_18408018242499206370` |
| EDT-04 — Draft Preview — Mobile — Dark                                              | `node_1631806842735404689`  |
| EDT-02 — New Article Writing — Desktop — Light                                      | `node_15639526177446757770` |
| EDT-09 — Editor Metadata And SEO — Desktop — Light — Default Metadata Panel         | `node_10246915554917862808` |
| ART-01 — Article Reading — Mobile — Dark                                            | `node_5575599736735628569`  |
| LIB-07 — Reader Account Settings — Desktop — Light — Avatar Selection               | `node_10938364276233751488` |
| LIB-07 — Reader Account Settings — Mobile — Dark — Avatar Updated                   | `node_4681657762078165173`  |
| DS-02 — Controls & Forms — Desktop — Light                                          | `node_733819193425569751`   |
| DS-03 — Editorial & Reading Components — Desktop — Light                            | `node_10726762127631561773` |
| DS-06 — Overlays & System Feedback — Desktop — Light                                | `node_6847456492831688268`  |
| DS-08 — Editor, Media & Publishing Patterns — Desktop — Light                       | `node_16127073409686971184` |

## Verification and M3C handoff

### Image-processing benchmark

The original 12 MP JPEG test took about 1.7 seconds at 223 MiB total process RSS, including fixture generation. The final review benchmark sends 8000 × 4000 synthetic opaque images through the built Windows application with isolated MongoDB, in-memory storage, normal authenticated requests and the durable job loop active. Fixture generation runs outside the measured server. The server used Node 24.20.0, Sharp 0.35.6, libvips 8.18.8, one upload slot, one libvips thread and a disabled Sharp operation cache.

| Input | Input bytes | Baseline RSS (MiB) | Peak RSS (MiB) | Request time (ms) |
| ----- | ----------: | -----------------: | -------------: | ----------------: |
| JPEG  |      549243 |              170.3 |          366.7 |               732 |
| PNG   |     4601200 |              175.1 |          389.8 |               718 |
| WebP  |      291706 |              141.6 |          546.0 |               882 |
| AVIF  |      239736 |              146.3 |          669.1 |              1482 |

Each successful upload generated 480 × 240, 960 × 480 and 1600 × 800 derivatives. The concurrent PNG case admitted one of three requests and declined the other two with HTTP 429 before parsing their upload bodies. Full-size AVIF re-encoding previously reached 1394.1 MiB and took 29.9 seconds on the same Windows setup. These figures are process RSS, including warm-up and background activity. Keep one slot for deployment evaluation. Verify headroom under the selected Linux/Render plan with alpha images and representative traffic before enabling live uploads.

### Final security and regression checks

Local verification passed on Node 24.20.0 and Windows with 56 unit tests, 46 integration tests on an isolated MongoDB 8.0.4 replica set, and 32 Chromium Playwright tests. The M3B files passed formatting. ESLint, strict TypeScript, the production build and the npm audit passed. The audit found zero vulnerabilities. The production smoke verified startup, both health endpoints, secure cookies, MFA-gated Studio and preview, no-store headers, denial of public draft and media routes, isolation of the editor bundle and successful graceful shutdown. With test storage explicitly requested, production reported private storage unavailable.

The two P1 findings were full-size AVIF re-encoding memory pressure and a late provider commit race after cleanup. The review also addressed P2 findings for already-disconnected multipart requests, early orphan jobs and incomplete reference-conflict details. Integration evidence covers malformed multipart intake and a disconnected client, expired worker leases, a delayed conditional PUT, attachment versus deletion, account deletion versus in-flight replacement, and expired, revoked or insufficiently assured sessions. Image tests cover animation rejection and orientation normalization.

The hosted Linux run passed Gitleaks, clean installation, dependency audit, formatting, ESLint, strict TypeScript, 56 unit tests, 46 isolated MongoDB replica-set integration tests, production build and 32 Chromium tests. The `dev` workflow runs verification only, and GitHub returned no deployment record for the implementation SHA.

Run the isolated local suite with the existing `BLOGSY_TEST_MONGODB_URI`. Playwright enables the bounded in-memory adapter on the loopback test replica set. The Chromium journeys cover keyboard upload and image selection, the Studio pickers, saved draft reload and preview, referenced and unreferenced deletion, and reader avatar replacement and removal. The suite exercised 29 axe scans, including new scans of the desktop library and dark mobile preview. Synthetic captures are retained locally in the ignored `.pw-browsers/m3b-evidence` folder. Screenshot comparisons with original Stitch assets, manual assistive-technology checks and actual-device verification remain open.

This implementation used no live R2 credentials or resources. When isolated credentials are explicitly authorized, verify authenticated upload, generated derivatives and byte retrieval, test unauthenticated denial, then remove the synthetic assets and verify exact object cleanup in the bucket. Validate the Render memory envelope before release. [Cloudflare R2 S3 API compatibility](https://developers.cloudflare.com/r2/api/s3/api/)

M3C must verify required private derivatives before committing publication, establish live article and asset references atomically in MongoDB, then allow delivery through the live visibility gate. A separately configured public bucket and CDN may receive approved derivatives after that commit. Withdrawal must revoke application visibility first, fence promotion and reconcile origin and controlled caches. R2 and MongoDB do not share a transaction. M8 retains live provider, restore and release-readiness verification.

## File inventory

- Added the seven server media modules, the Studio media page, the media library and picker, the editor image node, the saved preview component, reader avatar controls, two test files, this record and the media OpenAPI contract.
- Updated the existing editorial and authentication modules, server startup, shared account and draft contracts, editor and Studio UI, private account settings, request helpers, Next.js configuration, browser journeys, environment example, dependency manifests, project status and decision log.
- The implementation adds 16 files and modifies 31. It removes zero files.
