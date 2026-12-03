# Blogsy V2 — System Design Document (SDD)

| Document control | Value |
|---|---|
| Product | Blogsy V2.0 |
| Version | 1.0 |
| Date | 3 December 2026 |
| Status | Design baseline — ready for owner review; not implemented |
| Product baseline | BLOGSY_V2_PRD_v1.0.md (approved) |
| Technical baseline | BLOGSY_V2_TRD_v1.0.md (accepted in conversation) |
| Repository | Existing Blogsy repository; development on `dev`, release to `main` |
| Next step | UI/UX Design Discovery, design system and screen specifications |

## 1. Purpose, scope and decisions

This document defines the system's logical and physical design, interface contracts, security boundaries, data lifecycle and operational behavior for the approved V2 scope. The PRD remains authoritative for product acceptance; the TRD remains authoritative for technical requirements. A design decision here does not remove a PRD requirement. Exact dependency versions, provider plans and implementation feasibility are M0 deliverables.

Blogsy is an independent, single-author publication: all published content is publicly readable; verified readers can interact and personalize their experience; the sole owner publishes and moderates. Guest is an unauthenticated state, not a database role. Public site, My Library and Blogsy Studio are three experiences of the same application. Admin writing assistance remains in V2. Public AI chat, RAG, vector search, multi-author, payments, paywalls, social network, WebSockets, microservices and independent queue/search services are excluded.

### 1.1 Decision record

| ID | Design decision | Basis / status |
|---|---|---|
| D01 | Next.js App Router + React + TypeScript, Express REST backend, same origin, single Node deployment | TD-01/02; custom-server feasibility gate M0 |
| D02 | MongoDB Atlas + Mongoose, one logical database per environment | TD-03/06, TRD §10 |
| D03 | Opaque hashed sessions, Google OIDC for readers, password + TOTP for admin | TD-03/04 |
| D04 | Tiptap OSS JSON, server-generated safe HTML, independent working/live/scheduled versions | TD-05/11 |
| D05 | MongoDB durable jobs, at-least-once and idempotent effects | TD-06 |
| D06 | R2 private originals + public immutable derivatives, Sharp, S3 SDK | TD-07, TRD §11 |
| D07 | Resend + React Email; manual campaigns; Gemini direct SDK for editorial tasks | TD-08/09 |
| D08 | npm workspaces client/server/shared | TD-10 |
| D09 | One category, unique tags, at most one ordered series; first-comment approval; private opt-in history | TD-12/13 |
| D10 | Render always-on single service, shared provider accounts/cluster but isolated data, credentials, buckets and sends | TD-14/15; latest owner acceptance interpreted as accepting TRD clarification; record explicitly in repository decision log |
| D11 | Comprehensive CI, unit/integration/E2E/security/accessibility/performance tests | TD-16 |
| D12 | Fresh V2 data; preserve V1 tag, database, assets and configuration; no migration | PRD §§13,17 |

D10 does not permit sharing live databases with development or test scripts. If the owner intended otherwise, stop and reconcile before connecting any live resource. Additional numerical limits and policies below are proposed design defaults for review, not measured capacity or legal advice. No code, repository or cloud resources have been changed.

## 2. Context and deployment architecture

```mermaid
flowchart TD
  G[Guest] --> H[HTTPS / same origin]
  R[Reader] --> H
  A[Owner] --> H
  H --> E[Express HTTP entry]
  subgraph Render[Render single always-on Node service]
    E -->|Pages and assets| N[Next.js App Router]
    E -->|/api/v1| API[Express REST]
    E -->|/health| Health[Health endpoints]
    N --> Q[Server-only application services]
    API --> Q
    J[Bounded job processor] --> Q
  end
  Q --> DB[(MongoDB Atlas)]
  Q --> R2[Cloudflare R2]
  Q --> O[Google OIDC]
  Q --> M[Resend]
  Q --> AI[Gemini]
```

### 2.1 Process and trust boundaries

One HTTP listener binds `0.0.0.0:$PORT`. Register request ID, trusted proxy config, narrowly scoped security middleware, health endpoints and REST routes before Next fallback. Webhook raw-body verification precedes JSON parsing. Do not globally consume Next request streams; respect RSC, static and image handling. Configure CSP and caching for the actual Next runtime, not blindly apply incompatible middleware. Unknown `/api/v1/*` paths return JSON 404 and must not fall through to Next HTML. Only this origin sets cookies. Optional Cloudflare DNS/proxy does not cache authenticated or dynamic private responses. Public media uses a separately configured origin, never an authentication origin.

Server components invoke server-only application query exports with explicit actor context; REST controllers invoke the same policy/service layer. Services cannot accept a browser-supplied identity as authority. Public projections and visibility checks are shared. UI code imports public DTO schemas only; use server-only import guards. No browser imports of Mongoose, cloud SDKs or environment secrets. Keep the server entry package dependent on Next runtime via a configured app directory rather than a circular workspace import. Next uses server-only service exports; test actual package resolution in M0.

Next custom server uses standard production build, not standalone output. Verify dev HMR, production SSR/RSC navigation, static files, headers/status, image behavior, streaming, workspace builds and graceful shutdown before feature work. Next's documentation warns of optimization trade-offs and standalone incompatibility. If the spike fails, document alternatives (native Next request handlers with domain package, or internal proxy arrangement) and obtain owner approval before changing Express or deployment topology.

### 2.2 Components and responsibilities

| Module | Owns | Allowed collaborators |
|---|---|---|
| auth/users | Identity, sessions, MFA, account state, profile | Media, jobs, audit |
| articles | Draft, revisions, live projection, slug registry, ideas | Taxonomy, media, jobs, audit |
| taxonomy | Categories, tags, series order | Articles through narrow query/update interface |
| media | Upload validation, R2 lifecycle, references | Articles/users/settings via reference service |
| discussions | Comments, trust, reports, moderation | Users, articles, notifications, audit |
| engagement | Likes, bookmarks, history | Users, public article queries |
| feedback | Suggestions and private guest contact | Articles/ideas, notifications |
| notifications | In-app items and optional emails | Jobs, users, mail |
| newsletter | Consent, campaigns, deliveries, suppression | Jobs, mail, audit |
| analytics | Aggregate counts/trends | Public visibility, domain aggregates |
| ai | Admin writing requests, quotas, output validation | Articles (read only), Gemini adapter |
| settings/audit | Publication config, operational activity | All modules via explicit interfaces |
| jobs | Scheduling, leases, retries, failure handling | Registered handlers; no generic event bus |

Controllers translate HTTP; services enforce invariants; models manage persistence. Cross-module transactions receive a session explicitly. Do not use internal HTTP round trips or generic base repositories by default.

## 3. Repository and implementation boundaries

```text
Blogsy/
  client/                  # Next App Router
    app/(public)/
    app/(auth)/
    app/(reader)/my-library/
    app/(studio)/studio/
    components/{ui,shared}/
    features/{articles,auth,library,community,studio}/
    lib/{api,server,theme}/
    public/
    next.config.ts
  server/
    src/{config,middleware,common,integrations,jobs,modules}/
    src/app.ts             # Express composition (testable without listening)
    src/server.ts          # bootstrap Next, DB, jobs, HTTP, shutdown
    scripts/{bootstrap-admin,migrate,restore-check}/
    tests/
  shared/src/{schemas,types,constants}/
  tests/e2e/
  docs/{product,technical,design,planning}/
  .github/workflows/
  package.json
  package-lock.json
  tsconfig.base.json
  .env.example
  README.md
```

Root workspaces own install/build order and one lockfile. Proposed scripts: `dev`, `build`, `start`, `lint`, `format:check`, `typecheck`, `test:unit`, `test:integration`, `test:e2e`, `db:migrate`, `admin:bootstrap`. Final commands depend on M0 build verification. Build shared and server exports before Next consumes them; compile custom entry separately; no provider calls at deterministic build. Environment validation before startup; no secrets in `NEXT_PUBLIC_*`. `app.ts` supports Supertest with injected adapter fixtures, not actual provider calls.

## 4. Data design — conventions and physical models

All IDs are MongoDB ObjectIds internally, opaque strings in DTOs; timestamps UTC BSON Date and ISO 8601 externally. Every ordinary record has `_id`, `createdAt`, `updatedAt` unless immutable or noted. `?` optional; required fields otherwise. Enumerations are closed, writes are allowlisted. `U` unique index, `P` partial unique index, `T` TTL index on one date field with expiry 0. `-field` descending. All indexes are proposed explicit migration definitions; verify query plans, collation, transaction-capable Atlas tier and limits. TTL is asynchronous: query expiration explicitly. No production `syncIndexes` or destructive auto-seeding. No automatic MongoDB foreign-key enforcement: services validate and transactionally protect associations. Use scalar compound keys and avoid unbounded arrays.

### 4.1 Identity

| Collection | Fields beyond common fields | Indexes / invariants |
|---|---|---|
| `users` | email, emailNormalized, emailVerifiedAt?, passwordHash?, role ADMIN/READER, status ACTIVE/SUSPENDED/DELETING, displayName, bio?, avatarAssetId?, commenterTrustedAt?, commentRestricted, historyEnabled(default false), historyGeneration, notificationPreferences, authVersion, mfa{encryptedSecret?,keyId?,enabledAt?,lastAcceptedStep?}, deletedAt? | U(emailNormalized); P(role where role=ADMIN) ensures one owner; (role,status,-createdAt); password or verified identity required; never return secrets |
| `providerIdentities` | userId, issuer, subject, lastVerifiedEmail?, linkedAt | U(issuer,subject); U(userId,issuer); identity lookup by subject not email |
| `sessions` | userId, tokenDigest, authVersion, assurance PASSWORD/VERIFIED_READER/MFA, issuedAt,lastSeenAt,idleExpiresAt,absoluteExpiresAt,expiresAt, revokedAt?, deviceLabel? | U(tokenDigest); (userId,-lastSeenAt); T(expiresAt); expiry=min(idle,absolute); no raw token |
| `authTokens` | purpose VERIFY_EMAIL/RESET_PASSWORD/CHANGE_EMAIL/OIDC/MFA_CHALLENGE/NEWSLETTER_CONFIRM/UNSUBSCRIBE, tokenDigest, userId? or subscriptionId?, targetEmail?, encryptedContext?, expiresAt, consumedAt?, attemptCount | U(tokenDigest); (userId,purpose); T(expiresAt); purpose bound; opaque OIDC state with encrypted PKCE data where needed |
| `mfaRecoveryCodes` | userId, codeDigest, usedAt?, enrollmentVersion | U(userId,codeDigest); (userId,enrollmentVersion); single use; no plaintext |
| `rateLimits` | scopeKey, windowStart, count, expiresAt | U(scopeKey,windowStart); T(expiresAt); HMAC identifiers where needed; atomic bounded counters |

