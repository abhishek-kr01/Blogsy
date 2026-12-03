# Blogsy V2 — Screen Inventory & UX Specifications

**Version:** 1.0 • **Status:** Prepared for review • **Target:** `docs/design/SCREEN_SPECIFICATIONS.md`

## 1. Scope and reading guide

Derived from the approved PRD §6, SDD §14.1 route map and workflow sections, and Design Direction v1.0. Companion `DESIGN_SYSTEM.md` supplies visual tokens. Route paths are proposed SDD contracts; screens without a separate route are explicitly contextual. Screen IDs are design IDs, distinct from PRD requirement IDs. Do not add routes or features simply because a state needs illustration. No final screen images are included.

Roles: G = public/guest (also accessible to readers/admin unless otherwise noted), R = signed-in reader (appropriate verified identity and restrictions checked for interactions), A = MFA-authorized administrator, C = scoped authentication challenge (not full authorization). In all rows server authorization governs, not the UI.

Frame plan: D = desktop 1440×900; M = mobile 390×844; T = tablet 768×1024. Baseline each route template/major view D+M in light and dark, with T for shell and high-risk adaptive flows. Contextual panels have D+M only when layout changes, otherwise annotate on parent design. Shared states illustrated once and referenced everywhere. Dedicated state frames reserved for distinct layouts, consequential flows or confusing states. Do not multiply every state × every theme × every viewport. Show critical state variants in both themes on boards and verify all theme/state combinations in implementation. Mockup content must be labeled illustrative; fresh-production empty state is real.

Naming: `ID — Screen name — Desktop/Mobile/Tablet — Light/Dark — State`. For contextual variants append `.S01`, `.S02`, etc. ID prefixes below distinguish screen groups; never confuse with PRD IDs in the last column. Shared shell IDs: DS-04, DS-06. Keep navigation consistent with approved direction.

## 2. Reference boards (8)

| Design ID | Board | Required examples |
|---|---|---|
| DS-01 | Brand/foundations | Light/dark tokens, wordmark concept, typography, spacing, focus/contrast swatches |
| DS-02 | Controls/forms | Button variants, input/select/checkbox/radio/switch, date/time, validation, busy, disabled, keyboard focus |
| DS-03 | Editorial | Featured/standard/compact/text-only cards, title/metadata, prose, TOC, code/table/callout/caption, share |
| DS-04 | Shells | Public guest/signed-in/admin header, footer, Library navigation, Studio expanded/collapsed/mobile drawer, D/T/M |
| DS-05 | Data presentation | Filter toolbar, paginated table, row menu, sortable columns, metrics and chart/table alternatives |
| DS-06 | Feedback/overlays | Dialog, popover, drawer, toast, skeleton, no results, errors, restricted and confirmation |
| DS-07 | Reader/community | Comment roots/replies, pending/rejected/edit placeholder, pinned/author, report, personal rows, notifications |
| DS-08 | Editor/operations | Editor toolbar/settings, autosave, live/draft/schedule badges, AI preview, media states, email delivery distinctions |

## 3. Public publication and reading

