# Blogsy V2 — Technical Requirements Document (TRD)

| Document control | Details |
|---|---|
| Product / release | Blogsy V2.0 |
| Document version | 1.0 |
| Date | 2 December 2026 |
| Status | Proposed technical baseline — owner review required |
| Product baseline | BLOGSY_V2_PRD_v1.0.md, approved by owner |
| Technical baseline | Technical Discovery, 16 owner selections |
| Next document | System Design Document (SDD) v1.0 |

## 1. Purpose and scope

Define the technology, architecture, security, operational and engineering requirements needed to satisfy the approved PRD. Blogsy is a single-author independent publication with public articles, optional reader accounts, My Library, community discussions, structured feedback, manually sent newsletters and Blogsy Studio. V2 starts fresh on `dev` in the existing repository; V1 remains recoverable and on `main` until release approval. No multi-author workflows, public AI chatbot, RAG, embeddings, vector search, social feeds, paywalls, payment processing or real-time infrastructure. Preserve all PRD functional acceptance criteria; this document does not replace them.

Guiding principle: simple by design, premium by experience, professional by engineering. Prefer one coherent application, one primary datastore, bounded workflows and supported dependencies. Do not add infrastructure simply for portfolio breadth.

## 2. Decisions and baseline reconciliation

| # | Owner selection | TRD treatment |
|---|---|---|
| TD-01 | Migrate to Next.js | App Router, React, TypeScript; supersedes PRD's preferred Vite direction. |
| TD-02 | Same-origin single Node.js deployment with logical client/server separation | Next.js custom HTTP server hosted by Express, subject to foundation validation. |
| TD-03 | MongoDB-backed opaque sessions and secure cookies | No JWT browser storage; server-side revocation. |
| TD-04 | Admin password, sessions and TOTP MFA | Mandatory before any Studio access; recovery and reauthentication required. |
| TD-05 | Tiptap open-source extensions | Structured document source of truth; no paid collaboration. |
| TD-06 | MongoDB-backed durable jobs | Bounded in-process worker with leases and idempotency. |
| TD-07 | Cloudflare R2 | Replaces ImageKit; S3-compatible SDK and proposed Sharp processing. |
| TD-08 | Resend + React Email | Transactional and manual newsletter delivery. |
| TD-09 | Gemini direct SDK | Admin-only writing assistant. |
| TD-10 | npm workspaces | `client`, `server`, `shared`; root lockfile. |
| TD-11 | Proposed publication/revision defaults | Separate draft/live, schedule snapshot, revision retention, 30-day trash. |
| TD-12 | One primary category, multiple tags, at most one ordered series | Enforce on writes and publication. |
| TD-13 | Proposed community/privacy defaults | Two visible levels, first-comment approval, private opt-in history and retention. |
| TD-14 | Render always-running Node.js service | Paid always-on capacity, exact plan pending. |
| TD-15 | Shared development and production resources | **Open reconciliation:** shared provider accounts/cluster, isolated data, credentials, storage and test delivery proposed. Literal shared live data conflicts with approved PRD §13/NFR-10. Owner confirmation required before foundation/release; no shared-live-data implementation authorized by this draft. |
| TD-16 | Comprehensive testing and CI | Unit, API integration, E2E, security, accessibility, performance and release checks. |

The PRD's functional scope is unchanged. Next.js and R2 supersede earlier preferred implementation tools, not product functionality. Mandatory admin TOTP is an approved technical enhancement to AUTH-06/SET-03. Proposed implementation defaults below (including the custom server, Sharp and detailed security limits) are reviewable; exact versions, provider quotas and physical schemas are not yet approved. Preserve PRD environment isolation until TD-15 is reconciled. Record approved changes in a decision log and PRD errata rather than rewriting the approval history.

## 3. Technology stack

| Area | Technology | Requirement |
|---|---|---|
| Runtime | Supported Node.js LTS, npm | Pin one compatible version in package engines, CI and deployment. |
| UI / rendering | Next.js App Router, React, TypeScript | SSR/dynamic server rendering for public content; interactive client islands. |
| HTTP backend | Express, TypeScript | Versioned REST, authorization, domain services; same origin. |
| Database | MongoDB Atlas, Mongoose | One logical database per environment proposed; indexed queries and transactions where needed. |
| Styling | Tailwind CSS, shadcn/ui, Lucide React | Accessible components and shared design tokens. |
| Animation | Motion, CSS | Only purposeful animations and reduced-motion support. |
| Client data | Native fetch, TanStack Query where useful | Avoid duplicating server component fetching; no blanket global state. |
| Forms / validation | React Hook Form, Zod | Shared DTO schemas; backend authoritative. |
| Editor | Tiptap OSS | Necessary extensions only, safe structured content. |
| Charts | Recharts | Simple publication aggregates. |
| Identity | Argon2id, Google OIDC, opaque sessions, TOTP | Server-managed, verified reader identity and MFA for admin. |
| Media | Cloudflare R2, AWS SDK for JavaScript v3, Sharp | Validated uploads, optimized derivatives, private/public access boundaries. |
| Email | Resend, React Email | Confirmed subscription and controlled delivery. |
| AI | `@google/genai` | Configurable supported Gemini model; server credentials. |
| Security / logs | Helmet (Express policies), Pino, rate limiting, Turnstile where useful | CSP compatible with Next.js; no secrets in logs. |
| API | REST, OpenAPI | Stable DTO contracts and HTTP semantics. |
| Testing | Vitest, Supertest, Playwright, axe-core | Test against isolated environments. |
| Tooling | npm workspaces, ESLint, Prettier, GitHub Actions, Docker where useful | Single reproducible lockfile; pinned supported dependency versions. |
| Hosting | Render always-running Node web service; Cloudflare DNS optional | Single service to begin; no separate queue/cache service. |