Owner bootstrap refuses to create a second administrator, requires explicit target environment and strong password input (never CLI arguments or logs), starts MFA enrollment. Public registration never accepts role. Owner cannot self-delete or suspend via reader routes. Readers pending verification can access limited own verification/security UI but no engagement. Sessions are revoked or invalidated by `authVersion` when account privileges change; current account status always checked.

### 4.2 Publishing and taxonomy

`ArticleContent` embedded schema (working draft and immutable revision snapshot): `schemaVersion`, title, subtitle?, excerpt?, slug, editorJson, sanitizedHtml (generated only), plainText, headings[{id,text,level}], readingMinutes, coverAssetId?, coverAlt?, categoryId?, tagIds[], seriesId?, seo{title?,description?,socialAssetId?}, commentsEnabled, featured. Draft may be incomplete; publication requires title, slug, nonempty safe content, one active category and valid media/taxonomy. Suggested max editor JSON 512 KiB, generated HTML 1 MiB, heading depth/length and URL allowlist; verify against Mongo document size and realistic articles. Revision snapshots hold approved render artifacts; never trust client HTML. Private content keeps asset IDs, not public signed URLs.

| Collection | Fields | Indexes / invariants |
|---|---|---|
| `articles` | authorId, lifecycle ACTIVE/ARCHIVED/TRASHED, draft:ArticleContent, draftVersion, liveRevisionId?, liveSummary?{slug,title,excerpt,coverAssetId,categoryId,tagIds,seriesId,featured,commentsEnabled,publishedAt,updatedAt,searchText}, schedule?{revisionId,runAt,timezone,generation,state,lastError?}, scheduleGeneration, firstPublishedAt?, archivedAt?, trashedAt?, purgeAfter?, deletionState?, nextRevisionNo | (lifecycle,liveSummary.publishedAt desc,_id desc), (lifecycle,liveSummary.categoryId,-liveSummary.publishedAt), analogous tags/series/featured, (lifecycle,-updatedAt), (purgeAfter,lifecycle); text index only liveSummary title/excerpt/searchText; public visibility requires ACTIVE + liveRevisionId + valid live summary |
| `articleRevisions` | articleId, revisionNo, snapshot:ArticleContent, source SAVE/PUBLISH/SCHEDULE/RESTORE, createdBy, restoredFromId?, createdAt | U(articleId,revisionNo); (articleId,-createdAt); immutable; current live/scheduled pointers protect from pruning |
| `articleSlugs` | slug, articleId? (null only for RETIRED), kind RESERVED/CANONICAL/ALIAS/RETIRED, createdAt | U(slug); (articleId,kind); P(articleId where kind=CANONICAL); redirect resolves current live canonical by article ID (never chained alias URLs) |
| `ideas` | title, notes?, status OPEN/IN_PROGRESS/CONVERTED/ARCHIVED, priority?, sourceFeedbackId?, articleId? | (status,-updatedAt); P(sourceFeedbackId when non-null); convert once transactionally |
| `categories` | name, nameNormalized, slug, description?, active | U(slug), U(nameNormalized) |
| `tags` | name, nameNormalized, slug, description?, active | U(slug), U(nameNormalized) |
| `series` | name, slug, description?, coverAssetId?, orderVersion, active | U(slug); (active,name) |
| `seriesMemberships` | seriesId, articleId, position | U(articleId) for live membership; U(seriesId,position); public queries join live articles only |

Use a single live projection per article, updated with live pointer in one transaction. Public article body loads its revision by both articleId and liveRevisionId; fail closed on inconsistency. Live taxonomy and series projection cannot follow draft edits. Series assignment becomes live only upon publication; owner reorder of live membership is deliberate and version checked; draft/scheduled membership positions are chosen on publish (append if new), while snapshot preserves series identity. If a series is inactive or removed at execution, job fails safely. Slug reservation for draft/schedule is acquired on publishable checkpoint; live old canonical stays until publish. Retain historical alias reservations while article exists; release unpublished unused reservations only after reference checks. Proposed permanent deletion retains retired slug tombstones (with no public redirect) to prevent broken URLs silently routing to unrelated content; design review before adopting. Taxonomy deletion/deactivation blocks referenced active drafts/live/scheduled/retained revisions until resolved, rather than rewriting snapshots silently.

### 4.3 Media

| Collection | Fields | Indexes / invariants |
|---|---|---|
| `mediaAssets` | uploaderId, purpose ARTICLE/AVATAR/BRAND, originalName(display only), mime, bytes, width,height, checksum, privateKey, derivatives[{variant,key,width,height,bytes}], publicDerivatives[], status PROCESSING/READY/FAILED/DELETING/DELETED, defaultAlt?,caption?, lastError?, orphanSince?, referenceVersion | U(privateKey); (purpose,status,-createdAt); (status,orphanSince); derivative keys immutable and asset-owned |
| `mediaReferences` | assetId, ownerType DRAFT/REVISION/PROFILE/SETTINGS/SERIES, ownerId, fieldKey | U(assetId,ownerType,ownerId,fieldKey); (ownerType,ownerId); (assetId); all protected revision references maintained |

Only authenticated upload endpoints; admin article/brand uploads require MFA, readers only own avatar. Asset delete is conditional on no references and status READY; mark DELETING transactionally before external delete. All reference creators must check and write a guard field on the asset in the same transaction to conflict with deletion; reference count is derived/reconciled, not a sole authority. Publication prepares and verifies private derivatives before making live revision visible; public promotion follows commit with a gated fallback. Private assets use authenticated delivery or short signed GET; Next optimizer must not leak private signed URLs into public cache. Reader avatar is publicly displayed only as part of approved public profile attribution; explicit UI disclosure. On account deletion remove profile reference and safely clean unreferenced assets.

### 4.4 Community and library

| Collection | Fields | Indexes / invariants |
|---|---|---|
| `comments` | articleId, authorId? (anonymized null), rootId?, replyToId?, visibleText?, pendingText?, status PENDING/APPROVED/REJECTED/REMOVED/DELETED, version, approvedAt?, editedAt?, pinnedAt?, authorRoleSnapshot, moderationReason? | (articleId,rootId,status,-createdAt,_id), (articleId,status,-pinnedAt,-createdAt), (authorId,-createdAt), (status,-createdAt); rootId null for top-level; validate same article and depth |
| `reports` | reporterId?, commentId, articleId, reasonCode, detail?, status OPEN/RESOLVED/DISMISSED, resolvedBy?, resolvedAt?, resolution? | P(reporterId,commentId when reporterId exists) unique; (status,-createdAt); reporter identity private |
| `reactions` | userId, targetType ARTICLE/COMMENT, targetId, kind LIKE | U(userId,targetType,targetId,kind); (targetType,targetId,kind); (userId,targetType,-createdAt) |
| `bookmarks` | userId, articleId | U(userId,articleId); (userId,-createdAt) |
| `readingHistory` | userId, articleId, lastReadAt, progress? (optional coarse percent), generation, expiresAt | U(userId,articleId); (userId,-lastReadAt); T(expiresAt) |
| `feedback` | userId?, articleId?, type ARTICLE_REQUEST/CORRECTION/IMPROVEMENT/FEATURE/BUG/GENERAL, title, message, status SUBMITTED/UNDER_REVIEW/ACCEPTED/IN_PROGRESS/RESOLVED/DECLINED, authorResponses[{id,text,createdAt}], convertedIdeaId?, version | (userId,-createdAt); (status,-createdAt); bound responses (proposed max 50); private |
| `contactMessages` | name?, email, subject, message, kind GENERAL/BUG/SUPPORT, status NEW/READ/RESOLVED, handledAt? | (status,-createdAt); owner only; guest gets acknowledgment not public thread |
| `notifications` | recipientId, type, targetType,targetId, safeSummary, dedupeKey, readAt?, expiresAt | U(recipientId,dedupeKey); (recipientId,readAt,-createdAt); T(expiresAt) |

Reactions and bookmarks are only created for accessible targets; inaccessible items omitted from public and reader lists, but removable by their owner without revealing the target. Aggregate counts count approved/eligible data, not duplicated requests. For initial scale compute bounded counts from indexes and aggregate trends asynchronously; no speculative denormalized counters. History updates require opt-in and matching generation; clear/disable increments generation transactionally to reject stale client writes, clears rows for clear operation; disabling preserves previous history until clear or expiry. Retention 180 days history, 90 days notifications; query filters enforce before TTL. Reader-only data is never exposed through Studio.

### 4.5 Newsletter, analytics and operations