| ID | Route / surface | Role | Composition and principal actions | Required variants | PRD references |
|---|---|---|---|---|---|
| PUB-01 | `/` | G | Header, compact masthead, featured story, latest articles, topics, series, popular when meaningful, author, newsletter, footer | Populated; fresh publication with honest welcome and no invented content; no feature or cover | PUB-01, PUB-08, NWS-01 |
| PUB-02 | `/articles` | G | Title, search, topic/sort controls, cards, pagination | Populated, filtered, empty, no results, retry | PUB-02, PUB-09 |
| PUB-03 | `/search` | G | Search field with query, results, filters, pagination | Initial query prompt, results, no matches, validation/error | PUB-02, PUB-09 |
| PUB-04 | `/topics` | G | Categories and tags, readable grouped lists | Populated, empty; no fake counts | PUB-03 |
| PUB-05 | `/categories/[slug]`, `/tags/[slug]` | G | Shared taxonomy detail template, description, article results | Populated, empty, missing taxonomy; filter preserved | PUB-02, PUB-03, PUB-09 |
| PUB-06 | `/series` | G | Series cards with summary and real published count if available | Populated, no published series | PUB-03 |
| PUB-07 | `/series/[slug]` | G | Series intro, ordered live articles, resume where available | Populated, empty, unavailable | PUB-03, PUB-06 |
| PUB-08 | `/about` | G | Publication purpose, genuine approved author details, article/contact links | Real author photo or no photo; no invented credentials | PUB-08 |
| ART-01 | `/articles/[slug]` | G | Title, optional summary/cover, author, published/updated, reading time, action row, 70ch prose, TOC if useful, related/series, discussion | Long technical article; short article/no cover; guest vs reader; missing/private routes same unavailable treatment | PUB-04, PUB-05, PUB-06, PUB-07, PUB-09, LIB-01, LIB-02, COM-01 |
| ART-02 | Article utilities (contextual) | G/R | TOC disclosure, sharing, copy code/link, like/bookmark, sign-in return | Mobile TOC, copy success/failure, saved/liked toggles, pending request, sign-in/verification prompt | PUB-05, PUB-07, LIB-01, LIB-02, LIB-07 |
| COM-01 | Article discussion section | G/R/A | Sort, root/reply list, composer, author badge, pin and reaction | Guest read-only, unverified, comments closed, first-time pending, trusted approved, empty | COM-01, COM-02, COM-03, COM-07 |
| COM-02 | Own comment edit/delete, report (contextual) | R/A | Edit/reply, delete confirm, report reason, status | Pending edit with prior approved text, rejected own edit, removed parent placeholder, duplicate report, restricted/rate limited | COM-03, COM-05, COM-06, COM-07 |

Article details must not show drafts or scheduled future revisions. Do not expose private content in error copy, metadata or previous-slug destinations. Maintain natural reading order on all widths. Article engagement does not force registration before reading.

## 4. Authentication and Studio security

| ID | Route / surface | Role | Composition and principal actions | Required variants | PRD references |
|---|---|---|---|---|---|
| AUTH-01 | `/sign-in` | G | Email/password, reveal password, Google, recovery, sign-up | Normal, field validation, generic invalid credentials, loading, network/rate limit, safe return | AUTH-02, AUTH-03, LIB-07 |
| AUTH-02 | `/sign-up` | G | Display name, email/password, Google, policies | Normal, validation, pending verification, neutral duplicate handling, network | AUTH-01, AUTH-02 |
| AUTH-03 | `/verify-email` | G/R | Verification confirmation, resend guidance | Pending, verified, invalid/expired/used, neutral resend result | AUTH-01 |
| AUTH-04 | `/forgot-password` | G | Email form, return to login | Validation, sending, neutral acknowledgment, rate limit | AUTH-04 |
| AUTH-05 | `/reset-password` | G | New password and confirmation | Valid, invalid/expired/used, validation, reset success/session revoked | AUTH-04 |
| AUTH-06 | `/auth/link-account` | C/R | Explain Google association and secure proof | Link required, reauth, verified link success, denied/conflict/cancel | AUTH-02 |
| AUTH-07 | Google callback outcome (contextual) | G/C | Safe navigation or explicit retry/link | Cancelled, invalid callback, provider unavailable; never disclose tokens | AUTH-02, AUTH-03 |
| SEC-01 | `/studio/sign-in` | G | Focused owner password form, neutral errors | Normal, invalid, busy, rate limit, restricted MFA continuation | AUTH-06 |
| SEC-02 | `/studio/mfa` | C | TOTP verification, use recovery code, retry | Invalid/expired code/challenge, recovery-code mode, success, throttled | AUTH-06, SET-03 |
| SEC-03 | `/studio/mfa/enroll` | C/A | Setup instructions, authenticator QR/manual secret, verify, recovery codes | Setup, verification failure, recovery-code acknowledgment; secrets visible only here | AUTH-06, SET-03 |
| SEC-04 | Sensitive action reauth/recovery (contextual) | A/C | Confirm required proof, cancel safely | Expired proof, invalid/recovery, success resumes intended action; no MFA bypass | AUTH-06, SET-03 |