Exact versions are established by compatibility and vulnerability checks in M0, then locked. No dependency should be added without a real requirement. No Next.js + Vite duplicate builds, Redux, Nx, Turborepo, Redis, BullMQ, Kafka, GraphQL, separate search service or AI orchestration framework.

## 4. Architecture and deployment model

### 4.1 Proposed topology

```text
Browser (guest, reader, admin)
          | HTTPS / same origin
          v
Render always-on Node.js web service
  Express HTTP entry point
    |-- /api/v1/* -> REST routes -> application services
    |-- /health/* -> operational endpoints
    |-- other paths -> Next.js App Router request handler
  Next.js server components -> server-only application services
  Bounded MongoDB job processor -> same application services
          |
          +-- MongoDB Atlas
          +-- Cloudflare R2 (private asset storage)
          +-- Google OIDC
          +-- Resend
          +-- Gemini
```

ARC-01: Retain Express as REST backend; use the Next.js supported custom-server integration, with Express forwarding non-API paths to Next's request handler. Single externally reachable HTTP listener, one origin, one Render web service and one application release. Match API paths before Next fallback; exclude framework streams/static assets from incompatible middleware. Next.js handles page rendering, not an independent duplicate API implementation.

ARC-02: Custom servers have trade-offs: integrated-router optimizations may be lost, and Next.js standalone output cannot be used with a custom server. Use a standard Next production build and compiled server entry, not `output: 'standalone'` or `next start` as a second listener. In M0 verify build/run, development HMR, React Server Component navigation, SSR status/headers, static assets, image handling, streaming and shutdown on the selected runtime. If this architecture fails feasibility checks, document alternatives (native Next handlers with server domain package, or an internal proxy to two processes) and seek owner approval; do not silently remove Express or split hosting. [R1–R2]

ARC-03: Server components call explicitly exported server-only query/application services with the correct actor context, not a loopback HTTP call by default. Express REST and SSR must share authorization and public-visibility logic. Browser code imports shared DTOs only; server package and environment secrets must never enter the client bundle. No database access from client components. Avoid circular client/server workspace dependencies; entry point is in server package and Next app uses a server-only service export.

ARC-04: One MongoDB connection pool per Node runtime, reused by services and jobs; bounded concurrency and timeouts for provider requests. Fail readiness on invalid critical configuration or database unavailability. Graceful shutdown stops claiming jobs, drains bounded active work and closes connections; leases allow recovery from abrupt termination.

ARC-05: Organize by business capabilities, not independent services. Controllers handle transport, services own business rules, Mongoose models handle persistence. Repository abstractions only when useful. Cross-module operations use narrow service interfaces and transactions, not a generic event bus.

## 5. Repository and build requirements

```text
Blogsy/
  client/
    app/                 # Next.js App Router and route groups
    components/
    features/
    lib/                 # browser and server-only adapters separated
    public/
    next.config.ts
    package.json
  server/
    src/
      config/
      modules/          # auth, users, articles, taxonomy, media,
                        # discussions, engagement, feedback, notifications,
                        # newsletter, analytics, ai, settings, audit
      middleware/
      integrations/
      jobs/
      common/
      app.ts            # Express API factory, testable without listener
      server.ts         # composition and Next custom entry
    scripts/            # bootstrap, migration, operational commands
    tests/
    package.json
  shared/
    src/{schemas,types,constants}/
    package.json
  tests/e2e/
  docs/{product,technical,design,planning}/
  .github/workflows/
  package.json
  package-lock.json
  tsconfig.base.json
  .env.example
  README.md
```

ENG-01: Root workspace commands for install, dev, build, start, lint, format check, typecheck, unit/integration/E2E tests, schema/index migrations and admin bootstrap. Use `npm ci` in CI, root lockfile and strict TS. Build shared/server code in dependency order and compile the custom entry separately from Next's build; verify runtime resolution and package exports. Document actual commands after scaffold verification. Use supported module format consistently.