| Collection | Fields | Indexes / invariants |
|---|---|---|
| `subscriptions` | email,emailNormalized, userId?, status PENDING/ACTIVE/UNSUBSCRIBED/SUPPRESSED, consentAt?, consentSource?, consentVersion, unsubscribedAt?, suppressionReason?, confirmedAt? | U(emailNormalized); (status,-confirmedAt,_id); association only after verified ownership; separate from registration |
| `newsletterCampaigns` | subject, previewText?, content{validatedJson?,safeHtml,text}, sourceArticleId?, status DRAFT/QUEUED/SENDING/COMPLETED/PARTIAL_FAILED/CANCELLED, version, dispatchedAt?, frozenContent?, audienceCutoff?, audienceCursor?, generation, createdBy | (status,-createdAt); immutable snapshot after dispatch; test send does not mutate campaign status |
| `newsletterDeliveries` | campaignId, subscriptionId, consentVersion, status QUEUED/SENDING/ACCEPTED/DELIVERED/FAILED/SKIPPED/UNKNOWN, providerId?, providerIdempotencyKey, attemptCount, firstAttemptAt?, lastAttemptAt?, lastError?, deliveryEventAt? | U(campaignId,subscriptionId); U(providerIdempotencyKey); P(providerId when present) unique; (campaignId,status,_id); provider acceptance != inbox delivery |
| `providerEvents` | provider, eventId, eventType, receivedAt, processedAt?, state, minimalPayload, expiresAt? | U(provider,eventId); (state,receivedAt); optional TTL after reconciliation/retention approval; no unnecessary full payload |
| `articleMetricsDaily` | articleId, dayUTC, views, likesAdded, bookmarksAdded, approvedCommentsAdded | U(articleId,dayUTC); (dayUTC,-views) |
| `publicationMetricsDaily` | dayUTC, readersRegistered, readersDeleted, subscribersConfirmed, subscribersUnsubscribed, deliveriesAccepted, delivered, failed | U(dayUTC); bounded range queries |
| `viewDedupe` | articleId, windowKey, digest, expiresAt | U(articleId,windowKey,digest); T(expiresAt); short-lived coarse dedupe, no raw IP, no cross-site profile |
| `settings` | key='publication', version, name, description, brandAssetIds, authorPublicProfile, defaultSeo, communityRules, notificationDefaults, supportLinks, publicPageContent, editorialDefaults, aiLimits | U(key); no provider secrets; version checked |
| `activityLogs` | actorId?, action, entityType, entityId?, reasonCode?, safeMetadata, requestId?, createdAt | (-createdAt); (entityType,entityId,-createdAt); append-only at application level, restricted read |
| `jobs` | type, businessKey, payload, state READY/RUNNING/RETRY/SUCCEEDED/DEAD/CANCELLED/NEEDS_REVIEW, runAt, attempts,maxAttempts, leaseUntil?, claimToken?, generation, lastError?, completedAt?, expiresAt? | U(businessKey); (state,runAt,_id); (state,leaseUntil); optional T(expiresAt) terminal jobs only |
| `aiUsageDaily` | adminId, dayUTC, requestsReserved, inputTokens?, outputTokens?, failedRequests | U(adminId,dayUTC); atomic quota reservation; no stored prompt text by default |
| `schemaMigrations` | migrationId, checksum, appliedAt | U(migrationId); migration audit |

These are proposed physical collections, not a mandate to build all upfront. Provider-event retention, long-term dedupe and audit retention must be finalized before cleanup. Transaction retries must not include external requests. A job business key is immutable for an operation; keep dedupe records at least until replay is impossible. Expire only terminal jobs whose business effects have independent durable guards. For campaign progress, cursor checkpoint and recipient inserts are transactional; repeat page safely on restart.

## 5. Entity relationships and invariants

```mermaid
erDiagram
 USERS ||--o{ SESSIONS : owns
 USERS ||--o{ PROVIDER_IDENTITIES : links
 USERS ||--o{ ARTICLES : authors
 ARTICLES ||--o{ ARTICLE_REVISIONS : versions
 ARTICLES ||--o{ ARTICLE_SLUGS : reserves
 CATEGORIES ||--o{ ARTICLES : classifies_live
 SERIES ||--o{ SERIES_MEMBERSHIPS : orders
 ARTICLES ||--o| SERIES_MEMBERSHIPS : belongs_live
 ARTICLES ||--o{ COMMENTS : hosts
 USERS o|--o{ COMMENTS : writes
 COMMENTS o|--o{ COMMENTS : root
 USERS ||--o{ BOOKMARKS : saves
 ARTICLES ||--o{ BOOKMARKS : saved
 USERS ||--o{ READING_HISTORY : records
 USERS ||--o{ FEEDBACK : submits
 USERS ||--o{ NOTIFICATIONS : receives
 MEDIA_ASSETS ||--o{ MEDIA_REFERENCES : referenced
 NEWSLETTER_CAMPAIGNS ||--o{ NEWSLETTER_DELIVERIES : dispatches
 SUBSCRIPTIONS ||--o{ NEWSLETTER_DELIVERIES : receives
```

Reactions and media references are discriminated polymorphic records, enforced by services. Articles have zero or one live pointer, independent of draft and optional schedule. All public data sources require the same visibility predicate. Public projections omit draft, private contact, raw credentials and private IDs wherever unnecessary. Transaction boundaries: publish/schedule/withdraw, slug and series updates, first-comment approval/trust, history generation clear, consent change, job/outbox creation, account deletion transition and durable cleanup job, reference deletion guard. Use expected versions/conditional writes and retry transient DB errors; no external side effects in transaction callback. Avoid long multi-document transactions; bounded deletion/reconciliation jobs for large data. For competing operations (e.g. remove taxonomy vs publish), update an entity guard/version in same transaction so snapshot reads alone do not permit write skew.

## 6. API conventions and contracts

Base `/api/v1`; paths below relative to base unless stated. Actor gates: G public, S session (limited verified state as applicable), R verified active reader or MFA admin for general interactions, A MFA admin, W verified provider webhook. S endpoints cannot leak another account. Every cookie-authenticated mutation requires valid CSRF token and allowed Origin; OAuth state/callback and signed webhook or purpose-token flows use their specific verification. GET never performs destructive mutations. `POST /auth/*` and anonymous forms enforce origin, pre-auth CSRF where applicable and rate limits. IDs validated; unknown fields rejected. API response `{"success":true,"data":...}` and optional `meta`; error `{"success":false,"error":{"code":"...","message":"...","details":[]},"requestId":"..."}`. 204 has no body. Lists default 20 max 100, `page` and `limit`, allowlisted filters, stable sort ID tie-breaker; cursor for high-churn comments/notifications if needed (opaque validated cursor, max 100). Return no-store for private or dynamic visibility paths initially.

### 6.1 Public and identity endpoints

| Method/path | Gate | Input → output / status |
|---|---|---|
| GET /articles | G | q,category,tag,series,sort,page,limit → live cards + pagination |
| GET /articles/:slug | G | slug → live detail; old alias response includes canonical target (web route 308); 404 private/missing |
| GET /articles/:id/related | G | article ID → bounded live related and series neighbors |
| GET /categories, /tags, /series | G | page,limit → public taxonomy summaries |
| GET /categories/:slug, /tags/:slug, /series/:slug | G | slug → metadata and ordered/paginated live cards |
| GET /publication | G | public config/about/FAQ/legal/support DTO |
| GET /media/:id/:variant | G | approved live/public-profile/brand reference required; gated private derivative or verified public CDN redirect; 404 otherwise |
| GET /articles/:id/comments | G | cursor,sort → approved roots and bounded replies; own pending via separate private API |
| GET /comments/:id/replies | G | cursor → visible replies, authorized placeholders only |
| POST /articles/:id/views | G | optional page-view event nonce; 204; valid live and bounded dedupe, never reading-history mutation |
| POST /contact | G | name?,email,subject,message,kind,captcha? → 202 neutral acknowledgment |
| POST /newsletter/subscribe | G | email,consent,captcha? → 202 generic; confirmation job |
| POST /newsletter/confirm | G | purpose token → 200; single use, neutral invalid handling |
| POST /newsletter/unsubscribe | G | scoped signed/purpose token → 200 idempotent; supports required one-click POST |
| GET /auth/csrf | G | bootstrap short-lived pre-auth CSRF or session-bound token; no-store |
| POST /auth/register | G | email,password,displayName → 202 neutral verification response |
| POST /auth/login | G | email,password,returnTo? → 200 account summary or restricted MFA challenge; rotates cookie |
| POST /auth/verify-email | G | token → 200; consumes token |
| POST /auth/resend-verification | G/S | email → 202 neutral |
| POST /auth/forgot-password | G | email → 202 neutral |
| POST /auth/reset-password | G | token,newPassword → 200; revoke sessions |
| GET /auth/google/start | G | safe returnTo → redirect, state/PKCE/nonce |
| GET /auth/google/callback | G | code,state → validated OIDC, rotate session or safe link-required flow |
| POST /auth/google/link/start | S | reauth proof → start scoped link flow; reader only |
| POST /auth/logout | S | revoke current session → 204 |
| POST /auth/logout-all | S | reauth as appropriate → 204, clear cookie |
| GET /me | S | own minimal profile, assurance, verification/status/preferences |
| PATCH /me | S | displayName,bio,avatarAssetId,version? → own profile |
| POST /me/email/change | S | newEmail,reauth → 202; verify new ownership |
| POST /me/email/confirm | G/S | token → 200; recheck token target/ownership, rotate/revoke sessions |
| POST /me/password | S | currentPassword,newPassword → 200; Google-only safe flow |
| GET /me/sessions | S | current/other sessions metadata only |
| DELETE /me/sessions/:id | S | revoke own session → 204 |
| DELETE /me | S | explicit confirmation + recent reauth → 202 deletion workflow; reader only |
| POST /auth/mfa/enroll | A* | restricted bootstrap challenge + password proof → secret/QR once; never general reader |
| POST /auth/mfa/confirm | A* | code → MFA session and one-time recovery codes |
| POST /auth/mfa/verify | A* | code or recovery code → MFA session; rotate token |
| POST /auth/mfa/recovery-codes | A | recent password+MFA proof → new codes once, invalidate old |
| POST /auth/mfa/re-enroll | A | recent password+MFA proof → restricted enrollment; invalidate old sessions |

A* means verified owner restricted challenge, not full admin session. Owner recovery without active MFA uses audited offline procedure, not an unauthenticated reset endpoint. Authentication token links land on GET pages with `no-referrer`/no-store and no third-party scripts; explicit POST consumes token. OAuth link state is bound to session and operation.

### 6.2 Reader and community endpoints