Use focused centered Studio forms; reader forms may have a restrained editorial panel on desktop. Secure token GET landing pages do not silently perform mutations. Loading and error states never display raw provider exceptions or credentials. A restricted challenge is not a logged-in Studio session.

## 5. My Library and account

All following routes under `/my-library` require a session and ownership checks. Account status and verification gates follow SDD; no public reader profiles or activity dashboards added.

| ID | Route / surface | Role | Composition and principal actions | Required variants | PRD references |
|---|---|---|---|---|---|
| LIB-01 | `/my-library` | R | Default personal reading space, simple navigation to saved/liked/history; no KPI dashboard | Fresh library, populated, history disabled | LIB-01, LIB-04, LIB-06 |
| LIB-02 | `/my-library/saved` | R | Saved compact article rows, remove, pagination | Empty, populated, unavailable item, remove failure | LIB-01 |
| LIB-03 | `/my-library/liked` | R | Liked rows, unlike | Empty, populated, inaccessible article | LIB-02 |
| LIB-04 | `/my-library/history` | R | Opt-in, recent items, continue reading, individual delete, clear/disable | Off by default, opted in empty/populated, clear confirmation, disable separate from clear | LIB-03, LIB-04 |
| LIB-05 | `/my-library/discussions` | R | Own comments/replies, article context, status | Empty, pending, approved, rejected/removed, inaccessible article | LIB-05, COM-02, COM-06 |
| LIB-06 | `/my-library/suggestions` | R | Own suggestions, status, responses; new request | Empty, list, status/detail, article unavailable | FDB-01, FDB-02, LIB-05 |
| FDB-01 | Suggestion composer/detail (contextual Library/article) | R | Type, title/body, optional article reference, private response history | Validation, sent, failure, status changes, decline/resolution | FDB-01, FDB-02, FDB-05 |
| NTF-01 | `/my-library/notifications` | R | Read/unread list, mark read/all, safe links | Empty, mixed read/unread, inaccessible target, retry | LIB-05, NOT-01, NOT-04 |
| LIB-07 | `/my-library/settings` | R | Profile, display name, avatar/bio, account/security, privacy, notification/newsletter preferences | View/edit, saved/failure, provider-only password guidance, verification needed | AUTH-04, AUTH-05, LIB-06, NWS-05, NOT-02 |
| LIB-08 | Account security and deletion (settings panels) | R | Change password/email with verification as supported, session list/revoke/all sign-out, delete account | Reauth, email change pending if enabled, confirmation, processing, completion; deletion revokes sessions | AUTH-03, AUTH-04, AUTH-05, AUTH-07 |

Notification preferences and newsletter consent stay separate. History disabled prevents new recording but does not implicitly clear existing data. Do not represent future account deletion as completed until the backend confirms it. No private reading history in Studio.

## 6. Newsletter, support and public information

| ID | Route / surface | Role | Composition and principal actions | Required variants | PRD references |
|---|---|---|---|---|---|
| NWS-01 | `/newsletter` + embedded subscription forms | G | Value description, email, explicit consent, privacy link | Empty form, invalid, sending, neutral check-inbox result, failure | NWS-01 |
| NWS-02 | `/newsletter/confirm` | G | Confirm subscription through token action | Ready, confirmed, expired/invalid/used, retry guidance | NWS-01 |
| NWS-03 | `/newsletter/unsubscribe` | G | Scoped unsubscribe, no sign-in requirement | Confirm, already unsubscribed, invalid, success | NWS-05 |
| SUP-01 | `/support` | G | Share, subscribe, recommend/appreciation, optional configured external contribution links | Nonfinancial only; with valid external link; no payment widget | SUP-01, SUP-02 |
| SUP-02 | `/contact` | G | Name optional, email, subject, message, inquiry/bug type | Validation, neutral acknowledgment, failure, rate/abuse challenge | FDB-04, FDB-05, SUP-01 |
| SUP-03 | `/help` | G | FAQ, article/support links | Accessible disclosure; honest approved content | PUB-08, FDB-05 |
| SUP-04 | `/privacy`, `/terms`, `/community-guidelines` | G | Shared legal reading template, effective date if approved, headings/links | Long/short content; owner-approved policy required before launch | PUB-08, FDB-05 |