ENG-02: Explicit server-only boundaries and runtime configuration validation. Never place secrets under `NEXT_PUBLIC_` or in generated artifacts. No network/provider calls during a deterministic build unless explicitly required and approved. Tests must fail closed if pointed at production resources.

## 6. Frontend, UX, rendering and SEO

FE-01: Three route groups: public, authenticated My Library, MFA-protected Studio. Shared design tokens, responsive layout and state components. All approved PRD pages remain in scope; exact routes/design are SDD/UI discovery outputs. Keep navigation consolidated, reading uninterrupted by registration and metrics truthful.

FE-02: Render public article title, article body, metadata, taxonomy and canonical link as crawlable server HTML. Dynamic render public data initially (explicit no-store where stale visibility could expose content); add bounded cache/revalidation only after visibility tests. Immutable static assets and versioned public media may be cached. No public caching of personalized, authenticated or private preview responses. Use true 404/redirect HTTP behavior, not just an error component with a misleading 200; verify status before streaming when required.

FE-03: Generate canonical URLs, per-article metadata, Open Graph, Article JSON-LD, XML sitemap, robots directives and RSS. Only live content enters discovery or metadata. RSS via dedicated route or server endpoint; protect private content with actual authorization, not robots rules. Slug redirects resolve only to live content. Verify content available with JavaScript disabled.

FE-04: Tiptap client-only editor with hydration-safe rendering; isolate heavy editor and chart bundles from public reading. Use server components for initial data and TanStack Query for interactive data where useful. Mutations call REST with CSRF protection and invalidate relevant client state. Theme: light/dark/system, no flicker, accessible controls. Use responsive images, fonts with sensible loading, semantic HTML, keyboard support, reduced motion and clear error/empty/validation states.

FE-05: WCAG 2.2 AA target. Core Web Vitals goals LCP ≤2.5 s, INP ≤200 ms, CLS ≤0.1 at p75 when field data exists; lab checks before launch, not a fabricated measured score. Public pages should not download Studio or editor bundles. [R2]

## 7. Identity, sessions and authorization

AUTH-T01: Roles `ADMIN` and `READER`; guest is unauthenticated. One owner provisioned with an explicitly invoked bootstrap command; no default password or public admin creation. Reader registration validates email, stores Argon2id password hash, verifies email ownership. Normalize emails consistently without provider-specific assumptions; unique normalized email index. Allow long passphrases, rate-limit credential attempts and avoid account enumeration. Argon2id parameters benchmarked with supported security guidance and host memory budget.

AUTH-T02: Generate ≥32 random bytes for opaque session tokens; persist only token digest, user ID, timestamps, expiry and assurance level. HttpOnly, Secure production, SameSite=Lax, host-only cookie, path `/`; use `__Host-` prefix in production where supported. Rotate at login, MFA completion and privilege/security changes. Idle 7 days, absolute 30 days are discovery defaults; recommend shorter admin policy as a reviewable operational parameter. TTL index cleans expired records asynchronously; every request enforces expiration, account status, role and MFA independently. Logout revokes session; logout all and password reset revoke applicable sessions. No JWTs/localStorage for credentials.

AUTH-T03: Google OIDC authorization code flow with PKCE, state and nonce; verify issuer, audience, expiration, nonce and provider identity (`sub`). Require verified email for reader account creation/participation. No automatic linking solely on matching email; link with authenticated local ownership proof or verified recovery flow. No Google-only admin login by default. Restrict callback URLs and validate safe same-origin return paths.

AUTH-T04: Mandatory admin TOTP. Enroll only after owner identity bootstrap and password verification; encrypt TOTP secret with server-managed key, show recovery codes once and store only their hashes. Confirm enrollment with valid code. Before MFA completion, short-lived restricted challenge cannot access Studio or privileged APIs. Rate-limit challenges, reject replay within accepted time window, rotate session after success. Single-use recovery codes, audited reset/re-enrollment, revoke sessions when MFA changes. Define offline owner recovery runbook; password reset must not bypass MFA. Reauthenticate for sensitive security changes and destructive operations. No secrets or recovery codes in logs.

AUTH-T05: Verification token single-use 24h, password reset single-use 30m; persist only digest and purpose, atomically consume; rate-limit sends, use neutral responses, never put tokens in logs/referrers. Verify new email before account change and notify old address as appropriate. Support profile, avatar, active-session management, account restriction/deletion, password change. Reader-specific queries must include authenticated owner; suspended readers can still read public pages as guests. All mutations check CSRF via synchronizer token or equivalent verified scheme plus same-origin Origin validation; OAuth callbacks use their own state validation. GET is not used for destructive actions (subscription links land on safe confirmation where feasible; provider-required one-click POST handled separately).

## 8. REST API and security controls