| Method/path | Gate | Input → output / status |
|---|---|---|
| GET /me/library/{saved,liked,history,discussions,suggestions} | R | page/limit or cursor → own accessible list |
| PUT /me/bookmarks/:articleId; DELETE same | R | idempotent save/remove → 200/204 |
| PUT /articles/:id/like; DELETE same | R | idempotent like/unlike → 200/204 |
| GET /me/article-state/:id | R | own saved/liked state (not public cached) |
| PUT /me/history/:articleId | R | generation, optional progress → 204 if enabled and accessible |
| DELETE /me/history/:articleId; DELETE /me/history | R | remove one/clear all; clear changes generation → 204 |
| PATCH /me/preferences | S | historyEnabled, optional email and in-app prefs → own preferences/generation |
| POST /articles/:id/comments | R | text,replyToId? → 201 comment DTO including own moderation state |
| PATCH /comments/:id | R | text,expectedVersion → 200 approved/pending edit state; own only |
| DELETE /comments/:id | R | own delete, preserve visible replies → 204 |
| PUT /comments/:id/like; DELETE same | R | idempotent reaction → 200/204 |
| POST /comments/:id/reports | R | reasonCode,detail? → 201/200 duplicate-safe |
| POST /feedback | R | type,title,message,articleId? → 201 private suggestion |
| GET /me/feedback/:id | R | own detail including responses/status |
| GET /me/notifications | S | cursor,unread → own notifications + unread count |
| PATCH /me/notifications/:id | S | read=true → 200 |
| POST /me/notifications/read-all | S | mark own existing notifications → 204 |
| GET /me/newsletter | S | verified-email subscription state |
| PATCH /me/newsletter | S | subscribe (confirm) or unsubscribe verified own address → 202/200 |
| POST /me/avatar | R | multipart image → 201 owned asset; no arbitrary remote URLs |

`{saved,liked,...}` denotes separate routes, not literal braces. Own private activity may show safe unavailable placeholders, not hidden article titles. Comment creation/edit/report requires current restrictions and visibility; reader deletion of own content remains available through own activity even when the article is unavailable (or restricted account privacy workflow).

### 6.3 Admin endpoints (all A unless specified)

| Method/path | Input → output / status |
|---|---|
| GET /admin/overview | period → real counts, recent activity, pending items |
| GET /admin/articles; POST /admin/articles | status/q/page/limit; initial draft → 201 id/version |
| GET /admin/articles/:id; PATCH /admin/articles/:id | private draft/live status; expectedDraftVersion, writable draft fields → new version or 409 |
| POST /admin/articles/:id/duplicate | new draft, nonpublic; unique suggested slug → 201 |
| GET /admin/articles/:id/preview | admin preview DTO, no-store |
| POST /admin/articles/:id/checkpoint | expectedDraftVersion → immutable revision ID |
| GET /admin/articles/:id/revisions; GET /admin/articles/:id/revisions/:revisionId | paginated metadata; private snapshot |
| POST /admin/articles/:id/revisions/:revisionId/restore | expectedDraftVersion → new draft version, preserve current snapshot |
| POST /admin/articles/:id/publish | expectedDraftVersion, optional revisionId, requestKey → live summary or recoverable media error |
| POST /admin/articles/:id/schedule | expectedDraftVersion, revisionId?, runAt,timezone,expectedScheduleGeneration → schedule |
| DELETE /admin/articles/:id/schedule | expected generation via If-Match → 204; invalidate old job |
| POST /admin/articles/:id/unpublish; /archive; /trash; /restore | expected version/generation, confirm where applicable → safe state |
| DELETE /admin/articles/:id | trashed only, recent reauth and explicit confirmation → 202 guarded purge |
| GET /admin/ideas; POST /admin/ideas; PATCH /admin/ideas/:id | list/create/edit status/notes/priority |
| POST /admin/ideas/:id/convert | version → draftId, idempotent |
| GET/POST /admin/{categories,tags,series}; PATCH/DELETE /admin/{categories,tags,series}/:id | taxonomy DTO; block referenced deletion with 409 |
| PUT /admin/series/:id/order | ordered live articleIds, expectedOrderVersion → new version |
| GET/POST /admin/media; PATCH/DELETE /admin/media/:id | list/search; multipart; metadata; guarded delete (202/409) |
| GET /admin/media/:id/private | authenticated bytes or short signed URL, no-store |
| GET /admin/readers; GET /admin/readers/:id | status/filter, relevant public/account moderation metadata only |
| POST /admin/readers/:id/{suspend,restore,restrict-comments,allow-comments,revoke-trust} | reason, expected state; revoke/update access as needed |
| GET /admin/comments; POST /admin/comments/:id/{approve,reject,remove,pin,unpin} | moderation filters; expectedVersion, reason; audit |
| GET /admin/reports; PATCH /admin/reports/:id | status, resolution → result |
| GET /admin/feedback; GET/PATCH /admin/feedback/:id | filters; expectedVersion,status,authorResponse? → private detail |
| POST /admin/feedback/:id/convert | accepted topic → ideaId |
| GET /admin/contact; PATCH /admin/contact/:id | status filter and handling state |
| GET /admin/subscribers | status,search,page → consent/status list |
| GET/POST /admin/newsletter/campaigns; GET/PATCH /admin/newsletter/campaigns/:id | list/create/edit draft; expectedVersion |
| POST /admin/newsletter/campaigns/:id/test | allowlisted test recipient, expectedVersion → 202 |
| POST /admin/newsletter/campaigns/:id/dispatch | expectedVersion, explicit confirmation, requestKey → 202 frozen campaign |
| POST /admin/newsletter/campaigns/:id/cancel | stop unsent work; cannot recall accepted email |
| GET /admin/newsletter/campaigns/:id/deliveries | status/page → delivery outcome counts and safe details |
| GET /admin/analytics | from,to,dimension, bounded max range → defined aggregates |
| POST /admin/ai/writing | task,selectedText/context,articleId?,draftVersion? → candidate output and usage; no auto-apply |
| GET/PATCH /admin/settings | safe configurable fields + expectedVersion, no credentials |
| GET /admin/activity | entity/action/period/page → redacted audit records |
| GET /admin/jobs; POST /admin/jobs/:id/retry | eligible failed jobs only, reason and expected state; unknown external effect requires reconciliation |
| POST /webhooks/resend (W) | verified raw body/signature → durable dedupe event, 2xx only after persistence |

`GET /health/live`, `/health/ready` outside API prefix; minimal public status, detailed logs internal. Add owner-only operation-specific endpoints only where required, not generic CRUD for secrets/jobs. OpenAPI 3.1 generated or maintained from shared DTOs during implementation; table is design contract, not a generated machine-readable API specification.

### 6.4 DTO examples and errors

```json
{"expectedDraftVersion":7,"title":"Understanding HTTP","slug":"understanding-http","editorJson":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Example."}]}]},"categoryId":"507f1f77bcf86cd799439011","tagIds":[]}
```

```json
{"success":true,"data":{"id":"507f1f77bcf86cd799439012","draftVersion":8,"hasUnpublishedChanges":true,"savedAt":"2026-12-03T00:00:00Z"}}
```

```json
{"success":false,"error":{"code":"DRAFT_VERSION_CONFLICT","message":"This draft changed in another session. Reload or preserve your changes before retrying.","details":[{"currentVersion":9}]},"requestId":"example"}
```

| Status | Codes / behavior |
|---|---|
| 400 | MALFORMED_REQUEST, INVALID_CURSOR, INVALID_TOKEN; neutral token errors |
| 401 | AUTH_REQUIRED, SESSION_EXPIRED, INVALID_CREDENTIALS |
| 403 | FORBIDDEN, MFA_REQUIRED, EMAIL_VERIFICATION_REQUIRED, ACCOUNT_RESTRICTED, CSRF_INVALID |
| 404 | NOT_FOUND (also private/missing resource where appropriate) |
| 409 | DRAFT_VERSION_CONFLICT, STATE_CONFLICT, SLUG_TAKEN, TAXONOMY_IN_USE, ASSET_IN_USE, SCHEDULE_CONFLICT, LINK_REQUIRED |
| 413/415 | PAYLOAD_TOO_LARGE, UNSUPPORTED_MEDIA_TYPE |
| 422 | VALIDATION_ERROR, INVALID_TRANSITION, INVALID_ARTICLE_CONTENT |
| 429 | RATE_LIMITED, AI_QUOTA_EXCEEDED; Retry-After if available |
| 500/502/503 | INTERNAL_ERROR, PROVIDER_UNAVAILABLE, SERVICE_UNAVAILABLE; safe retry guidance |

Never echo secrets, raw provider errors or unapproved content. 201 create, 202 durable accepted operation, 204 no body. Return correlation ID in header and error body. For mutations returning 202 provide resource/state reference, not claim completion.

## 7. Identity and security flows

### 7.1 Register, verify, login

```mermaid
sequenceDiagram
 participant B as Browser
 participant S as Auth service
 participant D as MongoDB
 participant J as Job processor
 participant M as Resend
 B->>S: Register (validated origin/CSRF)
 S->>D: Create READER + hashed password + token digest + email job
 S-->>B: Generic accepted response
 J->>D: Claim email job
 J->>M: Send verification link
 B->>S: POST verification token
 S->>D: Consume token + verify account atomically
 B->>S: Login
 S->>D: Check password, status, verification
 S->>D: Insert hashed opaque session
 S-->>B: Set secure cookie + own account summary
```

Token generation uses at least 32 random bytes, base64url; lookup digest SHA-256 or keyed HMAC (choose once and version). Store only digest for lookup; outbound token-email job needs recoverable token until sent, so store minimal encrypted delivery payload (separate key/nonce, purge on terminal state/expiry), never raw token in job logs. Verification token 24h, reset 30m, single use atomic transaction. Password Argon2id with benchmarked parameters; proposed minimum 12 characters, max 128 characters plus bounded bytes, allow spaces/passphrases, no truncation, no arbitrary composition constraints; calibrate abuse controls and security review. Return neutral registration/recovery response for existing or unknown address; rate-limit normalized identifier and network key. Reset revokes existing sessions and authVersion; no MFA bypass. Email change confirms target address and notifies old address, uniqueness enforced in transaction; safe reauth for Google-only user. Verification does not imply newsletter consent.

Sessions: HttpOnly, Secure in production, SameSite=Lax, path `/`, host-only `__Host-blogsy_session` in prod; local nonsecure name distinct. Idle 7d, absolute 30d reader (approved discovery); proposed admin idle 12h and absolute 24h, sensitive reauth within 10 min. Reject expiry immediately, update idle timestamp at bounded cadence (e.g. 5 min) to avoid excessive writes; clamp to absolute expiry. Authenticate by digest, account status, authVersion, verification and assurance. Rotate on login, MFA completion and relevant privilege changes; logout and logout-all revoke. Pre-auth CSRF token bound to short-lived signed cookie; authenticated synchronizer token derived from session secret or stored digest, constant-time compare, validate Origin on unsafe methods and restrict content type. Explicitly exempt only signed webhooks, OAuth callback and scoped unsubscribe token POST where appropriate. No JWT/localStorage credentials. Never trust forwarded IP without configured proxy hops.