## 7. Studio foundation and publishing

Every Studio route below requires MFA-authorized admin. Global shell navigation groups eight areas as specified in DS-04; contextual notifications use topbar, not extra primary destination. Use real data and show status, not fabricated dashboard analytics.

| ID | Route / surface | Role | Composition and principal actions | Required variants | PRD references |
|---|---|---|---|---|---|
| STD-01 | `/studio` | A | Overview, new article action, real counts/trends, recent articles, needs attention | Fresh installation zero/no-data, populated, failure | STD-01, NOT-03 |
| EDT-01 | `/studio/articles` | A | Search, status filters, sort, pagination, create/duplicate/edit/preview actions | Empty, drafts, published+draft changes, scheduled, archived, trash, no results | ART-01, ART-07, ART-08 |
| EDT-02 | `/studio/articles/new`, `/studio/articles/[id]/edit` | A | Writing workspace, title/excerpt/cover, Tiptap toolbar/content, metadata, autosave, save/preview/publish/schedule | New draft, saved, live with unpublished changes, scheduled snapshot, saving/failure, conflict, offline, unsaved navigation | ART-01, ART-02, ART-04, ART-05, ART-09, EDT-01 |
| EDT-03 | `/studio/articles/[id]/preview` | A | Reader-style private preview, return to editor, preview marker | Draft, scheduled/revision context if applicable, missing asset/unauthorized | ART-03, PUB-09 |
| EDT-04 | Publish/update dialog (editor context) | A | Validate selected draft/revision, visible metadata summary, explicit publish | Validation block, submitting/queued, committed success, uncertain/failure, stale conflict | ART-04, ART-09 |
| EDT-05 | Schedule dialog (editor context) | A | Date/time, timezone, immutable revision, confirm, edit/cancel | Scheduled, future validation, ambiguous time, later draft differs, failed/retry/cancel | ART-05 |
| EDT-06 | `/studio/articles/[id]/revisions` | A | Version list, protected live/scheduled labels, preview/compare/restore | Empty, protected, selected revision, restore confirmation and result | ART-06 |
| EDT-07 | Article lifecycle confirmations (list/editor) | A | Unpublish, archive, trash, restore, permanent delete | Consequences explained, nonpublic restore, blocked dependency, recent reauth, purge pending/failure | ART-07, ART-08 |
| EDT-08 | `/studio/ideas` | A | Lightweight private ideas list, notes, priority/status, convert to draft | Empty, create/edit/archive, accepted suggestion link, converted | ART-10, FDB-03 |
| EDT-09 | Editor metadata and SEO (panel/drawer) | A | Slug, excerpt, category, tags, one series/order, feature/comments settings, metadata preview | Invalid/duplicate slug, redirect note, taxonomy unavailable, no cover | ART-01, ART-09, TAX-01, TAX-02, TAX-03 |
| EDT-10 | Contextual AI assistance (editor/ideas/newsletter) | A | Task picker, selected text/context, generate, output preview, explicit insert/replace/reject | Generating, valid result, failed/quota, stale selection, confirm replacement | AI-01, AI-02, AI-03, AI-04 |

Publishing status is multidimensional; do not model every combination as a single mutually exclusive status. Never mark saved on local changes alone, published before committed live state, or automatically publish restored content. No AI chatbot.

## 8. Studio organization and media