API-T01: `/api/v1` is API contract version, independent of V2 product version. Resource-oriented paths; action endpoints for publish/schedule/restore. Standard success `{success:true,data:...}` and error `{success:false,error:{code,message,details?},requestId}`; proper 201/204/400/401/403/404/409/413/422/429/5xx semantics. No stack traces/provider credentials in responses. OpenAPI covers auth, schemas, errors, pagination and examples. Exact endpoint matrix in SDD.

API-T02: Zod validate path/query/body at trust boundary. Allowlist writable fields; reject oversized bodies, malformed IDs, dangerous sort/filter operators and NoSQL injection. Use bounded pagination (proposed default 20, max 100), stable sort with ID tie-breaker. Use cursor pagination if feed consistency requires it. Idempotent PUT/DELETE for reactions/bookmarks; compare-and-set version for draft edits, job claim and state transitions. Never use client role or ownership claims as authority.

SEC-T01: HTTPS and appropriate security headers, CSP compatible with Next.js and configured media origins, frame protections, MIME sniffing protections, referrer policy. Configure trusted reverse proxy hops explicitly for Render; use validated forwarded scheme/host and rate-limit identity; no wildcard credentialed CORS. Same origin by default. CSRF, XSS, SSRF, open redirect, enumeration and IDOR regression tests. Rate-limit auth, guest forms, comments, reports, media and AI. Use MongoDB atomic counters with TTL if durable abuse counters required; no Redis dependency. Turnstile for selected high-abuse forms, with server verification; not mandatory on every action.

SEC-T02: Dependency/secret scans; patch supported versions; least privilege database credentials and R2 tokens; secure key rotation. Separate business audit from request logs. Never log cookies, tokens, authorization headers, TOTP secrets, reset links, private article content or raw AI prompts by default. Provider webhooks use signature verification, replay protection and durable deduplication.

## 9. Publishing, editor and taxonomy

PUB-T01: Store validated Tiptap JSON as editable source. Use allowlisted node/mark schemas, URL schemes and bounded depth/size. Generate deterministic sanitized public HTML, plain text, headings with unique anchors, reading time and metadata server-side. Safe code syntax highlighting, copy controls, tables, captions and callouts; no arbitrary HTML/script or unrestricted iframe embeds. Use known extensions only; verify OSS license. Render only approved output, not client-supplied HTML. Store document schema version for future migrations, not a V3 indexing pipeline.

PUB-T02: Separate private working draft and live immutable revision pointer; draft autosave does not mutate live content. Validate version on write; debounce autosave around 2 seconds of inactivity, show saving/saved/error, retry without stale overwrite, warn on unsaved navigation. Revision history stores meaningful checkpoints, not every keystroke. Latest 50 ordinary revisions retained plus protected published/scheduled versions; restoring creates editable working state and does not publish. Respect size limits and references. Private preview requires MFA admin access, no-store and noindex; no public preview tokens required.

PUB-T03: Publish via explicit validation and atomic transition of live revision, slug mapping and relevant job/outbox records. Schedule selected immutable revision for future UTC instant; display explicit IANA timezone and disambiguate invalid/ambiguous local times. Editing draft leaves schedule unchanged unless explicitly rescheduled. Unpublish/archive/trash revoke live visibility and cancel incompatible schedules; restore to safe non-public draft. Trash 30 days before eligible cleanup; destructive operation requires confirmation and reference checks. Job retries must not republish cancelled, superseded or removed content. Published article can have private draft and pending scheduled update while remaining live; public state and working/scheduled state distinct. Cache invalidation and visibility tests cover all paths.

PUB-T04: One primary category on publication, multiple unique tags, at most one ordered series. Validate taxonomy references, unique normalized slugs and series membership/order, atomic reorder where necessary. Prevent deletion of referenced taxonomy until reassigned or resolved, including live revision references. Public taxonomy queries expose only live articles. Unique slug reservations including redirects, avoid loops and collisions; redirect only when target live. Ideas are private lightweight records, optional feedback association, converted to draft deliberately.

## 10. MongoDB data architecture

DATA-T01: Use Atlas replica-set capabilities where multi-document transactions are needed. One primary database per environment proposed; no V1 migration. Logical entities below, physical schemas and field/index details in SDD. IDs are opaque externally; timestamps UTC. Use explicit index/migration scripts (idempotent, environment guarded), no destructive auto-sync at production startup. No global fetch-all patterns; use projections, bounded queries and explain checks on critical paths.