### 7.2 Google OIDC

Start authorization with random state, nonce and PKCE verifier (encrypted in short-lived server record, bound to browser/link purpose). Callback checks exact state, expiry, one-time use, issuer, audience, nonce, signature, token expiry and `email_verified`; provider subject is stable identity. Existing subject logs into its linked active reader. Unknown subject and free normalized email creates verified reader with identity in transaction. Existing email without linked subject returns link-required, not automatic linking; after normal account ownership proof, explicit link transaction. A collision with administrator email never grants admin or links Google. Safe relative returnTo only (no protocol-relative or encoded external redirects). Callback errors show recoverable public state, no token leakage; redact callback query logs. No provider access/refresh token storage unless a future approved requirement needs it.

### 7.3 Mandatory admin MFA

```mermaid
stateDiagram-v2
 [*] --> PasswordCheck
 PasswordCheck --> RestrictedChallenge: valid owner password
 RestrictedChallenge --> Enroll: no TOTP enrolled
 Enroll --> RestrictedChallenge: verify initial code
 RestrictedChallenge --> FullMFA: valid non-replayed code or unused recovery code
 FullMFA --> [*]: logout or expiry
 RestrictedChallenge --> [*]: expiry or too many attempts
```

Restricted challenge expires in proposed 5 min and is not an ordinary privileged session. TOTP encrypted at rest with authenticated encryption and key ID; proposed 30-second timestep, 6 digits, at most +/-1 step for clock skew; atomically store last accepted step to reject replay. Enrollment validates secret/code before activating; generate 10 high-entropy single-use recovery codes, show once after confirmation, store digests only. Challenge verification atomically consumes code/recovery code and rotates session. Re-enrollment/reset revokes sessions; password recovery does not remove MFA. Owner offline recovery requires operational access, explicit authenticated recovery procedure, database backup, audit and key/session rotation; no default master password, no unauthenticated reset. Test owner lockout and lost-device runbook before release. Studio layout and every admin endpoint enforce MFA independently, including media preview and AI. Recent reauthentication protects permanent deletion, MFA change and other security-sensitive operations.

## 8. Editorial and publishing workflows

### 8.1 Independent publication dimensions

| Lifecycle | Live pointer | Schedule | Studio display / visibility |
|---|---|---|---|
| ACTIVE | null | none | Draft, private |
| ACTIVE | null | queued/running/failed | Scheduled or failed, private until successful |
| ACTIVE | present | none | Published; may have unpublished working changes |
| ACTIVE | present | queued/running/failed | Published with scheduled update; old live version stays visible |
| ARCHIVED | null | none | Archived, private |
| TRASHED | null | none | Trash, private |

Public status is derived from lifecycle and live pointer, not timestamps or editor status. Archived/trashed always withdraw public pointer and cancel schedule generation. Failed schedule does not erase prior live version. Public DTO query predicate is `lifecycle=ACTIVE AND liveRevisionId exists AND liveSummary exists`; validate joined revision belongs to article; do not return inconsistent document. Compare working content hash/version to live snapshot to derive unpublished changes.

### 8.2 Draft save and revisions

1. Editor fetches draft + version and a separate live summary. Autosave after ~2 seconds idle; serialize requests per editor tab, only send newest pending changes once previous save returns. Explicit save/checkpoint is available. Server validates schema, asset IDs, references and expectedDraftVersion; atomic increment on success. Distinguish server saved state from local unsaved changes.
2. On 409 preserve local text, show conflict with reload/copy/retry options; never silently overwrite. Retry transport failures safely using version/read reconciliation. On navigation warn about unsaved edits; no claim that browser unload guarantees persistence.
3. Create immutable checkpoint for explicit save with material difference, publish/schedule and restore (preserve outgoing draft if different); no revision for every autosave keystroke. Keep latest 50 ordinary revisions plus active live/schedule and any currently referenced operational revision; prune via reference-safe job. Restore creates a new editable draft/version and retains history; no live update.
4. Validate Tiptap nodes/marks with bounded depth, text length and allowed URL schemes. Generate sanitized HTML and searchable plain text from structured JSON; unique heading anchors, code blocks, reading time (proposed ~220 words/min, min 1), captions and tables. Reject arbitrary HTML, scripts, external arbitrary embeds, event handlers and unsafe URLs. Use only approved provider embed allowlist if enabled; initially links are enough for unsafe/unsupported embeds. Public rendering uses safe stored output with asset IDs mapped to approved URLs, not arbitrary client HTML.

### 8.3 Publish now and schedule

```mermaid
sequenceDiagram
 participant A as Studio
 participant P as Publishing service
 participant D as MongoDB
 participant R as Media/R2
 A->>P: Publish selected version + request key
 P->>D: Validate snapshot and reserve operation
 P->>R: Prepare and verify private derivatives
 P->>D: Transaction recheck version/state, slug, refs, schedule guard; set live pointer + projection + audit/job
 D-->>P: Committed live state
 P-->>A: Published summary
```

Use operation idempotency via durable publish job/operation key (including article, selected revision and request key). If immediate operation is queued, return 202 + status; only report published after committed state. Public media preparation is a distinct external side effect: prepare and verify private derivatives first. Do not copy bytes into the public bucket before the publication transaction commits. Use an application-controlled live-visibility gate serving from private storage and validate its performance in M0; do not claim an atomic R2+Mongo transaction. Post-commit promotion to R2 public CDN is retryable, and gated private-origin serving keeps the live article readable during promotion. Promotion checks current live references and authorization again; withdrawal racing with a promotion requires reconciliation and cleanup. Never copy unrelated draft assets, nor schedule images before due. Already released bytes cannot be guaranteed secret. Public URLs use stable application paths redirected to CDN only after verified ready; draft routes remain authenticated. Use no-store on gated responses and stable URL strategy tested before launch. This resolves the media-preparation failure gap without a second service.

In transaction: verify active state, selected snapshot/asset validity and authorization, slug ownership, current generation, draft version for immediate publish, and valid taxonomy. Insert revision if needed; swap live pointer, update live summary and series membership, mark canonical/aliases, preserve firstPublishedAt and update timestamp, cancel/supersede schedule if chosen, append audit and create relevant idempotent job records. Recheck after external preparation; on conflict do not expose new revision. Slug redirects only resolve to a live current canonical. After commit no-store public queries show new data; invalidate any future caches explicitly. Old URL 308 only while target live; otherwise 404.

Schedule creates immutable revision, UTC runAt and explicit IANA timezone (validate future time and DST ambiguity), increments generation and creates unique `publish:<articleId>:<generation>` job transactionally. Editor changes do not change scheduled revision. Job validates generation, lifecycle and exact revision both before expensive work and at commit; cancellation/reschedule increments generation, old jobs become no-ops; due state alone never exposes content. Manual publish cancels older scheduled action unless explicitly rescheduled. Failures visible in Studio, bounded retry; owner can retry only current schedule or create new schedule. No automatic newsletter dispatch.

### 8.4 Unpublish, archive, trash and recovery

Unpublish clears live pointer/projection and live membership, preserves draft and revisions, cancels schedule; archive also sets ARCHIVED. Trash sets TRASHED, `purgeAfter=trashedAt+30d`; public routes/search/sitemap/RSS/metadata all fail closed. Restore returns ACTIVE non-public draft, retains prior snapshots; never silently republishes. After 30 days eligible cleanup runs guarded purge (explicit early permanent delete from trash requires recent reauth and confirmation). Mark deletion state before bounded batches, disallow restore during purge, remove comments/reactions/bookmarks/history/revisions/media refs, retain only approved aggregate/audit/tombstone data, reconcile media orphan cleanup. Feedback references become safe unavailable placeholders. Preserve reader privacy and audit retention; no destructive TTL on article itself because dependent data must be cleaned safely. Trash and archive do not delete referenced media.

## 9. Media design and failure handling

Proposed uploads: article 10 MB, avatar 2 MB; JPEG/PNG/WebP/AVIF only; validate decoded content, dimensions and bounded pixels (suggest 32 MP cap, benchmark Sharp memory). Auth before multipart parsing, enforce streaming bytes and timeouts, temporary files cleaned on all paths. Strip metadata, re-encode validated images, derive widths (e.g. 480/960/1600 without upscale, avatar 256), store originals/private derivatives in private R2 bucket; write random immutable keys. No SVG or arbitrary remote fetch; validate asset ownership/purpose, sanitize filenames and alt/caption. Public brand assets use explicit owner release, avatars release only approved profile attribution. Draft preview private bytes or short-lived signed GET (e.g. 5 min), no public cache or logged query parameters. R2 API endpoint signs URLs; custom media domain used for public CDN only. Avoid double optimization with Next image handling; allowlist known media origins and test accessibility alt text/captions. Use lazy loading except appropriately prioritized hero/cover.

Upload stages `PROCESSING → READY/FAILED`; job reconciliation cleans partial keys, not referenced images. Reference update and deletion use transaction guard; refuse referenced delete with a safe list of referencing article IDs/titles to admin. Unreferenced grace (proposed 24h) before orphan cleanup; mark DELETING and retry external removal; never attach a deleting asset. Withdrawal revokes application visibility and schedules controlled origin/cache cleanup where no live references remain. Previously public bytes may persist in caches or copies; do not promise total revocation. Backups include private media and required manifests; restore verifies object references.

## 10. Reader community, feedback and privacy flows

### 10.1 Comment moderation

```mermaid
flowchart TD
 A[Verified reader posts] --> B{Trusted and unrestricted?}
 B -->|No trust| P[Pending]
 B -->|Yes| V[Approved visible]
 P -->|Owner approves| V
 P -->|Reject| X[Rejected private]
 V --> E[Reader edits]
 E --> M[Old approved text visible; pending edit private]
 M -->|Approve edit| V
 M -->|Reject edit| V
 V --> D[Remove or delete]
 D --> T[Placeholder when replies remain]
```