| ID | Route / surface | Role | Composition and principal actions | Required variants | PRD references |
|---|---|---|---|---|---|
| TAX-01 | `/studio/content/categories` | A | List, search, create/edit name/slug/description, association count | Empty, validation/duplicate, delete blocked by associations | TAX-01 |
| TAX-02 | `/studio/content/tags` | A | List, search, create/rename, association management | Empty, duplicate, blocked delete | TAX-02 |
| TAX-03 | `/studio/content/series` | A | Series list, detail panel, edit and ordered memberships | Empty, create/edit, accessible reorder buttons, conflicts, remove association | TAX-03 |
| MED-01 | `/studio/media` | A | Asset grid/list, search, upload, select, alt/caption, usage detail | Empty, processing/ready/failed, validation, referenced deletion blocked, deletion pending | MED-01, MED-02 |
| MED-02 | Media picker/upload/details (editor/settings contextual) | A | Reuse or upload image; preview, alt text/caption, select/remove | Private preview, invalid format/size, processing/failure, ready, retry | MED-01, MED-02 |

One primary category, multiple tags and at most one ordered series. Reorder has keyboard equivalent. No nested category hierarchy, freeform website builder or media editor suite. Never offer public draft media links.

## 9. Studio community and communication

| ID | Route / surface | Role | Composition and principal actions | Required variants | PRD references |
|---|---|---|---|---|---|
| MOD-01 | `/studio/community/readers` | A | Reader list/filter, contextual account details, suspension/restore/comment restriction/trust actions | Empty, active/restricted/suspended, confirm, conflict, failure | ADM-01, AUTH-07, COM-04 |
| MOD-02 | `/studio/community/discussions` | A | Pending/approved/rejected filters, article/thread context, approve/reject/remove/pin | First comment, pending material edit with old/new text, approved, removed, conflict | COM-02, COM-04, COM-06, ADM-02 |
| MOD-03 | `/studio/community/reports` | A | Report queue, target/context, private reporter, resolve/moderate | Empty, open/resolved, target unavailable, conflict | COM-04, COM-05, ADM-02 |
| MOD-04 | `/studio/community/feedback` | A | Type/status filters, private detail, response, status transition, convert to idea | Empty, submitted, accepted/in progress/resolved/declined, stale status | FDB-01, FDB-02, FDB-03, ADM-02 |
| MOD-05 | `/studio/community/contact` | A | Private contact inbox, read/detail/resolve per SDD; no support ticket system | Empty, unread/read, resolved, unavailable | FDB-04, FDB-05, ADM-02 |
| NTF-02 | Studio notifications (topbar panel) | A | Moderation/report/feedback alerts, publishing/newsletter failure, safe destination | Empty, unread/read, failed job, target unavailable | NOT-03, NOT-04 |

No routine access to private reader history. Show only operationally necessary account data, record moderation decisions and confirm consequential restrictions.

## 10. Studio newsletter, analytics and settings

| ID | Route / surface | Role | Composition and principal actions | Required variants | PRD references |
|---|---|---|---|---|---|
| CMP-01 | `/studio/newsletter/subscribers` | A | List, filter active/pending/unsubscribed/suppressed, real totals | Empty, mixed consent statuses, no results | NWS-02, NWS-05 |
| CMP-02 | `/studio/newsletter/campaigns` | A | Campaign list, create draft, status and delivery summary | Empty, draft, queued/sending, completed/partial failed/cancelled | NWS-03, NWS-04 |
| CMP-03 | `/studio/newsletter/campaigns/[id]` | A | Draft subject/content, source article or custom copy, preview, test, explicit dispatch; read-only after dispatch | Draft validation, preview, test accepted/failure, frozen dispatch, progress, results | NWS-03, NWS-04, AI-01 |
| CMP-04 | Campaign dispatch and cancellation (contextual) | A | Eligible audience/cutoff, confirm send, cancel unsent only, reconciliation detail | Confirm, queued, uncertain provider result, needs review, partial failure, cancel warning | NWS-03, NWS-04 |
| ANL-01 | `/studio/analytics` | A | Range filter, article views/popular/topics/engagement, reader/subscriber growth, delivery results, accessible metric table | No data, actual zeros, populated, unavailable metric, retry | ANA-01, ANA-02, ANA-03 |
| SET-01 | `/studio/settings` | A | Consolidated publication/author/brand, SEO, editorial/community, support, email/notification, AI limits | Configured/unconfigured, validation, unsaved changes, save failure; secrets never shown | SET-01, SET-02, SUP-02 |
| SET-02 | `/studio/settings/security` | A | Owner profile/password, sessions, MFA/recovery management and sign-out | Reauth, revoke, regenerate recovery codes as supported, explicit confirmation | SET-03, AUTH-06 |
| SET-03 | `/studio/settings/activity` | A | Administrative audit list, event/actor/time/filter, safe details | Empty, filtered, populated, redacted sensitive details | LOG-01 |
| SET-04 | `/studio/settings/jobs` | A | Operational job list/details, due/claimed/succeeded/retry/failed status, authorized recovery actions | Empty, queued/running/retry, exhausted, unknown side effect review; no blind retry | NOT-03, ART-05, NWS-04, SET-02 |