| Domain | Logical entities / key constraints |
|---|---|
| Identity | Users (unique normalized email), provider identities (unique issuer+subject), sessions (unique token digest, expiry TTL), purpose-bound auth tokens, MFA recovery state |
| Publishing | Articles (stable ID, working/live/schedule references), revisions, ideas, slug reservations/redirects; publication/date indexes |
| Taxonomy | Categories, tags, series, ordered memberships; unique slugs and article/series constraints |
| Media | Assets, derivatives, references, pending cleanup state; unique object keys |
| Discussions | Comments (article/root/parent/date/status), reports (unique reporter+target) |
| Engagement | Reactions (unique actor+target/type), bookmarks (unique user+article), history (unique user+article, expiry) |
| Communication | Feedback, contact messages, notifications, subscriptions (unique normalized address, consent/status), campaigns, per-recipient delivery (unique campaign+subscriber) |
| Analytics | Article/day aggregates, publication/day aggregates; unique dimensions/day |
| Operations | Settings singleton, activity logs, durable jobs (unique business key, status/runAt/lease indexes) |

DATA-T02: Use atomic updates and transactions for publication, consent-sensitive dispatch preparation, critical counter changes and transactional job creation where a business update requires a job. Never assume TTL executes at exact expiry. Define referential cleanup and anonymization policies explicitly. Backups encrypted/access-restricted; restore test to isolated environment; choose supported Atlas tier and backup cadence before launch. Proposed RPO 24 hours/RTO 4 hours are targets requiring budget/restore validation, not guarantees.

## 11. Media — Cloudflare R2

MED-T01: R2 is S3-compatible object storage, not an image transformation service. Use AWS SDK v3 configured for R2; Sharp for bounded decode/re-encode, dimensions/metadata handling and responsive derivatives (proposed). Keep original if required for editorial reuse, but strip sensitive metadata from public derivatives. Do not add Cloudflare Workers or paid image transformation unless necessary. The initial release uses a private R2 bucket for originals, quarantine and derivatives. The application serves published derivatives through the live-visibility gate. A separate public bucket, CDN promotion and retraction are deferred until observed traffic, cost or performance justify them. For local dev use isolated test buckets or mock storage. No reuse of V1 ImageKit data. [R3–R5]

MED-T02: Authenticate/authorize before accepting upload. Proposed limits 10 MB article image, 2 MB avatar; JPEG, PNG, WebP, AVIF only; validate bytes and decoded dimensions/pixel count; cap memory/concurrency and reject malicious files, SVG and executable payloads. Generate random immutable object keys, do not trust original filename. Start with bounded server upload to private storage to simplify validation; optional presigned PUT only if justified, with server-side post-upload verification before use. Private preview through authenticated endpoint or short-lived signed GET; signed URLs are bearer credentials and not logged. Presigned URLs use R2 S3 endpoint, not public custom domain. [R4]

MED-T03: Before publication verify the required private derivatives; failure must leave the previous live state intact. Use stable application URLs and authorize every public derivative response against committed live references. Apply no-store to visibility-dependent responses, and reconcile partial private storage effects. Protect private drafts from public access even if guessed. Public images already released cannot be guaranteed to disappear from third-party caches or copies; remove/revoke origin and purge controlled caches where appropriate. Safe delete checks live, draft, scheduled and protected revision references; orphan cleanup after grace period and retry. Avatar/public identity exposure follows approved privacy policy. Validate Next image remote hosts, avoid arbitrary remote fetch and double optimization. Limit upload/download sizes and provider costs.

## 12. Community, library, feedback and privacy

COM-T01: Only verified, unrestricted readers and MFA admin can participate. Plain-text comments with safe rendering, two visible levels (top-level plus replies); deeper replies attach to same root with reply-to reference if needed. First eligible comment stays pending until approved; trust established atomically upon approval, revocable. Pending/rejected content visible only to author and authorized admin where appropriate. Material edits re-enter moderation according to approved policy; recommended keep previous approved version visible until new edit approved, subject to SDD confirmation. No notifications for unapproved content. Delete/remove preserves thread structure with placeholder where needed; never expose removed text. Pin/report/reaction controls and stable pagination; deduplicate reports and enforce actor ownership. Disable article comments blocks new posts/replies, not existing approved history by default.

LIB-T01: Like/bookmark unique per actor/article, idempotent toggles; counters derived or reconciled. History disabled by default, opt-in, private to reader; delete one, clear all and disable future recording as distinct operations. Retention 180 days from last eligible activity; enforce in queries even before TTL cleanup. No routine admin access to reading history. Notifications retained 90 days (proposed discovery default accepted), read/unread and mark-all. Essential security mail separate from optional community and newsletter preferences. Account deletion revokes sessions, removes private history/bookmarks/notifications and relevant personal data; public discussions anonymized where policy permits, retain thread integrity. Exact contact/feedback, consent, audit and backup retention to be approved before launch; no claim of immediate deletion from backups. Restrict restore to prevent deleted data from silently returning.

FDB-T01: Suggestions private to submitting reader and admin; statuses and author responses tracked; accepted topic converts to private idea/draft without exposing feedback. Guest contact forms rate limited with minimal data; no support ticket platform. Author support external links owner-configured, validated HTTPS and safe target; no payment or donor records. FAQs/legal information owner approved; no fabricated content.