Every new interaction checks article live, commentsEnabled for new comments/replies, verified account, active status and restrictions. First eligible approval establishes trust in transaction with user guard, comment version and notification dedupe record; concurrent pending submissions remain pending (do not mass-approve). Admin may revoke trust or restrict comments; current trust checked per request. Admin comments automatically approved with author attribution. Two visible levels: reply to root or existing reply stored under rootId and optional replyToId; target same article and publicly visible. Pending root cannot receive public replies. Public query returns approved visibleText or necessary removed/deleted placeholder; no pendingText, moderation reason or reporter IDs. On material reader edit use pendingText while old approved version visible; approve swaps text, reject discards pending edit. Re-evaluate all material edits by default (proposed SDD decision consistent with TRD); owner edits audited. No notification until visible, avoid self-notification and duplicate reply events. Remove pin on removal; pin top-level approved comment only (proposed); stable sort pinned then newest or oldest; cap replies per root and paginate. Deletion preserves placeholders only if needed, scrub text; when parent gone never expose inaccessible content. Comment report unique per reporter and target; resolution and moderation audited. Plain text rendered escaped, length proposed 1–3000 chars, rate limits and abuse controls. Report reason required, detail optional bounded.

### 10.2 Library and notifications

Likes/saves use idempotent upsert/delete with compound unique index; concurrent duplicate-key handled as existing success, not error or double count. Public count from eligible records, own state fetched privately. History opt-in default false; explicit mutation after real reading interaction (not server render/prefetch), no collection for guests. History clear/delete/disable distinct; generation guard prevents stale writes on clear/disable, account record conditional update used in transaction to serialize competing writes. Clear one invalidates stale writes for that entry via generation as well. No admin reading history endpoint. In-app notifications created only for authorized events; recipient filter on every read/write; resolve target visibility when opened, generic unavailable message when gone. Poll/refetch on focus and lightweight interval only when active (proposed 60s); no WebSockets. Optional email preferences rechecked at dispatch, essential account mail independent, newsletter consent separate. Read-all applies to current recipient and records timestamp; 90-day retention, query expiry.

### 10.3 Feedback and contact

`SUBMITTED → UNDER_REVIEW → ACCEPTED → IN_PROGRESS → RESOLVED`; `UNDER_REVIEW → DECLINED`, owner may reopen with reason; direct resolution of simple correction allowed with recorded response. Version checked transitions; author responses are append-only bounded text, private reader/admin; accepted article request converts once to private idea, transaction creates association. Contact guest form validated/limited, stores minimal email/name/message, generic acknowledgment; no external auto-reply unless configured safely, no ticket SLA. Support links validated HTTPS, show only owner-approved real links and external destination; no payment processing. Public FAQs/legal/about stored as owner-approved safe content, no fake testimonials/metrics.

### 10.4 Account restriction and deletion

Suspension immediately prevents protected interactions; revoke sessions/increment authVersion; user can still read as guest and access controlled recovery/privacy channel after ownership verification. Comment-only restriction prevents new/edited comments, not bookmarks or privacy controls. Account deletion requires explicit confirmation/recent reauth; atomically mark DELETING, revoke sessions, increment authVersion, enqueue idempotent cleanup. Remove credentials/identities/tokens/private history/bookmarks/notifications, reactions and avatar refs; anonymize permitted approved public comments with generic Deleted reader attribution, scrub pending/rejected text and identifying fields; retain placeholders for replies. Suggestions/contact association scrub or delete according to approved policy; separate newsletter consent must be made clear, proposed deletion unsubscribes linked verified address and keeps minimal suppression/consent evidence only as needed. Do not delete unrelated guest subscription solely on unverified email match. Use bounded batches and checkpoints; final delete user document after required cleanup. Reconcile aggregate metrics without exposing individual history. Backups retained securely with deletion ledger/tombstone process on restore to prevent resurrection; communicate backup retention, not immediate total erasure. Retention/legal policy for feedback/contact, suppression, audit, logs and backups remains launch approval item (§17).

## 11. Durable jobs and external side effects

One polling loop in Render process, proposed 15s interval, concurrency 2 initially, per-handler caps and timeout. Due timestamps UTC. Claim atomically with `findOneAndUpdate` on READY/RETRY due or RUNNING expired lease, set fresh random claimToken, leaseUntil, increment attempts. If attempt limit reached transition DEAD (or NEEDS_REVIEW for uncertain external effect) rather than claim indefinitely. Heartbeat updates lease only with matching token and state; stale worker cannot acknowledge or commit guarded business transition. Handlers check lease/generation, especially before external side effects. Idempotency/fencing at business record as well: a lease alone cannot stop a slow worker from making external calls. External provider dedupe and reconciliation required. No exactly-once claim.

```text
READY/RETRY -> RUNNING -> SUCCEEDED
                       -> RETRY (bounded backoff)
                       -> DEAD (permanent/max attempts)
                       -> NEEDS_REVIEW (uncertain effect)
READY/RETRY -> CANCELLED
RUNNING with expired lease -> reclaimed with new token or terminal review
```

| Job type | Business key example | Retry/recovery behavior |
|---|---|---|
| PUBLISH | publish:article:generation | Recheck schedule generation and revision; committed live effect no-op |
| MAIL_AUTH | authmail:tokenId | Encrypted token payload; do not send expired/consumed token; 5 attempts |
| MAIL_NOTIFICATION | notifmail:notificationId | Recheck recipient/preferences and target; 5 attempts |
| CAMPAIGN_EXPAND | expand:campaign:generation:cursor | Transactional bounded recipient insertion and cursor; 5 attempts |
| CAMPAIGN_DELIVER | delivery:deliveryId | Consent/version check, durable provider key, uncertain review; 5 safe attempts |
| PROVIDER_EVENT | webhook:provider:eventId | Signed event persisted, dedupe, reconcile out-of-order; 5 attempts |
| ANALYTICS_RECONCILE | analytics:day:runKey | Recompute bounded counters without double addition; repeatable |
| PRUNE_REVISIONS / PURGE_ARTICLE | prune:article:runKey / purge:article:generation | Guard protected refs and lifecycle; checkpoint batches |
| MEDIA_PROMOTE / CLEANUP | media:asset:variant:operation | Verify object key/checksum; reference guard; retry idempotently |
| ACCOUNT_DELETE | delete:user:authVersion | Checkpoint cleanup; no user access during deletion |

Proposed retry delay min(30s × 2^(attempt-1), 30min) with jitter, lease ~60s (heartbeat ~20s, longer handler-specific if needed), max attempts generally 5. Permanent validation errors do not retry. Job lag target proposed p95 due start within 60s in healthy low-load environment; not exact-second guarantee or measured SLA. Admin sees redacted error/status, retry only safe eligible tasks, unknown external effect requires explicit reconciliation. On SIGTERM stop accepting new jobs, stop polling, drain bounded in-flight work within host grace, stop HTTP accepting requests, close pool after drain; expired lease recovers abrupt stop. Deployment overlap safe via CAS/lease, compatible migrations. Monitor queue depth, lag, dead jobs and provider quotas.

## 12. Email and newsletter workflows

### 12.1 Subscription and consent

Guest or reader submits email and explicit consent; normalize consistently, rate-limit and return neutral acknowledgment. Create/update PENDING subscription and confirmation token/job transactionally, never reactivate suppressed address without approved policy. Repeated subscription by ACTIVE address does not duplicate or reveal status. Confirm single-use token, set ACTIVE/consentVersion and consent timestamp/source. Unsubscribe scoped token or verified reader action, idempotent status change and consentVersion increment; marketing sends must recheck status/version immediately before dispatch, including retries. Support provider-required unsubscribe headers and one-click POST; token link GET shows confirmation page where feasible, not destructive. Essential account messages independent. No automatic subscription by Google/login, no automatic campaign on article publish.

### 12.2 Manual campaign

```mermaid
sequenceDiagram
 participant A as Studio
 participant C as Campaign service
 participant D as MongoDB
 participant J as Job worker
 participant R as Resend
 A->>C: Preview, test, explicit dispatch
 C->>D: Freeze content + cutoff + expansion job
 J->>D: Insert unique eligible delivery records in bounded pages
 J->>D: Claim delivery, recheck active consent/version
 J->>R: Send with persistent idempotency key
 R-->>J: Provider acceptance or error
 J->>D: Persist result
 R->>C: Signed webhook
 C->>D: Durable dedupe event and state reconciliation
```

Audience cutoff fixed on dispatch; include only subscriptions confirmed on/before cutoff and still active; newly resubscribed addresses after cutoff excluded. Snapshot consentVersion per delivery. Freeze subject/content and canonical article links; validate HTML, no private draft content unless owner explicitly composes newsletter copy for release. Send test via allowlisted verified address, not real list. Expansion by stable `_id` cursor, bounded (e.g. 100) and transactional cursor + inserts; campaign status QUEUED/SENDING then COMPLETED or PARTIAL_FAILED after expansion and all send attempts settle. COMPLETED means processing ended, not all recipients received mail. Cancel stops unsent work; cannot recall accepted sends. Consent check immediately prior to provider request minimizes but cannot eliminate race with an already in-flight send; serialize claim/consent changes where practical and document that boundary. Retry rate limits with backoff/Retry-After. Start bounded per-recipient sends or provider batches with stable exact batch membership and key; do not recompose uncertain batch. Persistent delivery records and unique `(campaignId,subscriptionId)` protect duplicate preparation. Resend idempotency window documented as 24h; after uncertain outcome beyond provider window, mark UNKNOWN/NEEDS_REVIEW, never blind resend. Provider acceptance not delivered; signed raw-body webhook verifies signature and timestamp, store unique event before ack, map by providerId; if event arrives before providerId persist, reconcile later. Out-of-order state precedence does not undo delivered/bounced/complained facts; suppression updates subscription and future delivery eligibility. No open/click claims absent instrumentation.

Templates via React Email for verification, recovery, security, reply/feedback and newsletter. Sender verification, SPF/DKIM/DMARC, unsubscribe handling and real restricted inbox verification before launch. Dev defaults to deterministic mock/sink; live test sends require allowlist and separate restricted key. Never run production recipient tests from dev. Log provider IDs and safe state only, no full token links or message bodies.

## 13. Admin AI writing assistant