Newsletter confirmation must distinguish provider acceptance from final delivery. No open/click or unique-visitor charts unless the underlying approved implementation actually supports those measures. Production start empty. Settings do not expose secret values or create a new theme builder. Jobs screen is operational, not a generic task orchestration product.

## 11. System states and email templates

| ID | Surface | Role | Required treatment | PRD references |
|---|---|---|---|---|
| SYS-01 | Not found / unavailable | G/R/A | Truthful 404 with safe navigation; private content indistinguishable from missing publicly | PUB-09, PUB-10 |
| SYS-02 | Access/session restrictions | G/R/A/C | 401 session expired, safe sign-in return, 403 forbidden/verification/restriction, MFA challenge | AUTH-03, AUTH-06, AUTH-07 |
| SYS-03 | Request/system failure | G/R/A | Inline 422 errors, 409 stale edit preserving local changes, 429 rate limit, 502/503 dependency failure, offline, retry, request reference if appropriate | PUB-10, ART-02, AI-04, COM-05 |
| SYS-04 | Shared loading/empty/success | G/R/A | Skeletons, truthful empty/no results, completed confirmation and accessible announcements | PUB-10, STD-01 |
| EML-01 | Transactional email templates | G/R/A | Verification, recovery, security/account, reply/feedback notification; concise single action, expiry where relevant, no secrets in preview mockups | AUTH-01, AUTH-04, NOT-02 |
| EML-02 | Newsletter email templates | G/R | Confirmation and manual campaign, readable mobile content, unsubscribe and real sender identity | NWS-01, NWS-03, NWS-05 |

Sitemap, robots, RSS and server redirects require contract testing, not separate UI designs. Browser OAuth provider pages are external and are not redesigned. No screen is needed for internal API endpoints. Email clients need separate responsive rendering tests.

## 12. High-risk state storyboard (dedicated frames)

Use these named variants of existing parent screens, not new routes. Show desktop/mobile where materially different; review both themes and tablet where adaptive behavior matters.