## 13. Jobs and failure semantics

JOB-T01: Durable MongoDB jobs for scheduled publication, email retries, notifications, newsletter dispatch, aggregate analytics and cleanup. Initially a bounded polling loop inside always-on Render process, not setTimeout-only scheduling or a separate queue. Proposed poll interval 10–30s, small concurrency, execution timeout, exponential backoff with jitter and max attempts by job type; define service goals and limits in SDD. Due times UTC. Use atomic claim with lease expiry and unique claim/fencing token, heartbeat for longer work, conditional completion, reclaim expired leases. Persist attempts/error summaries and expose failed tasks to owner. No raw payload secrets.

JOB-T02: At-least-once execution; idempotent state transitions, business keys and transactional creation when required. External side effects cannot be made exactly-once by a DB transaction alone. Reconcile uncertain provider outcomes, prevent unsafe resend and flag ambiguous tasks for review. Cancel/reschedule uses revision and job generation guards. During deploy multiple instances may briefly overlap: leases, CAS and compatible migrations prevent duplicate effects. Graceful SIGTERM stop claiming, finish bounded work or relinquish safe lease; do not acknowledge uncommitted work. [R6–R7]

JOB-T03: No separate worker service unless measured workload demands it. Production scheduling is best-effort within polling and availability, not guaranteed exact-second dispatch; track queue lag and missed publication. CI/local dev processors use isolated jobs and test providers only, never production recipient lists.

## 14. Email and newsletter

MAIL-T01: Resend SDK + React Email; verified sender domain, SPF/DKIM/DMARC as appropriate. Transactional auth links expire and are single-use; never log full tokens. Essential account/security messages independent of optional preferences. Test/dev transport defaults to mock or approved sink; enforce allowlisted recipient addresses for live test sends. Provider quotas and budget limits configurable.

MAIL-T02: Double opt-in subscription with unique address, purpose/consent timestamps and status; unsubscribe without login, support provider-required unsubscribe headers/one-click POST as applicable; no account-based implied consent. Manual campaigns only; preview, test email, explicit dispatch, immutable campaign content and recipient/delivery records. Recheck active consent and suppression before each actual send (including retries). A campaign does not automatically send when publishing an article. Provider batch limits and per-recipient deduplication. Record provider IDs; verify webhook signatures on raw body before parsing and deduplicate events. Handle delivered/failed/bounced/complained states; do not claim inbox receipt or open/click stats absent instrumentation. Provider idempotency window finite: never blindly resend uncertain old delivery; reconcile or mark for manual review. [R8]

## 15. Admin-only AI writing

AI-T01: Direct `@google/genai` SDK; supported model selected through validated server configuration, no hardcoded obsolete model. Server-held key, bounded request/output sizes, timeout, concurrency, usage quotas and safe structured output validation. Admin MFA and CSRF required. Version prompts by task: ideas, titles, outline, draft, rewrite, grammar, length adjustment, summary, SEO/tags and newsletter excerpt. User-selected draft text only as needed; no reader private data, secret or private feedback in prompts. Treat AI output as untrusted, validate against editor schema and sanitize rendered result. Preview and explicit apply; no silent overwrite or auto-publish; compare draft version when applying response. Clear provider error/retry UI. No public assistant or indexing.

## 16. Search, analytics and settings

ANA-T01: MongoDB indexed text search initially over published searchable text, title/excerpt and taxonomy; filters and bounded pagination, safe query parsing. Atlas Search optional after measuring relevance and verifying tier; no separate engine. Public visibility always checked after retrieval; never search working drafts for public requests. Related content by category/tags/series, not AI.

ANA-T02: Record bounded public article view events or atomic day counters; proposed basic bot/duplicate mitigation without persistent fingerprinting. Do not count SSR prefetch as a human view; define valid browser view event and suppression window in SDD. Separate counts for views, likes, saves, approved comments, registered-reader growth and confirmed subscriber growth; period/timezone explicitly labeled. Aggregate metrics only, no private reading-history access or per-reader ranking. Decide deletion adjustment semantics and retention before release. Public popularity hides empty results; Studio shows real zeroes and clear metric definitions. No fabricated engagement rate or distinct-person count.

OPS-T01: Studio settings manage approved branding/author info, SEO defaults, community policy, support links, notification and newsletter preferences and safe AI limits. Secret keys remain environment variables, not editable/displayed in public settings. Audit meaningful admin actions with actor, time, action, target and sanitized changes; no secret values. Restrict log access; finalize retention. Owner sees job/provider failures and actionable moderation counts.

## 17. Environment strategy — open decision TD-15

The owner's selected wording is **shared development and production resources**. The approved PRD requires isolated V2 development/production data and V1 preservation. Recommended reconciliation: share provider accounts and cluster capacity, but not live data or credentials. This is not yet a separately approved interpretation. Until confirmed, preserve the PRD isolation rule; do not configure dev against live resources or deploy dev to production.