MFA-admin endpoint validates closed task enum `IDEAS/TITLES/OUTLINE/DRAFT/REWRITE/GRAMMAR/EXPAND/SHORTEN/SUMMARY/SEO/TAGS/NEWSLETTER_EXCERPT`. Task-specific schema: articleId? and draftVersion?, selected text, user instruction/context, optional desired tone; bound input (~16k chars proposed), output and request duration (~30s proposed), concurrency 1–2, daily quota reserved atomically before provider call. Use `@google/genai` with configurable supported Gemini model, versioned prompt templates, server-only key; no private reader/feedback data. Structured outputs for titles/tags/SEO/outline, safe plain text or validated editor fragment for prose; reject malformed responses or unknown editor nodes. Treat model output as untrusted content; sanitize on conversion and later publication. Preview result and explicit insert/replace action on client; compare draftVersion before saving, preserve local changes; no automatic overwrite or publish. Errors 429/502 with clear retry advice; no unbounded retry or uncontrolled spend, track usage where available without storing raw prompts. No chatbot, embeddings, vector indexing or orchestration frameworks.

## 14. Public rendering, search and analytics

### 14.1 Page route map

| Surface | Routes (proposed) | Rendering / access |
|---|---|---|
| Home/discovery | `/`, `/articles`, `/search`, `/articles/[slug]` | Dynamic SSR, public, live-only |
| Topics/series | `/topics`, `/categories/[slug]`, `/tags/[slug]`, `/series`, `/series/[slug]` | SSR, live-only listings |
| Information | `/about`, `/newsletter`, `/support`, `/contact`, `/help`, `/privacy`, `/terms`, `/community-guidelines` | Public, real approved content |
| Auth | `/sign-in`, `/sign-up`, `/verify-email`, `/forgot-password`, `/reset-password`, `/auth/link-account`, `/newsletter/confirm`, `/newsletter/unsubscribe` | No-store/noindex; secure token POST |
| Library | `/my-library`, `/my-library/saved`, `/liked`, `/history`, `/discussions`, `/suggestions`, `/notifications`, `/settings` (last six nested under `/my-library`) | Session/ownership protected, no-store/noindex |
| Studio identity | `/studio/sign-in`, `/studio/mfa`, `/studio/mfa/enroll` | Restricted challenge, no-store/noindex |
| Studio | `/studio`, `/studio/articles`, `/studio/articles/new`, `/studio/articles/[id]/edit`, `/studio/articles/[id]/preview`, `/studio/articles/[id]/revisions`, `/studio/ideas` | MFA, client editor only where needed |
| Studio organization | `/studio/content/{categories,tags,series}`, `/studio/media` | MFA |
| Studio community | `/studio/community/{readers,discussions,reports,feedback,contact}` | MFA, consolidated navigation |
| Studio audience | `/studio/newsletter/{subscribers,campaigns}`, `/studio/newsletter/campaigns/[id]`, `/studio/analytics` | MFA |
| Studio settings | `/studio/settings`, `/studio/settings/security`, `/studio/settings/activity`, `/studio/settings/jobs` | MFA; recent reauth where needed |
| Feeds/system | `/sitemap.xml`, `/robots.txt`, `/rss.xml`, true not-found/error routes | Live only; status correct before streaming |

Route names are proposed screen design inputs, not final visual design. Auth route handlers check safe returnTo; guest can read without login. Public layout minimal nav Articles/Topics/Series/About, search and theme/sign-in; footer support/help/newsletter/legal. My Library compact personal tabs; Studio overview/publishing/content/media/community/newsletter/analytics/settings, not separate heavy apps. Theme light/dark/system, reduced motion, accessible focus/error/empty/success states, responsive. Next server components initial data; client components for editor, discussions, engagement, forms, charts; lazy-load Studio/editor bundles. TanStack Query for interactive state only, native fetch with CSRF; no duplicated global data state. Do not finalize visual tokens here; design discovery next.

### 14.2 SEO, search and cache

Live-only shared queries for homepage, detail, related, RSS, sitemap, metadata, taxonomy; use server-rendered title/body/headings, canonical and Open Graph, Article JSON-LD safe escaping, proper publish/update dates. Robots noindex private routes is not security; enforce auth and no-store. True 404/308 response before streaming as needed; verify in M0, not just client error page. No dynamic public cache initially to avoid withdrawal leakage; cache immutable hashed frontend assets/public derivatives, explicitly bypass shared cache for personalized or session-bearing responses. If later enabling short revalidation, prove visibility invalidation on unpublish, slug change, archive/trash and settings; no private preview cached. Related content uses same category/tags, exclude self; series order by live membership. Popular content only meaningful real view data; no fake cards.

MongoDB text index only live projection title/excerpt/search text; title weighting and normalized taxonomy filters, bounded query length and page sizes, stable order by score/date/ID; no regex from raw user input. Ensure search projection removed on withdrawal, verify index plan against representative data. Atlas Search optional only after evidence; no dedicated search service. Public articles require no JS for core content; interactive actions progressive enhancement where appropriate. WCAG 2.2 AA target and p75 CWV goals LCP 2.5s, INP 200ms, CLS 0.1 (upper bounds), lab tests before actual field data, never represent targets as achieved.

### 14.3 Metrics definitions and ingestion

| Metric | Definition |
|---|---|
| Views | Eligible public article page views (not SSR prefetch/bots where feasible); dedupe per article and short window, coarse privacy-conscious key |
| Popular articles/topics | Valid view totals in explicit UTC period; topic aggregation from live category/tag association, label current association attribution |
| Engagement | Current eligible likes/bookmarks and approved comments; trend additions separately labeled, not ambiguous engagement rate |
| Reader growth | Completed verified registrations in period; deleted accounts separately counted/net change; no private behavior |
| Subscriber growth | Confirmed active subscribers and net confirmations minus unsubscribes/suppressions, explicit period |
| Campaign results | Accepted/delivered/failed/skipped/unknown from durable records; no invented unique visitors, opens or clicks |

Client sends view after meaningful page visibility, rate limit and bot heuristics, no third-party fingerprinting. Dedupe digest short-lived keyed by coarse network/user-agent or anonymous ephemeral client key, avoid raw identifiers in analytics; document exact choice and consent in privacy notice before launch. Insert dedupe and increment daily counter in one transaction; duplicate-key means no additional view. Domain changes increment daily counters transactionally with first successful state transitions or derive counts from records; reconciliation recomputes only from durable source that exists, do not claim raw-event recovery where none retained. Delete/withdraw article hides public popularity but owner may retain aggregate history as policy permits. Date range bounded (proposed 366d), UTC day buckets and explicitly labeled timezone; no history-based admin analytics.

## 15. Security, operational and privacy controls

| Threat | Control / negative test |
|---|---|
| IDOR and privilege escalation | Actor-derived queries, separate admin MFA gate, own session/resource filters; test guessed IDs and wrong roles |
| Draft exposure | Live-only projection, preview auth, R2 private access, no-store, alias and metadata tests |
| XSS / injection | Tiptap schema + server sanitizer, escaped comments, URL allowlist, strict DTOs; NoSQL operator rejection |
| CSRF / open redirect | Synchronizer/preauth tokens, Origin checks, safe returnTo; OAuth state+nonce+PKCE |
| Session theft/replay | HttpOnly Secure cookies, opaque digests, expiry/revocation/rotation; MFA replay guard |
| Upload/SSRF | Byte/type/pixel caps, decode/re-encode, private storage, remote host allowlist; no arbitrary fetch |
| Abuse | Atomic counters, bounded quotas, Turnstile selected public forms, neutral errors, per-account/IP/operation scopes |
| Duplicate side effect | Unique indexes, transactions, business idempotency, job generation and provider reconciliation |
| Secret leakage | Environment schema, redacted Pino logs, no secrets in client bundle/audit/URLs |
| Provider spoofing | Verified raw-body signatures, timestamp replay checks and unique event ID |
| Destructive environment error | Separate scoped DB users/buckets/keys, guarded scripts, no prod CI data |

Proposed initial rate limits subject to M0 tuning: login 5 failures/15 min per account plus 30/15 min network; recovery/verification 3 sends/hour per address; registration/contact 5/hour network; comment 10/min account, report 10/hour account; upload 10/min admin, avatar 3/hour reader; AI daily configured limit, strict concurrency. Avoid denial by attacker locking victim indefinitely: temporary throttles and layered network/account checks, accessible recovery. Use HMAC scopes, TTL expiry and explicit windows. Return Retry-After. CSP test Next scripts/nonce compatibility, frame-ancestors, content-type nosniff, referrer policy, HTTPS/HSTS when correct host configuration verified. Audit append-only meaningful actions with actor/action/entity/outcome/time/request ID, redact private text. Provider errors sanitized, Pino logs structured. Health ready critical DB/config only; optional provider outage degrades affected feature rather than falsely reporting all application unavailable.

## 16. Environment configuration and deployment

### 16.1 Configuration contract (names proposed)

| Group | Environment variables (no actual values) |
|---|---|
| Runtime | NODE_ENV, APP_ENV, APP_ORIGIN, PORT, LOG_LEVEL, TRUST_PROXY_HOPS |
| MongoDB | MONGODB_URI, MONGODB_DB |
| Security | SESSION_DIGEST_KEY, CSRF_KEY, TOKEN_ENCRYPTION_KEY, TOTP_ENCRYPTION_KEY, RATE_LIMIT_KEY (versioned rotation strategy) |
| Google | GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_CALLBACK_URL |
| R2 | R2_ACCOUNT_ID, R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_PRIVATE_BUCKET, R2_PUBLIC_BUCKET, R2_PUBLIC_MEDIA_ORIGIN |
| Resend | RESEND_API_KEY, EMAIL_FROM, RESEND_WEBHOOK_SECRET, EMAIL_TRANSPORT, TEST_EMAIL_ALLOWLIST |
| Gemini | GEMINI_API_KEY, GEMINI_MODEL, AI_DAILY_LIMIT, AI_TIMEOUT_MS |
| Optional anti-abuse | TURNSTILE_SITE_KEY, TURNSTILE_SECRET_KEY |
| Jobs | JOBS_ENABLED, JOB_POLL_MS, JOB_CONCURRENCY, JOB_LEASE_MS |