| Parent | State frames / journey | Critical assertion |
|---|---|---|
| PUB-01 | `.S01` fresh publication; `.S02` populated | No fake launch content; conditional sections disappear naturally |
| ART-01 / ART-02 | Guest invokes bookmark → sign-in → safe return; mobile TOC | No forced account wall; intention restored only when safe |
| COM-01 / COM-02 | First comment pending → approval; material edit pending; removed parent | Pending text private; old approved text persists during review; replies intact |
| AUTH-03 / AUTH-05 / AUTH-06 | Valid, expired and used links; linking conflict with proof | No enumeration or silent linking |
| SEC-02 / SEC-03 / SEC-04 | Enrollment, verification, recovery, failed/expired challenge, recent reauth | No full Studio access before MFA; no recovery bypass |
| LIB-04 | History disabled, enabled, clear and disable confirmations | Separate actions; explicit privacy controls |
| LIB-08 | Delete account confirmation → processing → signed out | No false immediate deletion claim |
| EDT-02 | Saving/saved; dirty/offline; stale conflict; live + changed draft | Preserve edits and distinguish server state |
| EDT-04 / EDT-05 | Publish validation → queued/committed; schedule timezone and immutable revision; cancellation/failure | No early public access; old live survives failed update |
| EDT-06 / EDT-07 | Restore revision, trash restore, permanent delete | Restore draft only; irreversible action reauth and dependency check |
| EDT-10 | Output preview, reject/insert, stale selection, quota/provider failure | No automatic overwrite or publish |
| MED-01 | Processing/failed/ready, blocked referenced deletion | No orphan live content or draft leak |
| MOD-02 / MOD-04 | Approve/reject pending edit; status change and response | Correct permissions and private information |
| CMP-03 / CMP-04 | Test send → preview → dispatch → processing → partial/unknown; cancel | No duplicates, no misleading delivery totals |
| SET-04 | Failed job and uncertain external side effect | Retry only safe actions, review uncertain outcome |

## 13. Design sequence and Stitch handoff

| Batch | Coverage | Gate before proceeding |
|---|---|---|
| A — Foundations | DS-01–08 | Token, typography, focus, light/dark and shell consistency |
| B — Vertical slice | PUB-01, ART-01/02, AUTH-01/02, COM-01, LIB-02, STD-01, EDT-02/03/04, SEC-01/02 | Read → sign in → save/comment; admin draft → preview → publish; review desktop/mobile and both themes |
| C — Public and identity | Remaining PUB/ART/AUTH/SEC/SUP/NWS, SYS baseline, email templates | Public discovery/SEO-safe states, verification/recovery/MFA flows |
| D — Reader community | LIB/FDB/COM/NTF reader | Own activity, privacy, discussion and feedback paths |
| E — Studio publishing | Remaining EDT/TAX/MED | Full editorial workflow, scheduling, revision, media and AI safety |
| F — Studio operations | MOD/CMP/ANL/SET/NTF-02 | Moderation, delivery, metrics, settings and recovery |
| G — QA | High-risk storyboard, tablet, theme and state audit | All inventory requirements accounted for; no invented functionality |

Each Stitch batch uses approved design system and relevant inventory rows as input. Do not regenerate previously approved frames unnecessarily. Maintain stable IDs, shared components and named variations. Use realistic but illustrative content and neutral no-data mockups. Provide a link/ID to actual generated frame in design review log once generated; no fictitious frame IDs. Export editable design artifacts where tool supports it; inspect generated screens against this contract before development.

## 14. Acceptance checklist

- All PRD §6 identifiers traced by inventory rows or shared behavior; nonvisual server invariants remain testable in TRD/SDD.
- Each distinct SDD page route has an explicit template; grouped routes reuse shared layout intentionally. Auth callback/feeds/system endpoints not mistakenly treated as independent screens.
- Every primary design has desktop/mobile, intentional light/dark, and appropriate tablet behavior. High-risk state storyboard verified; shared states referenced, not duplicated blindly.
- Typography, token roles, spacing, touch sizes, contrast and focus consistent across areas. Actual font and responsive rendering verified later; no claimed accessibility certification.
- Guest/public/reader/admin boundaries represented; no private history in Studio, draft leak, account enumeration, false saved/published/delivered state, or public AI assistant.
- Empty launch states genuine; no fake metrics or placeholder functionality shipped. No intrusive subscription or login prompt.
- Final copy, production logo, photography, legal text, configured external links and actual integrations reviewed before release.
- Design exceptions documented and reviewed against PRD/TRD/SDD; no scope expansion by generated mockups.

## 15. Remaining design decisions

This inventory proposes exact screen grouping, IDs, batch ordering, and state naming. These are design-level decisions, not new product scope. Final route naming follows engineering review. Specific configuration-dependent behaviors (email change, approved embeds, external support links, provider errors) must match implemented SDD gates. The full Stitch prompt package, actual screen generation, visual QA, logo production and repository changes remain pending.