| Resource | Recommended development | Recommended production |
|---|---|---|
| Git | `dev`, local runs | `main` approved release only |
| Atlas | same cluster, `blogsy_v2_dev`, scoped DB user | fresh `blogsy_v2_prod`, different scoped user |
| Tests | ephemeral/local replica set or dedicated test DB; guarded cleanup | never test destructively on production |
| R2 | isolated private dev bucket, scoped dev tokens | isolated private prod bucket, scoped prod tokens |
| Resend | same account, mock/sink/test allowlist | verified sender and real eligible subscribers |
| Gemini | same billing project if desired, separate/restricted key and quota | server-only prod key and quota |
| Google | dev OAuth client/callback | prod OAuth client/callback |
| Cookies/crypto | local origin, distinct keys | TLS, host-only cookies, distinct keys |
| Render | local development; preview only if budget permits | one always-on service |
| V1 | untouched; preserved configuration/backup | separate V1 data retained for rollback |

ENV-T01: Fail startup for missing critical env variables. Proposed variables: `NODE_ENV`, `APP_ENV`, `APP_ORIGIN`, `PORT`, `MONGODB_URI`, `MONGODB_DB`, session/CSRF/token encryption keys, `TOTP_ENCRYPTION_KEY`, Google client ID/secret, R2 account, endpoint, private bucket, key and secret, Resend key/from/webhook secret, Gemini key/model/limits, optional Turnstile keys, log level, job settings and test email allowlist. Exact schema in SDD and `.env.example`, no real credentials. Destructive scripts must verify target database and require explicit confirmation, never run production seeds automatically. Shared provider quotas and cluster outages are correlated risks; monitor and limit dev usage. Production cannot read or mutate dev by default.

## 18. Hosting, operations, release and recovery

DEP-T01: Render paid always-running web service, single instance initially. Bind configured `PORT` on supported interface, HTTPS through hosting ingress, custom domain after owner supplies it. Standard Node build/start for custom Next+Express, no standalone mode; verify actual package scripts and build artifacts in M0. No paid purchase or service configuration is implied. Exact service tier/region, Atlas tier/region, sender/media domains and budgets pending. Co-locate app and database where practical. Free sleeping service is unsuitable for durable timely jobs. [R1, R6–R7, R9]

DEP-T02: `/health/live` process health, `/health/ready` critical dependencies with bounded checks; no secrets or internal config exposed. Structured request ID, latency/error logs; job lag/failed count, provider failure metrics and resource usage. Redact sensitive data; rate-limit and restrict operational details. Use external uptime/alerting only if needed; documented owner response to failures. Graceful shutdown per §13. Backups and restore drills cover DB plus required R2 assets/config. Avoid relying on Render ephemeral filesystem for durable state.

DEP-T03: Tag existing V1 baseline after confirming actual repository state. Develop on `dev`, preserve history, remove obsolete files through ordinary commits. No direct `main` work, no force push, no V1 data migration. CI and owner-approved PR from dev to main after all gates; use fresh prod data, bootstrap owner/MFA and approved publication assets. Configure prod without enabling unsafe test sends. Verify merged tree, deploy, smoke-test and tag v2.0.0. Rollback code and compatible data/config together; never point V1 at V2 database. For V2 schema changes prefer backward-compatible expand/contract and backups; do not assume code rollback reverses DB migrations. Retain V1 backup/assets through verified recovery period.

## 19. Testing and quality gates

| Gate | Required checks |
|---|---|
| Static | Formatting, ESLint, strict TS, dependency audit, secret scan, reproducible production build |
| Unit | Validation, role/ownership, state transitions, slug/redirect, editor sanitization, consent, tokens and job policies |
| API integration | Real isolated MongoDB replica set for transaction and index tests; Supertest, auth/MFA/recovery/Google fixtures, CSRF, upload limits, pagination, permission negative tests |
| Concurrency/failures | Autosave conflicts, duplicate likes/saves/reports, first-comment trust, schedule cancellation/claim/retry, newsletter uncertain outcome and unsubscribe race, restart/lease recovery |
| E2E | PRD J-01–J-10 plus admin TOTP/recovery, protected draft/media, themes and mobile navigation; Playwright with test mail/AI/storage adapters |
| Security | XSS, NoSQL injection, IDOR, SSRF, CSRF, token replay, session revocation, OAuth linking, public visibility, malicious upload, webhook forgery, abuse limits |
| Accessibility | axe-core plus manual keyboard/focus, screen-reader samples, contrast, responsive behavior and reduced motion |
| Performance / SEO | Lighthouse/lab representative devices; p75 goals once field data available; HTML without JS, metadata, canonical/RSS/sitemap, status codes, cache isolation, bundle checks |
| Provider / operations | Isolated real integrations for R2 signed/private assets, Google callback, Resend inbox/webhook, Gemini controlled request, Render deploy/health/shutdown, backup restore and rollback |