Validate runtime config with Zod; APP_ENV dev/test/prod independent of NODE_ENV; origin exact trusted host; fail startup if required settings invalid. Key material generated cryptographically, separate environments and purposes, key IDs for encryption rotation. Only public site key intentionally exposed to browser. Feature integrations may use mock adapters in test; production enabled features must have configured verified providers before release. `.env.example` placeholders only. Redact URI credentials and signed URLs. Dev and test scripts fail if target database name/credential/bucket not explicitly allowed; no production destructive seed/reset.

### 16.2 Resource isolation

Shared Atlas account/cluster and service accounts may reduce overhead, but separate V1, `blogsy_v2_dev`, `blogsy_v2_test` (or ephemeral replica set), `blogsy_v2_prod` databases. Different scoped database users, separate R2 private/public buckets and tokens by environment, separate OAuth clients/callbacks and secrets. Shared Resend/Gemini billing accounts only with restricted dev keys/quotas and test allowlist; production mail sender verified. Local development, one Render always-on service for production, optional preview if budget approved. Production deploy from main only, no automatic dev deployment to live environment. Correlated quota/outage risk for shared accounts/cluster monitored; no assumption that shared provider account is free.

### 16.3 Deploy and recovery

M0: inspect actual Git state, tag v1.0.0 if not already tagged (verify commit), create/reuse dev from main, preserve history; V1 remains untouched. Build `npm ci`, typecheck/lint/test, workspace build + standard Next production build + compiled custom entry; start single process. Validate scripts and runtime, no standalone. Render always-on plan/region and Atlas plan/region owner confirms; one instance initially, bind $PORT, persistent DB/R2 not ephemeral disk. Health live process; readiness database connection and critical config with bounded timeout; expose only generic status. CI builds without real credentials, real provider tests separately approved/restricted. Release PR dev→main with owner approval, verify tree, provision fresh prod database/indexes, bootstrap owner/MFA, approved content/settings, verify real integrations, deploy and smoke test, tag v2.0.0. No manual deletion of main or force push. V1 backup/config/assets retained for rollback; never point V1 at V2 DB. Expand/contract schema changes and idempotent guarded migration ledger; no destructive startup. Rollback code and compatible data/config; DB migrations not automatically reversed by Git.

Backups: proposed RPO 24h/RTO 4h subject to paid plan and actual restore drill; encrypted, restricted DB backups plus R2 manifest/required objects, keys/config restoration runbook. Restore in isolated environment first, verify indices, sample article/media refs, account deletion tombstones and no sends/jobs until reconciled. Pause dispatch on restore to avoid duplicated email, inspect uncertain deliveries/schedule generation and provider events. Define documented owner alert path for job lag, provider failures, DB errors and uptime, not a new monitoring platform unless needed.

## 17. Retention, limits and outstanding decisions

| Data/policy | Design baseline |
|---|---|
| Session/token | Reader idle 7d/absolute 30d; verification 24h/reset 30m; TTL + explicit checks; shorter admin proposed |
| History | Off by default; 180 days since last activity; reader clear/delete/disable |
| Notifications | 90 days |
| Revisions | Latest 50 ordinary + protected live/scheduled; reference-safe pruning |
| Trash | 30 days; guarded cleanup, optional explicit earlier permanent delete |
| Rate/dedupe | Short-lived TTL windows; no raw network IDs retained in analytics |
| Audit/contact/feedback | Proposed owner-approved retention before launch; minimize private data; no indefinite retention by default |
| Suppression/consent and deliveries | Minimum records needed for opt-out, evidence and dedupe; define duration/legal basis before launch |
| Backups | Proposed cadence/retention after Atlas tier and privacy review; deletion recovery safeguards |
| Job/provider records | Retain enough for safe replay and reconciliation; terminal TTL only after approved retention |

Numerical defaults not already approved (upload dimensions, password policy, MFA shorter session, rate limits, campaign batch, job concurrency/poll, log retention, response sizes) are proposals; benchmark/security review and record changes. No legal compliance guarantee. Owner approves real publication/legal content, retention notice, hosting/provider plans and domains before launch. M0 architecture spike and provider feasibility remain blockers; strict media publication gate must be demonstrated. TD-15 clarification treated as accepted by latest response; document this assumption explicitly, no shared live data authorized. No exact dependency versions fixed here; use supported compatible versions after M0 checks.

## 18. Test matrix and traceability

| PRD requirement group | Design sections | Required evidence |
|---|---|---|
| PUB-01–10 | §§4,6,8,14 | Guest SSR discovery, taxonomy, article aids, sharing, canonical, true 404, private content negative checks, information pages |
| AUTH-01–07 | §§4,6,7,10,15 | Email verify/recover, Google subject/link collision, sessions expiry/revoke, admin bootstrap/MFA/replay, role/ownership, restrictions/deletion |
| LIB-01–07 | §§4,6,10 | Concurrent idempotent save/like, private history off/clear/disable race, own activity, returnTo safe |
| COM-01–07 | §§4,6,10 | First pending → approval/trust, concurrent first posts, edited pending text, replies/placeholder, pins/reports, notifications no leak |
| FDB-01–05 | §§6,10 | Private submission/status/response, convert once, guest contact validation/abuse, support FAQ |
| NOT-01–04 | §§4,10–12 | Recipient ownership, read-all, preference changes, visible-only notification, retry/dedupe |
| NWS-01–05; SUP-01–02 | §§6,10,12 | Double opt-in, manual frozen dispatch, consent race, duplicate/unknown send, webhook forgery, unsubscribe, safe external links |
| STD-01; ART-01–10; EDT-01 | §§4,6,8–9,14 | Draft CRUD/autosave conflicts, editor sanitizer, private preview, publish/schedule generation, archive/trash/revision restore, slugs, ideas |
| TAX-01–03; MED-01–02 | §§4,8–9 | Unique taxonomy and live series order, referenced deletion block, malicious upload/private media, promotion/cleanup failure |
| AI-01–04 | §§6,13 | Task contracts, preview/apply, no auto-publish, quota/timeout, no private data, nonadmin denial |
| ADM-01–02; ANA-01–03; SET-01–03; LOG-01 | §§4,6,10,14–16 | Accurate metrics, reader management, settings validation, audit redaction, no history admin view |
| NFR-01–11 | §§2,7–16 | Security/accessibility/performance/SEO, failures/restart, strict TS, privacy, health, CI, backup restore and responsive modern browsers |
| J-01–10 | §§7–14 | Playwright guest/reader/admin journeys plus MFA/recovery and failure paths |

Test layers: Vitest unit for schemas/state transitions/crypto helpers; Supertest API with actual isolated Mongo replica set for transactions/indexes, provider fixture adapters; Playwright across desktop/mobile and supported modern browsers, auth/MFA/security paths and no-JS article SSR; axe-core + manual keyboard/focus/contrast/screen-reader sample; Lighthouse/lab goals and actual CWV only when data exists. CI gates formatting, ESLint, strict typecheck, unit/integration/E2E, secret/dependency scan, reproducible build. Critical negative tests: guessed draft/revision/asset IDs, cache leak after withdrawal, stale autosave and job generation, signup/Google admin takeover, replay/CSRF, duplicate reactions and newsletter attempts, lease expiry during deploy, private history race, webhook out-of-order and suppression, user deletion + restore. Real provider smoke tests restricted: Google callback, R2 private/signed/gated/public bytes, Resend inbox/webhook, controlled Gemini, Render deploy/shutdown, backup restore. Mock tests do not establish live provider success. No critical/high security or release-blocking defects accepted at release. Detailed test IDs, fixtures and evidence created during implementation; this is a test design, not executed results.

## 19. Milestone dependencies and acceptance gates

| Milestone | Design deliverables and exit evidence |
|---|---|
| M0 Foundation | Git baseline + V1 tag, env isolation, custom Next/Express spike including real SSR status/streaming, strict workspace build, config/migrations, CI; no V1 effects |
| M1 Experience foundation | Approved design system, routes/shells, responsive states; public/Library/Studio reviewed |
| M2 Identity | Users/sessions/tokens/MFA/OIDC/verification/recovery, ownership and negative tests |
| M3 Publishing | Tiptap, draft/live snapshot, taxonomy/series, private R2 and safe public gate, publish/SEO; guest read verified |
| M4 Community | Library, privacy, reactions, comments, trust, moderation, reports and concurrency tests |
| M5 Communication | Feedback/contact, notifications, newsletter consent, delivery jobs/webhooks and failure tests |
| M6 Advanced editorial | Scheduling, revision restore, archive/trash, ideas, AI writing, lease/idempotency tests |
| M7 Administration | Reader management, real analytics, settings, audit/job operations; no private history exposure |
| M8 Release | All PRD gates, real provider checks, security/accessibility/performance/backup/rollback, owner release PR and production verification |

Implement foundational job/transaction/reference primitives when first required, not all collection scaffolds upfront. Design and implementation task plan follows approved milestones; no arbitrary delivery time or staffing assumptions. Keep PRD/TRD/SDD in `docs/product/PRD.md`, `docs/technical/TRD.md`, `docs/technical/SDD.md`; record deviations and evidence in PROJECT_STATUS and decision log. No repository modification authorized by this document alone.

## 20. References and review

Primary sources inspected in preparing this SDD: the exact uploaded `BLOGSY_V2_PRD_v1.0.md` and `BLOGSY_V2_TRD_v1.0.md`, plus approved discovery selections and owner acceptance in conversation. New design proposals are explicitly identified above. Technical constraints cross-checked against official references:

- Next.js custom server: https://nextjs.org/docs/app/guides/custom-server
- MongoDB transactions: https://www.mongodb.com/docs/manual/core/transactions/
- MongoDB unique indexes: https://www.mongodb.com/docs/manual/core/index-unique/
- MongoDB TTL indexes: https://www.mongodb.com/docs/manual/core/index-ttl/
- Resend idempotency: https://resend.com/changelog/idempotency-keys
- Remaining provider/security references inherited from TRD §22 (revalidate versions during M0).

Owner review: confirm design defaults or request targeted changes, then proceed to UI/UX Design Discovery. No source code executed, no provider credentials used, no deployment, performance measurements or repository writes performed. Custom server compatibility, media gate, provider quotas, actual schema/index/query behavior and privacy retention remain to be validated. This is the implementation design baseline, not a claim of production readiness.

**End of document.**
