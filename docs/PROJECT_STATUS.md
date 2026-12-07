# Blogsy V2 status

## v2.0.0 production release

Blogsy V2 is live at [blogsy.poddarji.com](https://blogsy.poddarji.com) on Render Free. The owner confirmed production functional testing passed and approved the release on December 8, 2026. The approved production application baseline includes the public SEO correction and Google sign-in branding through [PR #3](https://github.com/abhishek-kr01/Blogsy/pull/3). The release documentation carries the same application code.

The 15 launch articles were published through Studio. Independent anonymous checks verified all 15 public pages, on-site search, the sitemap, five category pages, 31 tag pages, and 22 public images, along with article SEO and sharing metadata. [Release notes](RELEASE_NOTES.md) · [Operations and recovery](technical/M8_RELEASE_READINESS.md)

The milestone records below preserve the observations and open items from the time each milestone was reviewed. The current operations follow-up remains separate from the approved production release.

## M0 foundation

**M0 is complete on `dev`.** The approved foundation and its three review remediations are in [`ac5ad34`](https://github.com/abhishek-kr01/Blogsy/commit/ac5ad340cbb11682aaa8663a286aaedf81a82bf8). Hosted Foundation CI passed on [`5a5715c`](https://github.com/abhishek-kr01/Blogsy/commit/5a5715c2d46eb6aa4eceae78e5a77ddbe074a879), including 14 unit, 8 integration, and 4 Playwright tests. [Hosted run](https://github.com/abhishek-kr01/Blogsy/actions/runs/47193823803)

Local `dev` tracks `origin/dev`. Local `main`, GitHub `main`, and the published annotated `v1.0.0` tag resolve to the V1 commit `ff85d55`. GitHub recorded Vercel previews for the dev pushes and retained the existing V1 production deployment records.

- Three npm workspaces, one root lockfile, strict TypeScript, lint, formatting, and GitHub Actions checks.
- Express custom server and Next.js route groups on the same origin.
- Environment isolation, structured errors and request logging, live and ready health probes, and a shared API contract.
- Minimal theme and component primitives for the design handoff.
- All six supplied specifications copied with their original bytes.

## M0 review remediation

- Readiness now cancels stalled MongoDB pings at the one-second probe deadline or on shutdown. Concurrent callers share a probe, and later probes can recover.
- The server closes development WebSockets during shutdown and lets active HTTP responses finish before cleaning up Next.js and MongoDB.
- Startup validates MongoDB ports and options with the native driver before listening. Invalid settings produce a sanitized error.

See the [verification record](technical/FOUNDATION_VERIFICATION.md) for the M0 Git and CI evidence.

## M1A design system

**M1A is complete on `dev`.** The approved design system and its three review fixes are in [`14f0281`](https://github.com/abhishek-kr01/Blogsy/commit/14f02811c55a8de150c1731d5b33c2ae71074b8f). All configured hosted checks passed. The local regression suite passed 42 unit, 8 integration, and 12 Chromium tests, including four axe scans. [Hosted Foundation CI](https://github.com/abhishek-kr01/Blogsy/actions/runs/47377026689)

The [M1A implementation record](design/M1A_IMPLEMENTATION.md) tracks the Stitch references, component inventory, and verification limits. Cross-browser and manual screen-reader checks remain pending.

## M1B application shells

**M1B is complete on `dev`.** All 71 local tests passed, and Foundation CI passed on the [M1B correction commit](https://github.com/abhishek-kr01/Blogsy/commit/32ab32b3cc4302b844b1cdcd7ba3e1fc5fe07a36). The [M1B implementation record](design/M1B_IMPLEMENTATION.md) documents route availability, Stitch references, and verification. [Hosted Foundation CI](https://github.com/abhishek-kr01/Blogsy/actions/runs/47389915124)

## M1C experience integration

**M1C is complete on `dev`.** The representative experiences and final review correction are in [`641ead6`](https://github.com/abhishek-kr01/Blogsy/commit/641ead6272d813444fc1040df7e5ff8ef4e7df78). All configured hosted checks passed. The full local regression suite passed 79 tests, and 12 focused checks passed across Chromium, Firefox, and WebKit. The [M1C implementation record](design/M1C_IMPLEMENTATION.md) documents production availability, design evidence, and verification limits. [Hosted Foundation CI](https://github.com/abhishek-kr01/Blogsy/actions/runs/47406439280)

## M1 experience foundation

**M1 is complete on `dev`.** M1A established the design system, M1B added the responsive application shells and navigation, and M1C integrated representative experiences and shared states. The review verified production route restrictions and preserved the main-only deployment configuration.

Manual screen-reader, native picker popup, and actual Safari and mobile-device checks remain release-readiness work. Original Stitch screenshots were unavailable, and the locally rendered references used suppressed remote fonts and imagery.

## M2A accounts and core authentication

**M2A is complete on `dev`.** The reviewed implementation includes reader registration, email verification and recovery, server-side sessions and sign-out, request protection, durable authentication email, and verified reader access to My Library. All hosted Foundation CI gates passed for the implementation commit. The [M2A implementation record](technical/M2A_IMPLEMENTATION.md) documents the security corrections, 96 local tests, and outstanding release verification. [Implementation commit](https://github.com/abhishek-kr01/Blogsy/commit/f063fb4b8cc94dae21d2be3c6cad1a209c6c37d1) · [Hosted Foundation CI](https://github.com/abhishek-kr01/Blogsy/actions/runs/47422079274)

## M2B Google authentication and account management

**M2B is complete on `dev`.** The reviewed implementation adds protected reader settings, owned session management, recent proof for sensitive changes, password and verified email changes, explicit Google linking and sign-in, and durable reader deletion. All hosted Foundation CI gates passed. The [M2B implementation record](technical/M2B_IMPLEMENTATION.md) documents the security review, 103 local tests, and open release verification. [Implementation commit](https://github.com/abhishek-kr01/Blogsy/commit/561a9398880cb9808a22038bca8b152dc274d697) · [Hosted Foundation CI](https://github.com/abhishek-kr01/Blogsy/actions/runs/47488506782)

## M2C administrator security and Studio authorization

**M2C is complete on `dev`.** The reviewed implementation adds controlled owner provisioning and offline recovery, mandatory MFA and single-use recovery codes, privileged sessions, sensitive-action proof, and server-authorized Studio access. All configured hosted gates passed on the implementation commit, and all 111 local tests passed. The [M2C implementation record](technical/M2C_IMPLEMENTATION.md) describes the final security correction, verification and operating limits. [Implementation commit](https://github.com/abhishek-kr01/Blogsy/commit/6689ceef2b22047ffbca591d66dc265b29555e59) · [Hosted Foundation CI](https://github.com/abhishek-kr01/Blogsy/actions/runs/47501803863)

## M2 identity and access

**M2 is complete on `dev`.** M2A, M2B and M2C meet the PRD and SDD identity exit criteria. Review and regression checks covered reader identity and account recovery, Google OIDC and explicit linking, enforced reader ownership, opaque reader and administrator sessions, mandatory administrator MFA, offline owner recovery, and server-side Studio authorization.

Release readiness still requires live Atlas, Google sign-in and recent proof, Resend sender-domain and inbox verification, Render ingress and memory sizing, physical authenticator checks, managed backup restoration, restore-safe deletion, manual assistive-technology checks, and actual Safari and mobile-device testing. Avatar upload and feature-dependent deletion cleanup remain with their scheduled milestones.

## M3A editorial foundation

**M3A is complete on `dev`.** The reviewed foundation adds private Tiptap drafts, autosave and checkpoints, draft slug reservations, and taxonomy management behind Studio MFA. Final review corrected checkpoint retries and formatted soft-break handling. All 120 local tests and the hosted Foundation CI gates passed. The [implementation record](technical/M3A_IMPLEMENTATION.md) covers verification and deferred work. M3B media and private previews and M3C publishing remain planned. [Implementation commit](https://github.com/abhishek-kr01/Blogsy/commit/086ddfd7d9d1e770018d8b6f08f57cde136e3c13) · [Hosted Foundation CI](https://github.com/abhishek-kr01/Blogsy/actions/runs/47506095537)

## M3B private media and article preview

**M3B is complete on `dev`.** The implementation passed final security review, 134 local tests, a production-mode smoke run and all hosted Foundation CI gates. Hosted logs confirm 56 unit, 46 replica-set integration and 32 Chromium tests. The [implementation record](technical/M3B_IMPLEMENTATION.md) covers the review, benchmark, and outstanding live R2 and Render sizing checks. Publication, article-media promotion and public discovery remain M3C work. [Implementation commit](https://github.com/abhishek-kr01/Blogsy/commit/04aad1c1c9c4288227b6086590ddcbdbc4ed60a3) · [Hosted Foundation CI](https://github.com/abhishek-kr01/Blogsy/actions/runs/47511299701)

## M3C publication and public reading

**M3C is complete on `dev`.** The implementation and approved architecture changes passed final review. Private R2 serves derivatives through the application's live-reference gate. The separate public bucket, CDN promotion and CDN retraction remain deferred until measurements justify them. All 138 local tests and the local production smoke passed. Hosted Foundation CI confirmed 56 unit, 50 MongoDB replica-set integration and 32 Chromium tests. [Implementation commit](https://github.com/abhishek-kr01/Blogsy/commit/c2a72f711bae4f1f161ca4be7cd1504ff0a2a082) · [Hosted Foundation CI](https://github.com/abhishek-kr01/Blogsy/actions/runs/47516806173) · [Implementation record](technical/M3C_IMPLEMENTATION.md)

## M3 publishing

**M3 is complete on `dev`.** M3A, M3B and M3C meet the milestone criteria for private editorial work, taxonomy and series, authenticated media and draft preview, secure owner publishing, guest reading and SEO. Review and tests covered publication, live updates, withdrawal, and the protection of drafts and unpublished media.

Release verification still requires live isolated R2, Render memory and egress sizing, bandwidth and staging latency measurements, actual Safari and mobile-device testing, and manual assistive-technology checks. Existing provider and recovery requirements remain open.

## M4 reader community

**M4 is complete on `dev`.** Final review verified reader ownership, private opt-in history, published-article visibility, first-comment approval, MFA-only moderation, and resumable account-deletion cleanup. The review also corrected commenter trust so approving an edit cannot undo a revocation. All configured hosted Foundation CI gates passed, including 56 unit, 53 MongoDB replica-set integration and 32 Chromium tests. [Implementation commit](https://github.com/abhishek-kr01/Blogsy/commit/dafcc5cf1cbeee44072edfbdfcd596e2b9849eaf) · [Hosted Foundation CI](https://github.com/abhishek-kr01/Blogsy/actions/runs/47547599691) · [Implementation record](technical/M4_IMPLEMENTATION.md)

Live-provider, performance, manual assistive-technology and actual-device checks remain open for release verification.

## M5 feedback and communication

**M5 is complete on `dev`.** Final review covered feedback and notification privacy, Studio MFA, newsletter consent and delivery, and account deletion. All hosted Foundation CI gates passed, including 56 unit, 56 replica-set integration and 34 Chromium tests. [Implementation commit](https://github.com/abhishek-kr01/Blogsy/commit/1e791ab63e160dad48b58f98a01efb931f656a14) · [Hosted Foundation CI](https://github.com/abhishek-kr01/Blogsy/actions/runs/47560588415) · [Implementation record](technical/M5_IMPLEMENTATION.md)

Release verification still requires live Resend sender and inbox delivery checks, webhook replay and failure handling, and inbox one-click unsubscribe. Manual accessibility and physical-device checks remain open.

## M6 advanced publishing and AI

**M6 is complete on `dev`.** Final review covered scheduled publication and retry fencing, revision restoration, Trash and shared-media cleanup, idempotent idea conversion, and Studio-only Gemini assistance. Hosted Foundation CI passed all gates, including 57 unit, 60 MongoDB replica-set integration and 34 Chromium tests. [Implementation commit](https://github.com/abhishek-kr01/Blogsy/commit/a14bb2147384f0a35e1f9abad565c161b312c0aa) · [Hosted Foundation CI](https://github.com/abhishek-kr01/Blogsy/actions/runs/47566924239) · [Implementation record](technical/M6_IMPLEMENTATION.md)

Live Gemini verification remains open for release. It covers the selected model with a scoped key, structured and plain-text results, quota and timeout behavior, latency and billing. Existing live-provider, manual accessibility and physical-device checks remain open.

## M7 administration and analytics

**M7 is complete on `dev`.** The focused review confirmed the Studio overview, reader administration, aggregate analytics, publication settings, activity and job controls. It also corrected a race between Studio and worker reconciliation that could leave campaign status stale. The 155-test local suite and hosted Foundation CI passed. [Implementation commit](https://github.com/abhishek-kr01/Blogsy/commit/94d1e91c6d2e71da668ac8fd91c18c2052a12334) · [Hosted Foundation CI](https://github.com/abhishek-kr01/Blogsy/actions/runs/47576579063) · [Implementation record](technical/M7_IMPLEMENTATION.md)

## M8 release readiness

**M8 local verification closed and V2 is released.** The approved local baseline passed 155 regression tests, the production build and dependency audit. The later targeted fixes, local smoke checks, fixture backup restoration and tagged V1 rollback drill remain documented in the [M8 verification record](technical/M8_RELEASE_READINESS.md). The owner completed production functional testing and approved the release.

## Operations follow-up

- **Recovery.** Rehearse a representative managed Atlas and R2 restore in isolation, reapply deletion and consent records, and verify owner recovery and provider reconciliation before restoring traffic.
- **Operational evidence.** Retain granular provider and callback evidence when available. Measure Render Free memory, egress, latency and delayed job recovery under representative load. Keep development workers off the production Atlas database.
- **Accessibility and devices.** Record separate manual assistive-technology, actual Safari and physical mobile device checks. The pre-release WebKit findings remain useful test cases.
- **Privacy.** Maintain owner-approved policy, retention and backup practices as the publication grows.

The [v1.0.0 tag](https://github.com/abhishek-kr01/Blogsy/tree/v1.0.0) preserves the V1 source and history.