TEST-T01: CI must never use live reader data, production keys, real newsletter recipients or paid AI calls by default. Mock deterministic external providers; separately run owner-approved integration smoke tests with restricted credentials. Required checks pass before production merge; no unresolved critical/high security defects or release-blocking functional defects. Do not substitute mock success for real provider verification. All PRD requirement IDs mapped to tests and milestone evidence; maintain status document.

## 20. Requirements traceability and milestones

| PRD requirements | Technical sections | Milestone |
|---|---|---|
| NFR-01–11 | §§3–8, 10, 13, 17–19 | M0–M8 |
| PUB-01–10 | §§6, 9, 11, 16 | M3 |
| AUTH-01–07 | §§7–8, 12, 19 | M2 |
| LIB-01–07 | §§8, 10, 12 | M4 |
| COM-01–07 | §§8, 10, 12–13 | M4 |
| FDB-01–05 | §§12–14 | M5 |
| NOT-01–04 | §§12–14 | M5 |
| NWS-01–05, SUP-01–02 | §§12–14 | M5 |
| STD-01, ART-01–10, EDT-01 | §§6, 9–11, 13, 16 | M3, M6, M7 |
| TAX-01–03, MED-01–02 | §§9–11 | M3 |
| AI-01–04 | §15 | M6 |
| ADM-01–02, ANA-01–03, SET-01–03, LOG-01 | §§7, 12, 16, 18 | M7 |
| PRD release §13 and checklist | §§17–19 | M0, M8 |

Milestones follow the PRD: M0 foundation and architectural spike; M1 design system/shells; M2 identity; M3 core publishing/public rendering/taxonomy/media; M4 reader/community; M5 feedback/communication; M6 advanced editorial and admin AI; M7 admin/analytics; M8 release readiness. No feature removed or deferred to V3 beyond existing scope. Technical implementation details in SDD, UI decisions in design specifications, and task dependencies in implementation plan.

## 21. Risks and pending validation

| Risk / unresolved detail | Required treatment |
|---|---|
| Custom Next/Express entry introduces limitations | M0 compatibility spike and review before committing architecture; no standalone output. |
| Literal shared live resources contradict PRD | Owner confirm shared-infrastructure/isolated-data policy; release blocker until resolved. |
| R2 lacks ImageKit transformations | Validate Sharp processing cost, quality, memory, public/private asset lifecycle. |
| Paid always-on hosting and provider quotas | Confirm budget, service sizes, regions, email volume and keys. |
| Background execution during deploy/restart | Lease, idempotency, reconciliation and shutdown tests. |
| TOTP owner lockout | Secure offline recovery, test recovery and session revocation. |
| Private content cache/SEO leakage | No-store default for sensitive/dynamic visibility paths; negative tests. |
| Retention/legal requirements | Confirm account/contact/audit/backup retention, privacy notice and deletion process. |
| Dependency and version compatibility | Pin versions in M0 after supported-runtime and security check. |

No build, deployment, repo write or live provider test has been performed in preparing this document. Actual domain, hosting plan, provider quotas, launch data and full schema/endpoint design remain open. Proposed numerical defaults beyond approved discovery (e.g. pagination, upload limits, polling, backup RPO/RTO) are subject to validation/owner review.

## 22. Technical references and approval

Official documentation checked for architecture/provider-specific constraints; verify current version-specific details again in M0.

- R1 — Next.js custom server: https://nextjs.org/docs/app/guides/custom-server (custom server trade-offs, standalone incompatibility).
- R2 — Next.js self-hosting: https://nextjs.org/docs/app/guides/self-hosting (deployment/cache concerns).
- R3 — Cloudflare R2 S3 API: https://developers.cloudflare.com/r2/get-started/s3/.
- R4 — Cloudflare R2 presigned URLs: https://developers.cloudflare.com/r2/api/s3/presigned-urls/.
- R5 — Cloudflare R2 public buckets: https://developers.cloudflare.com/r2/buckets/public-buckets/.
- R6 — Render deployment and shutdown: https://render.com/docs/deploys.
- R7 — Render platform maintenance: https://render.com/docs/platform-maintenance.
- R8 — Resend documentation: https://resend.com/docs (delivery/idempotency and signed webhook behavior to revalidate at integration).
- R9 — Render free service limits: https://render.com/docs/free.
- Security design reference for implementation: https://cheatsheetseries.owasp.org/ (session, password, CSRF, upload and MFA guidance).

Approval: owner reviews TRD v1.0 and explicitly resolves TD-15. After approval, prepare SDD covering physical models/indexes, endpoint contracts, route map, workflows, state machines, job schemas, error codes, security/privacy controls and testing matrix. No source changes before implementation authorization. Maintain approved product/technical decisions and record material changes through normal review.

**End of document.**
