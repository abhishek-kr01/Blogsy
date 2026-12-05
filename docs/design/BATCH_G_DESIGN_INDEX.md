# Blogsy V2 canonical design-reference index

[Open the Stitch project](https://stitch.google.com/projects/9721708392284418396) · [Batch G audit and handoff](BATCH_G_HANDOFF.md) · [All frame IDs and variants](BATCH_G_FRAME_TRACKER.csv)

Use the original design ID in this index. To find a canvas frame, use its exact title from the CSV or its stable Stitch screen ID. The connector exposes resource IDs and a verified project URL. D, M and T mean desktop, mobile and tablet. L and Dk mean light and dark.

The references below are candidates. The index records canvas existence and original inventory mappings separately from owner approval. Batch G deviations and generation results are in the handoff. Existing engineering approvals and known differences remain in the milestone records.

[Screen specifications](SCREEN_SPECIFICATIONS.md) · [Design direction](DESIGN_DIRECTION.md) · [Design system](DESIGN_SYSTEM.md) · [PRD](../product/PRD.md) · [TRD](../technical/TRD.md) · [SDD](../technical/SDD.md) · [Decision log](../technical/DECISION_LOG.md)

G means public/guest, R signed-in reader, A MFA-authorized administrator and C scoped authentication challenge. Shared board **DS-04** supplies the public, Library and Studio shells. **DS-06** supplies shared loading, error, overlay and feedback patterns. Product authorization, data and feature gates come from the PRD, TRD, SDD and accepted decisions.

## Batch A

| Original ID and surface     | Required roles, actions and states                                                                                                                                  | Stitch coverage                                                                                   | Handoff                                          |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| **DS-01** Brand/foundations | Reference board · Shared component reference · Light/dark tokens, wordmark concept, typography, spacing, focus/contrast swatches                                    | 4 mapped · Original inventory and reference-board scope · 0 source reviews · [candidates](#ds-01) | M1/M8 · Approved design tokens · Shared patterns |
| **DS-02** Controls/forms    | Reference board · Shared component reference · Button variants, input/select/checkbox/radio/switch, date/time, validation, busy, disabled, keyboard focus           | 4 mapped · Original inventory and reference-board scope · 0 source reviews · [candidates](#ds-02) | M1/M8 · Approved design tokens · Shared patterns |
| **DS-03** Editorial         | Reference board · Shared component reference · Featured/standard/compact/text-only cards, title/metadata, prose, TOC, code/table/callout/caption, share             | 4 mapped · Original inventory and reference-board scope · 0 source reviews · [candidates](#ds-03) | M1/M8 · Approved design tokens · Shared patterns |
| **DS-04** Shells            | Reference board · Shared component reference · Public guest/signed-in/admin header, footer, Library navigation, Studio expanded/collapsed/mobile drawer, D/T/M      | 6 mapped · Original inventory and reference-board scope · 0 source reviews · [candidates](#ds-04) | M1/M8 · Approved design tokens · Shared patterns |
| **DS-05** Data presentation | Reference board · Shared component reference · Filter toolbar, paginated table, row menu, sortable columns, metrics and chart/table alternatives                    | 4 mapped · Original inventory and reference-board scope · 0 source reviews · [candidates](#ds-05) | M1/M8 · Approved design tokens · Shared patterns |
| **DS-06** Feedback/overlays | Reference board · Shared component reference · Dialog, popover, drawer, toast, skeleton, no results, errors, restricted and confirmation                            | 4 mapped · Original inventory and reference-board scope · 0 source reviews · [candidates](#ds-06) | M1/M8 · Approved design tokens · Shared patterns |
| **DS-07** Reader/community  | Reference board · Shared component reference · Comment roots/replies, pending/rejected/edit placeholder, pinned/author, report, personal rows, notifications        | 4 mapped · Original inventory and reference-board scope · 0 source reviews · [candidates](#ds-07) | M1/M8 · Approved design tokens · Shared patterns |
| **DS-08** Editor/operations | Reference board · Shared component reference · Editor toolbar/settings, autosave, live/draft/schedule badges, AI preview, media states, email delivery distinctions | 4 mapped · Original inventory and reference-board scope · 0 source reviews · [candidates](#ds-08) | M1/M8 · Approved design tokens · Shared patterns |

## Batch B

| Original ID and surface                                         | Required roles, actions and states                                                                                                                                                                                                                                 | Stitch coverage                                                                                      | Handoff                                                                              |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| **PUB-01** `/`                                                  | G · Header, compact masthead, featured story, latest articles, topics, series, popular when meaningful, author, newsletter, footer · Populated; fresh publication with honest welcome and no invented content; no feature or cover                                 | 8 mapped · Original inventory and reference-board scope · 2 source reviews · [candidates](#pub-01)   | M3 · DS-03/04/06 · PUB-01, PUB-08, NWS-01                                            |
| **ART-01** `/articles/[slug]`                                   | G · Title, optional summary/cover, author, published/updated, reading time, action row, 70ch prose, TOC if useful, related/series, discussion · Long technical article; short article/no cover; guest vs reader; missing/private routes same unavailable treatment | 8 mapped · Original inventory and reference-board scope · 1 source reviews · [candidates](#art-01)   | M3/M4 · DS-03/04/06 · PUB-04, PUB-05, PUB-06, PUB-07, PUB-09, LIB-01, LIB-02, COM-01 |
| **ART-02** Article utilities (contextual)                       | G/R · TOC disclosure, sharing, copy code/link, like/bookmark, sign-in return · Mobile TOC, copy success/failure, saved/liked toggles, pending request, sign-in/verification prompt                                                                                 | 4 mapped · Original inventory and reference-board scope · 1 source reviews · [candidates](#art-02)   | M3/M4 · DS-03/04/06 · PUB-05, PUB-07, LIB-01, LIB-02, LIB-07                         |
| **COM-01** Article discussion section                           | G/R/A · Sort, root/reply list, composer, author badge, pin and reaction · Guest read-only, unverified, comments closed, first-time pending, trusted approved, empty                                                                                                | 18 mapped · Original inventory and reference-board scope · 1 source reviews · [candidates](#com-01)  | M4 · DS-02/04/06/07 · COM-01, COM-02, COM-03, COM-07                                 |
| **AUTH-01** `/sign-in`                                          | G · Email/password, reveal password, Google, recovery, sign-up · Normal, field validation, generic invalid credentials, loading, network/rate limit, safe return                                                                                                   | 16 mapped · Original inventory and reference-board scope · 1 source reviews · [candidates](#auth-01) | M2 · DS-02/04/06 · AUTH-02, AUTH-03, LIB-07                                          |
| **AUTH-02** `/sign-up`                                          | G · Display name, email/password, Google, policies · Normal, validation, pending verification, neutral duplicate handling, network                                                                                                                                 | 20 mapped · Original inventory and reference-board scope · 0 source reviews · [candidates](#auth-02) | M2 · DS-02/04/06 · AUTH-01, AUTH-02                                                  |
| **SEC-01** `/studio/sign-in`                                    | G · Focused owner password form, neutral errors · Normal, invalid, busy, rate limit, restricted MFA continuation                                                                                                                                                   | 18 mapped · Original inventory and reference-board scope · 1 source reviews · [candidates](#sec-01)  | M2 · DS-02/04/06 · AUTH-06                                                           |
| **SEC-02** `/studio/mfa`                                        | C · TOTP verification, use recovery code, retry · Invalid/expired code/challenge, recovery-code mode, success, throttled                                                                                                                                           | 18 mapped · Original inventory and reference-board scope · 18 source reviews · [candidates](#sec-02) | M2 · DS-02/04/06 · AUTH-06, SET-03                                                   |
| **LIB-02** `/my-library/saved`                                  | R · Saved compact article rows, remove, pagination · Empty, populated, unavailable item, remove failure                                                                                                                                                            | 10 mapped · Original inventory and reference-board scope · 1 source reviews · [candidates](#lib-02)  | M4 · DS-02/04/06/07 · LIB-01                                                         |
| **STD-01** `/studio`                                            | A · Overview, new article action, real counts/trends, recent articles, needs attention · Fresh installation zero/no-data, populated, failure                                                                                                                       | 10 mapped · Original inventory and reference-board scope · 0 source reviews · [candidates](#std-01)  | M7 · DS-02/04/05/06 · STD-01, NOT-03                                                 |
| **EDT-02** `/studio/articles/new`, `/studio/articles/[id]/edit` | A · Writing workspace, title/excerpt/cover, Tiptap toolbar/content, metadata, autosave, save/preview/publish/schedule · New draft, saved, live with unpublished changes, scheduled snapshot, saving/failure, conflict, offline, unsaved navigation                 | 36 mapped · Original inventory and reference-board scope · 35 source reviews · [candidates](#edt-02) | M3 · DS-02/04/06/08 · ART-01, ART-02, ART-04, ART-05, ART-09, EDT-01                 |
| **EDT-03** `/studio/articles/[id]/preview`                      | A · Reader-style private preview, return to editor, preview marker · Draft, scheduled/revision context if applicable, missing asset/unauthorized                                                                                                                   | 10 mapped · Original inventory and reference-board scope · 10 source reviews · [candidates](#edt-03) | M3 · DS-02/04/06/08 · ART-03, PUB-09                                                 |
| **EDT-04** Publish/update dialog (editor context)               | A · Validate selected draft/revision, visible metadata summary, explicit publish · Validation block, submitting/queued, committed success, uncertain/failure, stale conflict                                                                                       | 64 mapped · 64 requested conditional names present · 11 source reviews · [candidates](#edt-04)       | M3 · DS-02/04/06/08 · ART-04, ART-09                                                 |

## Batch C

| Original ID and surface                                  | Required roles, actions and states                                                                                                                                                  | Stitch coverage                                                                     | Handoff                                           |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------- |
| **PUB-02** `/articles`                                   | G · Title, search, topic/sort controls, cards, pagination · Populated, filtered, empty, no results, retry                                                                           | 26 mapped · 24 requested names present · 0 source reviews · [candidates](#pub-02)   | M3 · DS-03/04/06 · PUB-02, PUB-09                 |
| **PUB-03** `/search`                                     | G · Search field with query, results, filters, pagination · Initial query prompt, results, no matches, validation/error                                                             | 24 mapped · 24 requested names present · 0 source reviews · [candidates](#pub-03)   | M3 · DS-03/04/06 · PUB-02, PUB-09                 |
| **PUB-04** `/topics`                                     | G · Categories and tags, readable grouped lists · Populated, empty; no fake counts                                                                                                  | 16 mapped · 16 requested names present · 0 source reviews · [candidates](#pub-04)   | M3 · DS-03/04/06 · PUB-03                         |
| **PUB-05** `/categories/[slug]`, `/tags/[slug]`          | G · Shared taxonomy detail template, description, article results · Populated, empty, missing taxonomy; filter preserved                                                            | 40 mapped · 40 requested names present · 0 source reviews · [candidates](#pub-05)   | M3 · DS-03/04/06 · PUB-02, PUB-03, PUB-09         |
| **PUB-06** `/series`                                     | G · Series cards with summary and real published count if available · Populated, no published series                                                                                | 16 mapped · 16 requested names present · 0 source reviews · [candidates](#pub-06)   | M3 · DS-03/04/06 · PUB-03                         |
| **PUB-07** `/series/[slug]`                              | G · Series intro, ordered live articles, resume where available · Populated, empty, unavailable                                                                                     | 24 mapped · 24 requested names present · 0 source reviews · [candidates](#pub-07)   | M3 · DS-03/04/06 · PUB-03, PUB-06                 |
| **PUB-08** `/about`                                      | G · Publication purpose, genuine approved author details, article/contact links · Real author photo or no photo; no invented credentials                                            | 8 mapped · 8 requested names present · 0 source reviews · [candidates](#pub-08)     | M3 · DS-03/04/06 · PUB-08                         |
| **AUTH-03** `/verify-email`                              | G/R · Verification confirmation, resend guidance · Pending, verified, invalid/expired/used, neutral resend result                                                                   | 44 mapped · 44 requested names present · 11 source reviews · [candidates](#auth-03) | M2 · DS-02/04/06 · AUTH-01                        |
| **AUTH-04** `/forgot-password`                           | G · Email form, return to login · Validation, sending, neutral acknowledgment, rate limit                                                                                           | 24 mapped · 24 requested names present · 0 source reviews · [candidates](#auth-04)  | M2 · DS-02/04/06 · AUTH-04                        |
| **AUTH-05** `/reset-password`                            | G · New password and confirmation · Valid, invalid/expired/used, validation, reset success/session revoked                                                                          | 40 mapped · 40 requested names present · 3 source reviews · [candidates](#auth-05)  | M2 · DS-02/04/06 · AUTH-04                        |
| **AUTH-06** `/auth/link-account`                         | C/R · Explain Google association and secure proof · Link required, reauth, verified link success, denied/conflict/cancel                                                            | 40 mapped · 40 requested names present · 4 source reviews · [candidates](#auth-06)  | M2 · DS-02/04/06 · AUTH-02                        |
| **AUTH-07** Google callback outcome (contextual)         | G/C · Safe navigation or explicit retry/link · Cancelled, invalid callback, provider unavailable; never disclose tokens                                                             | 24 mapped · 24 requested names present · 0 source reviews · [candidates](#auth-07)  | M2 · DS-02/04/06 · AUTH-02, AUTH-03               |
| **SEC-03** `/studio/mfa/enroll`                          | C/A · Setup instructions, authenticator QR/manual secret, verify, recovery codes · Setup, verification failure, recovery-code acknowledgment; secrets visible only here             | 40 mapped · 40 requested names present · 2 source reviews · [candidates](#sec-03)   | M2 · DS-02/04/06 · AUTH-06, SET-03                |
| **SEC-04** Sensitive action reauth/recovery (contextual) | A/C · Confirm required proof, cancel safely · Expired proof, invalid/recovery, success resumes intended action; no MFA bypass                                                       | 48 mapped · 48 requested names present · 14 source reviews · [candidates](#sec-04)  | M2 · DS-02/04/06 · AUTH-06, SET-03                |
| **NWS-01** `/newsletter` + embedded subscription forms   | G · Value description, email, explicit consent, privacy link · Empty form, invalid, sending, neutral check-inbox result, failure                                                    | 32 mapped · 32 requested names present · 0 source reviews · [candidates](#nws-01)   | M5 · DS-02/04/06/08 · NWS-01                      |
| **NWS-02** `/newsletter/confirm`                         | G · Confirm subscription through token action · Ready, confirmed, expired/invalid/used, retry guidance                                                                              | 28 mapped · 28 requested names present · 0 source reviews · [candidates](#nws-02)   | M5 · DS-02/04/06/08 · NWS-01                      |
| **NWS-03** `/newsletter/unsubscribe`                     | G · Scoped unsubscribe, no sign-in requirement · Confirm, already unsubscribed, invalid, success                                                                                    | 24 mapped · 24 requested names present · 0 source reviews · [candidates](#nws-03)   | M5 · DS-02/04/06/08 · NWS-05                      |
| **SUP-01** `/support`                                    | G · Share, subscribe, recommend/appreciation, optional configured external contribution links · Nonfinancial only; with valid external link; no payment widget                      | 8 mapped · 8 requested names present · 0 source reviews · [candidates](#sup-01)     | M5/M8 · DS-03/04/06 · SUP-01, SUP-02              |
| **SUP-02** `/contact`                                    | G · Name optional, email, subject, message, inquiry/bug type · Validation, neutral acknowledgment, failure, rate/abuse challenge                                                    | 32 mapped · 32 requested names present · 0 source reviews · [candidates](#sup-02)   | M5/M8 · DS-03/04/06 · FDB-04, FDB-05, SUP-01      |
| **SUP-03** `/help`                                       | G · FAQ, article/support links · Accessible disclosure; honest approved content                                                                                                     | 8 mapped · 8 requested names present · 0 source reviews · [candidates](#sup-03)     | M5/M8 · DS-03/04/06 · PUB-08, FDB-05              |
| **SUP-04** `/privacy`, `/terms`, `/community-guidelines` | G · Shared legal reading template, effective date if approved, headings/links · Long/short content; owner-approved policy required before launch                                    | 20 mapped · 20 requested names present · 0 source reviews · [candidates](#sup-04)   | M5/M8 · DS-03/04/06 · PUB-08, FDB-05              |
| **SYS-01** Not found / unavailable                       | G/R/A · Shared reference · Truthful 404 with safe navigation; private content indistinguishable from missing publicly                                                               | 16 mapped · 16 requested names present · 0 source reviews · [candidates](#sys-01)   | M1–M8 · DS-04/06 · PUB-09, PUB-10                 |
| **SYS-02** Access/session restrictions                   | G/R/A/C · Shared reference · 401 session expired, safe sign-in return, 403 forbidden/verification/restriction, MFA challenge                                                        | 32 mapped · 32 requested names present · 0 source reviews · [candidates](#sys-02)   | M1–M8 · DS-04/06 · AUTH-03, AUTH-06, AUTH-07      |
| **SYS-03** Request/system failure                        | G/R/A · Shared reference · Inline 422 errors, 409 stale edit preserving local changes, 429 rate limit, 502/503 dependency failure, offline, retry, request reference if appropriate | 38 mapped · 36 requested names present · 0 source reviews · [candidates](#sys-03)   | M1–M8 · DS-04/06 · PUB-10, ART-02, AI-04, COM-05  |
| **SYS-04** Shared loading/empty/success                  | G/R/A · Shared reference · Skeletons, truthful empty/no results, completed confirmation and accessible announcements                                                                | 32 mapped · 32 requested names present · 0 source reviews · [candidates](#sys-04)   | M1–M8 · DS-04/06 · PUB-10, STD-01                 |
| **EML-01** Transactional email templates                 | G/R/A · Shared reference · Verification, recovery, security/account, reply/feedback notification; concise single action, expiry where relevant, no secrets in preview mockups       | 20 mapped · 20 requested names present · 4 source reviews · [candidates](#eml-01)   | M2/M5 · DS-02/04/06/08 · AUTH-01, AUTH-04, NOT-02 |
| **EML-02** Newsletter email templates                    | G/R · Shared reference · Confirmation and manual campaign, readable mobile content, unsubscribe and real sender identity                                                            | 12 mapped · 12 requested names present · 0 source reviews · [candidates](#eml-02)   | M5 · DS-02/04/06/08 · NWS-01, NWS-03, NWS-05      |

## Batch D

| Original ID and surface                                            | Required roles, actions and states                                                                                                                                                                                    | Stitch coverage                                                                     | Handoff                                                           |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| **COM-02** Own comment edit/delete, report (contextual)            | R/A · Edit/reply, delete confirm, report reason, status · Pending edit with prior approved text, rejected own edit, removed parent placeholder, duplicate report, restricted/rate limited                             | 114 mapped · 112 requested names present · 3 source reviews · [candidates](#com-02) | M4 · DS-02/04/06/07 · COM-03, COM-05, COM-06, COM-07              |
| **LIB-01** `/my-library`                                           | R · Default personal reading space, simple navigation to saved/liked/history; no KPI dashboard · Fresh library, populated, history disabled                                                                           | 34 mapped · 32 requested names present · 0 source reviews · [candidates](#lib-01)   | M4 · DS-02/04/06/07 · LIB-01, LIB-04, LIB-06                      |
| **LIB-03** `/my-library/liked`                                     | R · Liked rows, unlike · Empty, populated, inaccessible article                                                                                                                                                       | 40 mapped · 40 requested names present · 0 source reviews · [candidates](#lib-03)   | M4 · DS-02/04/06/07 · LIB-02                                      |
| **LIB-04** `/my-library/history`                                   | R · Opt-in, recent items, continue reading, individual delete, clear/disable · Off by default, opted in empty/populated, clear confirmation, disable separate from clear                                              | 94 mapped · 92 requested names present · 6 source reviews · [candidates](#lib-04)   | M4 · DS-02/04/06/07 · LIB-03, LIB-04                              |
| **LIB-05** `/my-library/discussions`                               | R · Own comments/replies, article context, status · Empty, pending, approved, rejected/removed, inaccessible article                                                                                                  | 68 mapped · 68 requested names present · 0 source reviews · [candidates](#lib-05)   | M4 · DS-02/04/06/07 · LIB-05, COM-02, COM-06                      |
| **LIB-06** `/my-library/suggestions`                               | R · Own suggestions, status, responses; new request · Empty, list, status/detail, article unavailable                                                                                                                 | 48 mapped · 48 requested names present · 0 source reviews · [candidates](#lib-06)   | M4 · DS-02/04/06/07 · FDB-01, FDB-02, LIB-05                      |
| **FDB-01** Suggestion composer/detail (contextual Library/article) | R · Type, title/body, optional article reference, private response history · Validation, sent, failure, status changes, decline/resolution                                                                            | 104 mapped · 104 requested names present · 0 source reviews · [candidates](#fdb-01) | M5 · DS-02/04/06/07 · FDB-01, FDB-02, FDB-05                      |
| **NTF-01** `/my-library/notifications`                             | R · Read/unread list, mark read/all, safe links · Empty, mixed read/unread, inaccessible target, retry                                                                                                                | 78 mapped · 76 requested names present · 0 source reviews · [candidates](#ntf-01)   | M5/M7 · DS-02/04/06/07 · LIB-05, NOT-01, NOT-04                   |
| **LIB-07** `/my-library/settings`                                  | R · Profile, display name, avatar/bio, account/security, privacy, notification/newsletter preferences · View/edit, saved/failure, provider-only password guidance, verification needed                                | 112 mapped · 112 requested names present · 0 source reviews · [candidates](#lib-07) | M2/M4 · DS-02/04/06/07 · AUTH-04, AUTH-05, LIB-06, NWS-05, NOT-02 |
| **LIB-08** Account security and deletion (settings panels)         | R · Change password/email with verification as supported, session list/revoke/all sign-out, delete account · Reauth, email change pending if enabled, confirmation, processing, completion; deletion revokes sessions | 138 mapped · 136 requested names present · 8 source reviews · [candidates](#lib-08) | M2/M4 · DS-02/04/06/07 · AUTH-03, AUTH-04, AUTH-05, AUTH-07       |

## Batch E

| Original ID and surface                                             | Required roles, actions and states                                                                                                                                              | Stitch coverage                                                                     | Handoff                                                      |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| **EDT-01** `/studio/articles`                                       | A · Search, status filters, sort, pagination, create/duplicate/edit/preview actions · Empty, drafts, published+draft changes, scheduled, archived, trash, no results            | 108 mapped · 108 requested names present · 0 source reviews · [candidates](#edt-01) | M3 · DS-02/04/06/08 · ART-01, ART-07, ART-08                 |
| **EDT-05** Schedule dialog (editor context)                         | A · Date/time, timezone, immutable revision, confirm, edit/cancel · Scheduled, future validation, ambiguous time, later draft differs, failed/retry/cancel                      | 132 mapped · 132 requested names present · 5 source reviews · [candidates](#edt-05) | M6 · DS-02/04/06/08 · ART-05                                 |
| **EDT-06** `/studio/articles/[id]/revisions`                        | A · Version list, protected live/scheduled labels, preview/compare/restore · Empty, protected, selected revision, restore confirmation and result                               | 92 mapped · 92 requested names present · 2 source reviews · [candidates](#edt-06)   | M6 · DS-02/04/06/08 · ART-06                                 |
| **EDT-07** Article lifecycle confirmations (list/editor)            | A · Unpublish, archive, trash, restore, permanent delete · Consequences explained, nonpublic restore, blocked dependency, recent reauth, purge pending/failure                  | 132 mapped · 132 requested names present · 8 source reviews · [candidates](#edt-07) | M6 · DS-02/04/06/08 · ART-07, ART-08                         |
| **EDT-08** `/studio/ideas`                                          | A · Lightweight private ideas list, notes, priority/status, convert to draft · Empty, create/edit/archive, accepted suggestion link, converted                                  | 100 mapped · 100 requested names present · 0 source reviews · [candidates](#edt-08) | M6 · DS-02/04/06/08 · ART-10, FDB-03                         |
| **EDT-09** Editor metadata and SEO (panel/drawer)                   | A · Slug, excerpt, category, tags, one series/order, feature/comments settings, metadata preview · Invalid/duplicate slug, redirect note, taxonomy unavailable, no cover        | 104 mapped · 104 requested names present · 0 source reviews · [candidates](#edt-09) | M6 · DS-02/04/06/08 · ART-01, ART-09, TAX-01, TAX-02, TAX-03 |
| **EDT-10** Contextual AI assistance (editor/ideas/newsletter)       | A · Task picker, selected text/context, generate, output preview, explicit insert/replace/reject · Generating, valid result, failed/quota, stale selection, confirm replacement | 128 mapped · 128 requested names present · 7 source reviews · [candidates](#edt-10) | M6 · DS-02/04/06/08 · AI-01, AI-02, AI-03, AI-04             |
| **TAX-01** `/studio/content/categories`                             | A · List, search, create/edit name/slug/description, association count · Empty, validation/duplicate, delete blocked by associations                                            | 88 mapped · 88 requested names present · 0 source reviews · [candidates](#tax-01)   | M3 · DS-02/04/05/06 · TAX-01                                 |
| **TAX-02** `/studio/content/tags`                                   | A · List, search, create/rename, association management · Empty, duplicate, blocked delete                                                                                      | 92 mapped · 92 requested names present · 0 source reviews · [candidates](#tax-02)   | M3 · DS-02/04/05/06 · TAX-02                                 |
| **TAX-03** `/studio/content/series`                                 | A · Series list, detail panel, edit and ordered memberships · Empty, create/edit, accessible reorder buttons, conflicts, remove association                                     | 136 mapped · 136 requested names present · 0 source reviews · [candidates](#tax-03) | M3 · DS-02/04/05/06 · TAX-03                                 |
| **MED-01** `/studio/media`                                          | A · Asset grid/list, search, upload, select, alt/caption, usage detail · Empty, processing/ready/failed, validation, referenced deletion blocked, deletion pending              | 132 mapped · 132 requested names present · 4 source reviews · [candidates](#med-01) | M3 · DS-02/04/06/08 · MED-01, MED-02                         |
| **MED-02** Media picker/upload/details (editor/settings contextual) | A · Reuse or upload image; preview, alt text/caption, select/remove · Private preview, invalid format/size, processing/failure, ready, retry                                    | 112 mapped · 112 requested names present · 0 source reviews · [candidates](#med-02) | M3 · DS-02/04/06/08 · MED-01, MED-02                         |

## Batch F

| Original ID and surface                                    | Required roles, actions and states                                                                                                                                                                          | Stitch coverage                                                                     | Handoff                                                 |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------- |
| **MOD-01** `/studio/community/readers`                     | A · Reader list/filter, contextual account details, suspension/restore/comment restriction/trust actions · Empty, active/restricted/suspended, confirm, conflict, failure                                   | 130 mapped · 124 requested names present · 0 source reviews · [candidates](#mod-01) | M7 · DS-02/04/06/07 · ADM-01, AUTH-07, COM-04           |
| **MOD-02** `/studio/community/discussions`                 | A · Pending/approved/rejected filters, article/thread context, approve/reject/remove/pin · First comment, pending material edit with old/new text, approved, removed, conflict                              | 136 mapped · 132 requested names present · 4 source reviews · [candidates](#mod-02) | M4/M7 · DS-02/04/06/07 · COM-02, COM-04, COM-06, ADM-02 |
| **MOD-03** `/studio/community/reports`                     | A · Report queue, target/context, private reporter, resolve/moderate · Empty, open/resolved, target unavailable, conflict                                                                                   | 80 mapped · 76 requested names present · 0 source reviews · [candidates](#mod-03)   | M4/M7 · DS-02/04/06/07 · COM-04, COM-05, ADM-02         |
| **MOD-04** `/studio/community/feedback`                    | A · Type/status filters, private detail, response, status transition, convert to idea · Empty, submitted, accepted/in progress/resolved/declined, stale status                                              | 130 mapped · 124 requested names present · 6 source reviews · [candidates](#mod-04) | M5/M7 · DS-02/04/06/07 · FDB-01, FDB-02, FDB-03, ADM-02 |
| **MOD-05** `/studio/community/contact`                     | A · Private contact inbox, read/detail/resolve per SDD; no support ticket system · Empty, unread/read, resolved, unavailable                                                                                | 80 mapped · 76 requested names present · 0 source reviews · [candidates](#mod-05)   | M5/M7 · DS-02/04/06/07 · FDB-04, FDB-05, ADM-02         |
| **NTF-02** Studio notifications (topbar panel)             | A · Moderation/report/feedback alerts, publishing/newsletter failure, safe destination · Empty, unread/read, failed job, target unavailable                                                                 | 80 mapped · 76 requested names present · 0 source reviews · [candidates](#ntf-02)   | M5/M7 · DS-02/04/06/07 · NOT-03, NOT-04                 |
| **CMP-01** `/studio/newsletter/subscribers`                | A · List, filter active/pending/unsubscribed/suppressed, real totals · Empty, mixed consent statuses, no results                                                                                            | 76 mapped · 72 requested names present · 0 source reviews · [candidates](#cmp-01)   | M5 · DS-02/04/06/08 · NWS-02, NWS-05                    |
| **CMP-02** `/studio/newsletter/campaigns`                  | A · Campaign list, create draft, status and delivery summary · Empty, draft, queued/sending, completed/partial failed/cancelled                                                                             | 70 mapped · 68 requested names present · 0 source reviews · [candidates](#cmp-02)   | M5 · DS-02/04/06/08 · NWS-03, NWS-04                    |
| **CMP-03** `/studio/newsletter/campaigns/[id]`             | A · Draft subject/content, source article or custom copy, preview, test, explicit dispatch; read-only after dispatch · Draft validation, preview, test accepted/failure, frozen dispatch, progress, results | 168 mapped · 160 requested names present · 3 source reviews · [candidates](#cmp-03) | M5 · DS-02/04/06/08 · NWS-03, NWS-04, AI-01             |
| **CMP-04** Campaign dispatch and cancellation (contextual) | A · Eligible audience/cutoff, confirm send, cancel unsent only, reconciliation detail · Confirm, queued, uncertain provider result, needs review, partial failure, cancel warning                           | 118 mapped · 112 requested names present · 5 source reviews · [candidates](#cmp-04) | M5 · DS-02/04/06/08 · NWS-03, NWS-04                    |
| **ANL-01** `/studio/analytics`                             | A · Range filter, article views/popular/topics/engagement, reader/subscriber growth, delivery results, accessible metric table · No data, actual zeros, populated, unavailable metric, retry                | 92 mapped · 88 requested names present · 0 source reviews · [candidates](#anl-01)   | M7 · DS-02/04/05/06 · ANA-01, ANA-02, ANA-03            |
| **SET-01** `/studio/settings`                              | A · Consolidated publication/author/brand, SEO, editorial/community, support, email/notification, AI limits · Configured/unconfigured, validation, unsaved changes, save failure; secrets never shown       | 112 mapped · 108 requested names present · 0 source reviews · [candidates](#set-01) | M7 · DS-02/04/05/06 · SET-01, SET-02, SUP-02            |
| **SET-02** `/studio/settings/security`                     | A · Owner profile/password, sessions, MFA/recovery management and sign-out · Reauth, revoke, regenerate recovery codes as supported, explicit confirmation                                                  | 146 mapped · 140 requested names present · 0 source reviews · [candidates](#set-02) | M2/M7 · DS-02/04/05/06 · SET-03, AUTH-06                |
| **SET-03** `/studio/settings/activity`                     | A · Administrative audit list, event/actor/time/filter, safe details · Empty, filtered, populated, redacted sensitive details                                                                               | 76 mapped · 72 requested names present · 0 source reviews · [candidates](#set-03)   | M7 · DS-02/04/05/06 · LOG-01                            |
| **SET-04** `/studio/settings/jobs`                         | A · Operational job list/details, due/claimed/succeeded/retry/failed status, authorized recovery actions · Empty, queued/running/retry, exhausted, unknown side effect review; no blind retry               | 126 mapped · 120 requested names present · 4 source reviews · [candidates](#set-04) | M7 · DS-02/04/05/06 · NOT-03, ART-05, NWS-04, SET-02    |

## Candidate frame IDs

Each group lists exact IDs. Remaining variants and named states are in the tracker under the same original ID. The tracker includes the canvas title, source resource ID, canvas instance ID and review status.

### DS-01

- Brand Foundations · DL `node_15280647140002101060` · DDk `node_17516096794085187790` · ML `node_10447082856654338547` · MDk `node_9710734600986049291`

### DS-02

- Controls & Forms · DL `node_733819193425569751` · DDk `node_11540939858541170108` · ML `node_3721459368788782948` · MDk `node_8261081312365749744`

### DS-03

- Editorial & Reading Components · DL `node_10726762127631561773` · DDk `node_17587502173591369542` · ML `node_6756119429965083052` · MDk `node_8538040124260719535`

### DS-04

- Navigation & Responsive Shells · DL `node_5088276949971523287` · DDk `node_11010214346469400246` · TL `node_14968685358186436809` · TDk `node_10784520353445190928` · ML `node_7554014142990472829` · MDk `node_10702419578574791726`

### DS-05

- Tables, Filters & Metrics · DL `node_4621908416768193969` · DDk `node_6195282389557611810` · ML `node_11848092403311437761` · MDk `node_7057335975589099739`

### DS-06

- Overlays & System Feedback · DL `node_6847456492831688268` · DDk `node_7535981517551770795` · ML `node_11877902801933455678` · MDk `node_11069620289889078711`

### DS-07

- Community, Library & Notifications · DL `node_7765001904570139216` · DDk `node_5343508588107157747` · ML `node_6975482075754683598` · MDk `node_14567614708657769517`

### DS-08

- Editor, Media & Publishing Patterns · DL `node_16127073409686971184` · DDk `node_16979607578508421584` · ML `node_9561853293948138921` · MDk `node_7691629566170303276`

### PUB-01

- Homepage · DL `node_13998680456616849111` · DDk `node_8846940669004875` · ML `node_2197440509043499086` · MDk `node_8503989372803237126`
- Homepage Empty · DL `node_7954790955633465919` · DDk `node_14826519921154122902` · ML `node_1735799455553672217` · MDk `node_11266351668228432282`

### ART-01

- Article Reading · DL `node_7002865464013341671` · DDk `node_8012745549229805840` · ML `node_1558101273016551130` · MDk `node_5575599736735628569`
- Article Reading No Cover · DL `node_4493837556864010021` · DDk `node_11352289770472220188` · ML `node_17493212122050278714` · MDk `node_2386770381689751128`

### ART-02

Context on ART-01, with AUTH-01 and LIB-02 for the sign-in return and saved destination.

- Article Utilities & Interactions · DL `node_1699847765767145383` · DDk `node_1167676409665813306` · ML `node_2191180462084201759` · MDk `node_17370450117547662338`

### COM-01

Article context under ART-01. Pair with COM-02 and MOD-02 for public, author-private and moderator views.

- Discussion Guest · DL `node_17003184239934264069` · DDk `node_15858312187360834895` · ML `node_2236639281182976125` · MDk `node_9793726333733546868`
- Discussion Reader · DL `node_8670915049612418770` · DDk `node_15102820103521572727` · ML `node_8899798503701332730` · MDk `node_13620923727367050462`
- Discussion Pending Moderation · DL `node_3445589405990090172` · DDk `node_1746556875477351939` · ML `node_9037508952504613195` · MDk `node_17906714868033269704`
- Discussion Empty · DL `node_16359357073941067692` · DDk `node_11638139892526430526` · ML `node_13550119303987764719` · MDk `node_1662416199416190378`
- Discussion States & Moderation Storyboard · DL `node_1405323433678840691` · DDk `node_345175946414712858`

### AUTH-01

- Sign In — Normal · DL `node_1647034157654701830` · DDk `node_2511811511725296284` · ML `node_7335482937674501420` · MDk `node_13879095051664466982`
- Sign In — Validation · DL `node_8051882234639077049` · DDk `node_4353373170604681345` · ML `node_11678344788756483225` · MDk `node_17057832624261521322`
- Sign In — Invalid Credentials · DL `node_2574317182834473558` · DDk `node_2703134111041847674` · ML `node_2160332110774567144` · MDk `node_7449649345280321461`
- Sign In — Loading · DL `node_5548926127466343986` · DDk `node_2703134111041851301` · ML `node_17789598623727193980` · MDk `node_13580010429847028420`

### AUTH-02

- Sign Up — Normal · DL `node_1253795189283988366` · DDk `node_6659865516988038693` · ML `node_4940014264792144202` · MDk `node_5334509831728689390`
- Sign Up — Validation · DL `node_2628495456818811697` · DDk `node_2484984215234737463` · ML `node_17884197230545880461` · MDk `node_8664745479512452746`
- Sign Up — Failure · DL `node_688705101721853110` · DDk `node_12902129419408925342` · ML `node_1680079146319888704` · MDk `node_3932024238313081651`
- Sign Up — Loading · DL `node_15410029422379902099` · DDk `node_10863977394033790557` · ML `node_16053182248968369773` · MDk `node_5323630980035325734`
- Sign Up — Success · DL `node_11725363271788092700` · DDk `node_15733609802199367714` · ML `node_7729226582502324029` · MDk `node_11646155297694121313`

### SEC-01

- Studio Sign In — Normal · DL `node_8026749660606499383` · DDk `node_2943517006307566408` · ML `node_12456252023461638500` · MDk `node_12933196967606678961`
- Studio Sign In — Validation · DL `node_1707204284539899772` · DDk `node_16333747196230119641` · ML `node_2943517006307567772` · MDk `node_3327169535859192542`
- Studio Sign In — Invalid Credentials · DL `node_4652788694395125278` · DDk `node_11755063620814313022` · ML `node_4623680439830806030` · MDk `node_254653121941052372`
- Studio Sign In — Loading · DL `node_15413615599316018161` · DDk `node_8745848171809080993` · ML `node_8825400206089059664` · MDk `node_15922311607628849787`
- Studio Sign In Contextual States · DL `node_13546052643465694886` · DDk `node_15800926335712811644`

### SEC-02

Routine sign-in challenge follows SEC-01. Use SEC-03 for enrollment and SEC-04 for sensitive-action proof. Routine recovery has its own gap.

- MFA Verification — Validation · DL `node_6980473944363392952` · DDk `node_6787453324438718836` · ML `node_7270790474921183757` · MDk `node_14415033515298315414`
- MFA Verification — Invalid Code · DL `node_8258461535067152546` · DDk `node_11194085620360686831` · ML `node_11866680383565706326` · MDk `node_4195142963414261843`
- MFA Verification — Loading · DL `node_9748279649600603000` · DDk `node_3987200864643073404` · ML `node_13348575049848460982` · MDk `node_13342538861215305054`
- MFA Contextual States · DL `node_13623120570987364620` · DDk `node_8848611330794483206`

### LIB-02

- Saved Articles · DL `node_9292564689515972167` · DDk `node_16730286062127726821` · ML `node_9032669082281791086` · MDk `node_18075158044119623305`
- Saved Articles Empty · DL `node_9550016681255508605` · DDk `node_4081791246799304599` · ML `node_6498663576367256798` · MDk `node_2594854035605694366`
- States & Recovery · DL `node_16350767024086372169` · DDk `node_16247971123897311280`

### STD-01

- Studio Overview · DL `node_3957086321119630536` · DDk `node_15943290262218278809` · ML `node_7069859023242721611` · MDk `node_12958032708341007244`
- Studio Overview Empty · DL `node_15445998145605339867` · DDk `node_6216135203596712875` · ML `node_2974002871069960812` · MDk `node_12820562002786416045`
- Studio States & Recovery · DL `node_13378900730292782400` · DDk `node_13225688967309897448`

### EDT-02

Canvas prefixes EDT-02 and EDT-03 denote the new and edit routes of this original entry.

- New Article Empty · DL `node_16959710404400130029` · DDk `node_8521980552612117483` · ML `node_3437119615430395988` · MDk `node_13526921824335613370`
- New Article Writing · DL `node_15639526177446757770` · DDk `node_6144198491400864591` · ML `node_3437119615430395124` · MDk `node_14782185941309946417`
- New Article Settings · DL `node_8730562599603404656` · DDk `node_13886126363004960245` · ML `node_17304883170493513431` · MDk `node_11629373229581089166`
- New Article AI Assistant · DL `node_8298911705433091693` · DDk `node_12642998917283048962` · ML `node_8874364517480590344` · MDk `node_17145344884031029630`
- New Article Contextual States · DL `node_16422391209389970524` · DDk `node_16354859503476027754`
- Edit Draft · DL `node_13438329943595377076` · DDk `node_3277957848604843652` · ML `node_4878844123627206313` · MDk `node_4156928502409659660`
- Edit Published Article · DL `node_1952588577044241055` · DDk `node_7052595772441456875` · ML `node_9248065858048389687` · MDk `node_6855114988179738666`
- Unpublished Changes · DL `node_1767515231498482639` · DDk `node_9362996062168872144` · ML `node_6361523377334268051` · MDk `node_11197733987012603185`
- Edit Scheduled Article · DL `node_3182149567997418217` · DDk `node_2537400704334100782` · ML `node_18214107018911901454` · MDk `node_3959564540093953517`
- Article Editing Contextual States · DL `node_4121100767297838269` · DDk `node_3924377830290597680`

### EDT-03

Canvas prefix EDT-04 denotes private preview. Use the editor's private snapshot and authorization checks.

- Draft Preview · DL `node_18408018242499206370` · DDk `node_16414741482853976060` · ML `node_11154958078483798694` · MDk `node_1631806842735404689`
- Unpublished Changes Preview · DL `node_16630542348933019581` · DDk `node_1251345201446819115` · ML `node_13649334810156319189` · MDk `node_11088968469297817093`
- Article Preview Contextual States · DL `node_15901678455243527888` · DDk `node_1303786789868980123`

### EDT-04

Use canvas prefix EDT-04.PUB. The unsuffixed canvas EDT-04 is private preview. The +64 conditional requests already have frames.

- Publish Draft Confirmation · ML `node_13564737713499902724` · DDk `node_18237223963208032977` · DL `node_4657138570557693423` · MDk `node_17286444286542122964`
- Publish Update Confirmation · DL `node_11572625805542813760` · DDk `node_16344326172963964231` · ML `node_13382241607300024621` · MDk `node_504177800243299566`
- Publication Validation Block · DL `node_1030244570473187594` · DDk `node_10488329711575275804` · ML `node_16278699493964564910` · MDk `node_16977972005386455950`
- Queued · DL `node_12301569725489731576` · DDk `node_12280364578434217928` · ML `node_17306951837066273713` · MDk `node_10134288576195749613`
- Committed Live Update · DL `node_16145328439340748508` · DDk `node_10038581631382692427` · ML `node_17663630918770400174` · MDk `node_9367142050313271756`
- Publish Failure Live Update · DL `node_8614800003504532974` · DDk `node_9462460523031932166` · ML `node_12996525852154545415` · MDk `node_16731296883155664468`
- Uncertain Outcome · DL `node_17887422921129317751` · DDk `node_5106636900523498834` · ML `node_9768536267442492834` · MDk `node_14943635629871109170`

### PUB-02

- Populated · DL `node_7660108680760752317` · DDk `node_12223742711077663473` · ML `node_4563712308197886229` · MDk `node_7880156743403179558`
- Populated Tablet · TL `node_14987285764716739268` · TDk `node_8832075061289911550`

### PUB-03

- Initial Query · DL `node_6477274534435809236` · DDk `node_13147719278287835467` · ML `node_15980201642892234682` · MDk `node_11656367664325244829`
- Search Results · DL `node_586025762164780457` · DDk `node_1017680215212534749` · ML `node_6573750986712455932` · MDk `node_15668705713656219418`

### PUB-04

- Populated · DL `node_18354008591111878061` · DDk `node_5500559586053979839` · ML `node_18051659112566690970` · MDk `node_17391333815581415958`

### PUB-05

- Category Populated · DL `node_10199212822789171762` · DDk `node_4131908220438478099` · ML `node_8106155787241584938` · MDk `node_1767070102526516145`
- Tag Populated · DL `node_3738110108030657594` · DDk `node_15029312037906626779` · ML `node_10199212822789170735` · MDk `node_12911872544552576947`

### PUB-06

- Populated · DL `node_13261480440746174758` · DDk `node_17542505256899395544` · ML `node_12822155502860994489` · MDk `node_11873733245844377287`

### PUB-07

- Populated · DL `node_17738268613166521746` · DDk `node_17241180266953477386` · ML `node_16507070292937731037` · MDk `node_8859110561496397192`

### PUB-08

- Approved Portrait · DL `node_8972529851371839019` · DDk `node_3145746487605442937` · ML `node_17559747757750531521` · MDk `node_11715617496088102512`
- No Portrait · DL `node_14007830438352343919` · DDk `node_16055774934175720219` · ML `node_2097927726620106768` · MDk `node_15111144599450637511`

### AUTH-03

Use M2A decision log for password proof. Older Ready to Verify and Verifying frames are outdated. Any new Batch G candidate is tracked separately.

- Pending Verification · DL `node_15197140221230429151` · DDk `node_1012858997620061541` · ML `node_2751147668323701874` · MDk `node_11890162094861166670`
- Verified · DL `node_6729029714782443810` · DDk `node_14540631317959681163` · ML `node_8070677962751249873` · MDk `node_1252979115670898378`

### AUTH-04

- Normal · DL `node_6172686203603572435` · DDk `node_4066679162426971001` · ML `node_15697374843503725021` · MDk `node_14673535800044287812`

### AUTH-05

- Valid Link and Form · DL `node_9156135029524841136` · DDk `node_17973305242100032427` · ML `node_15447880530046659228` · MDk `node_15133199758427923585`

### AUTH-06

- Link Required · DL `node_5092772118338934018` · DDk `node_12701396522638296072` · ML `node_2018382925786376639` · MDk `node_7862290450606204429`
- Ownership Proof and Reauth · DL `node_11142644712748128294` · DDk `node_6374678040879516860` · ML `node_6023173159394867475` · MDk `node_4478267289070119363`
- Explicit Link Confirmation · DL `node_8898696828998318313` · DDk `node_16368189533209645631` · ML `node_15779227615582908` · MDk `node_18196080321860772013`

### AUTH-07

- Provider Unavailable · DL `node_14726372187770513568` · DDk `node_7208900861013196248` · ML `node_16329090413641118384` · MDk `node_13224772575459228313`
- Successful Safe Return · DL `node_13577311480955293088` · DDk `node_5747235698920026266` · ML `node_3190434023252406540` · MDk `node_8421013000317265577`

### SEC-03

- Setup QR and Manual Key · DL `node_7437262052693247416` · DDk `node_1678847713065833347` · ML `node_5101185292669434461` · MDk `node_17974425998176378114`
- Initial Code Entry · DL `node_13695598086353548382` · DDk `node_4952466905012421348` · ML `node_1467293854856010287` · MDk `node_3382808113971657354`
- Recovery Codes Shown Once · DL `node_3382808113971654733` · DDk `node_9607259615488707542` · ML `node_16957265831770999042` · MDk `node_4409833235474052847`

### SEC-04

Candidate selection remains open. The existing proof-entry layout depicts authenticator code alone and offers a recovery-code alternative. For current sensitive-action proof, cross-reference the password-plus-TOTP decision in the [decision log](../technical/DECISION_LOG.md) and the sequence in [SB-F06](BATCH_G_HANDOFF.md#sec-02--sec-03--sec-04). Use DS-02 and DS-06 for the shared form and feedback patterns.

### NWS-01

- Newsletter Empty Form · DL `node_16518333691330942101` · DDk `node_7746923268974239577` · ML `node_878664119018515681` · MDk `node_4245702204500269567`

### NWS-02

- Ready to Confirm · DL `node_14552584296976453722` · DDk `node_4292371003191615850` · ML `node_6039517888802937431` · MDk `node_16056899263455112654`

### NWS-03

- Ready to Unsubscribe · DL `node_11140792720233474259` · DDk `node_7858194742488468217` · ML `node_6560821966307860185` · MDk `node_5252818347791993278`

### SUP-01

- Nonfinancial Support · DL `node_16224717894976172974` · DDk `node_16983209836606618778` · ML `node_15973489802364866353` · MDk `node_18138990029780358551`

### SUP-02

- Normal Inquiry · DL `node_3449936789475203406` · DDk `node_9634319885305911133` · ML `node_16843206086258967795` · MDk `node_3608388510044308100`

### SUP-03

- FAQ Collapsed · DL `node_15082662197116307750` · DDk `node_17374586711711188064` · ML `node_3393162201832794350` · MDk `node_1363658994614983360`

### SUP-04

- Privacy Policy · DL `node_14216829425568911704` · DDk `node_7305383955561337019` · ML `node_14949530199983991805` · MDk `node_16337071563069020266`
- Terms of Use · DL `node_11881837949505567238` · DDk `node_7316276297072146208` · ML `node_4640067115352939759` · MDk `node_12155236151165645985`
- Community Guidelines · DL `node_7807723583141396364` · DDk `node_11618015389715889701` · ML `node_8096766527868667232` · MDk `node_4640067115352936604`

### SYS-01

- Public Not Found · DL `node_16170306711461655927` · DDk `node_14531702439939827401` · ML `node_14562780409882731220` · MDk `node_3608388510044307842`

### SYS-02

- Guest Authentication Required · DL `node_12422741680439692507` · DDk `node_2160282455949477662` · ML `node_12297013582811835353` · MDk `node_12256342279870779927`

### SYS-03

- 422 Inline Validation · DL `node_8770389583822242896` · DDk `node_14718252053478406450` · ML `node_16809359300948585432` · MDk `node_6477719852018632134`
- 409 Stale Edit Conflict Tablet · TL `node_11114467429379788469` · TDk `node_5850989262207961810`

### SYS-04

- Initial Loading Skeleton · DL `node_78370533165259735` · DDk `node_1209737803436784976` · ML `node_11242477544972102533` · MDk `node_9768700734925289820`

### EML-01

Verification email copy requires alignment with AUTH-03. Keep credentials out of mail. Other templates retain their own IDs and triggers.

- Password Recovery · DL `node_1968910816867986779` · DDk `node_12798541246444306963` · ML `node_13909616226758680502` · MDk `node_9760336338202744074`
- Security Account Notice · DL `node_16170306711461657929` · DDk `node_2375129921441432096` · ML `node_13056492460649008318` · MDk `node_13039766115671637190`
- Reply Notification · DL `node_7732244876827866841` · DDk `node_2587358048023804343` · ML `node_17117485531460372272` · MDk `node_13860685673157763652`
- Feedback Response Notification · DL `node_12083290129201553404` · DDk `node_18345231927809638151` · ML `node_8229018930470002998` · MDk `node_4283450788822505671`

### EML-02

- Subscription Confirmation Email · DL `node_17062612162025091011` · DDk `node_13860685673157766412` · ML `node_451732804533592021` · MDk `node_11134653520105369176`
- Manual Campaign Article Based · DL `node_9768700734925289947` · DDk `node_13294890226693917347` · ML `node_9711753265701042612` · MDk `node_9425150351057449856`
- Manual Campaign Custom Content · DL `node_1808821647249251885` · DDk `node_12308697133169999929` · ML `node_17232958105501928689` · MDk `node_13106591827622713183`

### COM-02

Article and own Library context. Shared discussion components from DS-07, with MOD-02 for approval.

- Own Comment Action Menu · DDk `node_10824622606486763218` · ML `node_2752035418518297166` · DL `node_17807297845536311282` · MDk `node_6426930698681271895`
- Discussion Editing & Report Dialogs — Adaptation · TL `node_14280808454389476244` · TDk `node_4938518091009480719`

### LIB-01

- Fresh Library · DL `node_8695167227031447017` · ML `node_17191302809443937820` · DDk `node_15614427717601433016` · MDk `node_3365603577782423632`
- Populated Library · MDk `node_7022758897710556166` · DL `node_16284156918460789374` · DDk `node_9755809246240452647` · ML `node_18104222475619420864`
- Tablet Navigation — Adaptation · TL `node_4471169447645455036` · TDk `node_11989439446655104701`

### LIB-03

- Populated · MDk `node_16572366325662767008` · DL `node_15692353467103873073` · DDk `node_15729596067517675208` · ML `node_4243515577815710834`

### LIB-04

- Default Off No History · ML `node_2124697627045953509` · DL `node_15931461965895467109` · DDk `node_1587273266913363771` · MDk `node_9681542598538921031`
- Clear All Confirmation · ML `node_15419697997755232926` · DL `node_14965950249243093335` · DDk `node_4794400459586061034` · MDk `node_15066825326524037147`
- Disable Recording Confirmation · DL `node_7384104088752277382` · DDk `node_9011745024443410476` · ML `node_4061985965443287448` · MDk `node_11174987824537362215`
- Enabled Populated · DL `node_16249719272482064199` · DDk `node_6715388994300862437` · ML `node_9785644920560157628` · MDk `node_1587273266913364451`
- Reading History Clear & Disable — Adaptation · TL `node_14818210892370150521` · TDk `node_5941860635303121418`

### LIB-05

- Empty · DL `node_9085744155688810643` · ML `node_310477642655152964` · DDk `node_12340059522868330177` · MDk `node_9493126849696019072`

### LIB-06

- Populated Mixed Status · DL `node_13184198285949925985` · DDk `node_8778972165683258636` · ML `node_13182491801211953018` · MDk `node_11765706270756412582`
- Submitted Detail · DL `node_13037546626953010474` · DDk `node_6938637664479999512` · ML `node_14780871903993110390` · MDk `node_11438487488317735367`

### FDB-01

- New Suggestion From Library · DL `node_4932983704569534492` · DDk `node_15204939854953502232` · ML `node_4583501404876271435` · MDk `node_8060997793668456644`
- Article Linked Suggestion · DL `node_4621432110752812000` · DDk `node_15769019900264395713` · ML `node_1239162267770064557` · MDk `node_4053617227457084704`
- Detail Submitted · DL `node_17155375833622402311` · DDk `node_863615646722447182` · MDk `node_2103482430222404429` · ML `node_10884938261731005869`

### NTF-01

- Mixed Read and Unread · DL `node_4526486683743763208` · DDk `node_8243268574299176039` · ML `node_3002192695778380361` · MDk `node_6962669242590973051`
- Reader Notification List — Adaptation · TL `node_12421871466804323491` · TDk `node_1485373836033257810`

### LIB-07

- Settings Overview · ML `node_17861579784920062176` · DL `node_17986839897249827206` · DDk `node_16007103035847772998` · MDk `node_13520922941939144399`

### LIB-08

The server owns proof, revocation and deletion state. Separate accepted processing from confirmed completion.

- Active Sessions List · DL `node_14627700756561364475` · DDk `node_11643667163360141237` · ML `node_11157621685064857101` · MDk `node_10826591976491684589`
- Delete Account Confirmation · DL `node_4247715630166629676` · DDk `node_14698563916275490594` · ML `node_11294592788161886821` · MDk `node_14682649246516711153`
- Account Settings, Security & Deletion — Adaptation · TL `node_13790706300909962478` · TDk `node_7383471277380984227`

### EDT-01

- Fresh Empty · DL `node_13570979145989832631` · ML `node_5902669952378920388` · DDk `node_8528058184657003564` · MDk `node_17744007071835285099`

### EDT-05

Context under EDT-02. The selected revision is immutable. Timezone, stale schedule and retry depend on server state.

- Schedule Form · DL `node_5621434530236249199` · DDk `node_1233058197314749178` · ML `node_13469270726286233675` · MDk `node_206120557859978649`
- Schedule Confirmed · DL `node_11658273604550627622` · DDk `node_16292365594516600705` · ML `node_8614096435148447033` · MDk `node_2886324925942762923`

### EDT-06

- Populated History · DL `node_13665218353380303422` · DDk `node_12890437029363780957` · ML `node_7677014943686948610` · MDk `node_5558957856470035362`
- Private Revision Preview · DL `node_2530307536806111677` · DDk `node_8580002119307801895` · ML `node_13984994612638189659` · MDk `node_6561722915738466866`
- Compare Draft And Revision · DL `node_7623255784767508874` · DDk `node_14212422099104772791` · ML `node_1334747171439260758` · MDk `node_11883605662063055901`

### EDT-07

- Unpublish Confirmation · DDk `node_6597337169180261064` · ML `node_1499155854042647691` · DL `node_16101959264410218962` · MDk `node_6326715960570398534`
- Archive Published Confirmation · DL `node_13451498569296635933` · DDk `node_16720909468960524481` · ML `node_10806733007501965023` · MDk `node_13198582807619170605`
- Trash Published Confirmation · DL `node_13415428210701804685` · DDk `node_14234840415592023182` · ML `node_3142108505363684205` · MDk `node_4313985545206540462`
- Restore Trashed Confirmation · DL `node_2982076319401499046` · DDk `node_3869041434436423181` · ML `node_5390330052522513063` · MDk `node_14212422099104772139`
- Permanent Delete Confirmation · DL `node_14607948945321402057` · DDk `node_11557045289517441385` · ML `node_17426119696463567017` · MDk `node_13488085489267190660`

### EDT-08

- Fresh Empty · DL `node_11697274198798804852` · DDk `node_12355751695666763952` · ML `node_2758917944658238999` · MDk `node_1604162263458100875`

### EDT-09

- Default Metadata Panel · DL `node_10246915554917862808` · DDk `node_8864728396592906787` · ML `node_4471386263341575463` · MDk `node_4038275673787862968`
- SEO Metadata Preview · DL `node_4516890890674236961` · DDk `node_6596699761045553929` · ML `node_13581180546594317232` · MDk `node_1608196459161198314`
- Mobile Settings Sheet · DL `node_16060831704693922241` · ML `node_2871586983065078685` · DDk `node_5783891451176870858` · MDk `node_175455300835024970`

### EDT-10

Use editor, Ideas and newsletter contexts. Preview and explicitly accept before an insertion. Never auto-publish.

- Task Picker · DL `node_11583449228178927074` · ML `node_17256719225994316163` · DDk `node_6679873854593164818` · MDk `node_9637984685490940489`

### TAX-01

- Empty · DL `node_5547705445900940306` · DDk `node_7891496899189518519` · ML `node_8213533165617895655` · MDk `node_14314171930425033387`

### TAX-02

- Empty · DL `node_9754612392019984022` · DDk `node_6724746454994354123` · ML `node_4315726476313150596` · MDk `node_13665218353380304642`

### TAX-03

- Populated List · DL `node_17494805675489882502` · DDk `node_13933534227093679827` · ML `node_1703149229710675945` · MDk `node_15311238737726078865`
- Edit Details · DL `node_7863997699451827223` · DDk `node_3760124560082222488` · ML `node_2102693615248230466` · MDk `node_13797891099410217667`
- Ordered Membership · DL `node_9581500786949660143` · DDk `node_5651065876008874837` · ML `node_11318296292765886511` · MDk `node_4862669356195298128`
- Reorder With Keyboard · DL `node_18015085990816996614` · DDk `node_6449675389083651003` · ML `node_5906706090115400127` · MDk `node_17675901164299388741`

### MED-01

- Populated Grid · DL `node_1380354261833176642` · DDk `node_5393173833024714010` · ML `node_14826561201187294909` · MDk `node_15014881098475245230`
- Populated List · DL `node_3321354884774296238` · DDk `node_15057492705812008754` · ML `node_2069462490601449731` · MDk `node_4309154672656954100`
- Asset Details · DL `node_9222802027496067713` · DDk `node_12650641197079199915` · ML `node_8716769093915835294` · MDk `node_16535438313372859431`
- Private Preview · DL `node_453717084207287676` · DDk `node_16436190936582136917` · ML `node_12600285491385866154` · MDk `node_14848433163509905424`

### MED-02

Context under EDT-02 and SET-01. Keep draft asset URLs private.

- Picker Existing Assets · DL `node_1560207856044388991` · DDk `node_7917105520167013937` · ML `node_8614825347007800145` · MDk `node_13308997468225747896`
- Upload Tab Or Action · DL `node_4148146404764345901` · DDk `node_17489721938904275061` · ML `node_6972555771898968849` · MDk `node_7166654047347038413`
- Settings Image Context · DL `node_5558290370668212591` · DDk `node_17716173608023470892` · ML `node_4242661670514518795` · MDk `node_2682211067351842153`

### MOD-01

- Populated Reader List · DL `node_11967608638056522509` · DDk `node_11147491075677003241` · ML `node_9580665123256966798` · MDk `node_10266775390902267055` · TL `node_2451481663927341001` · TDk `node_7369611414921586779`
- Reader Detail Active · DL `node_15176782152660074347` · DDk `node_15749020649203753873` · ML `node_4127178492325198775` · MDk `node_1296280855159698049` · TL `node_1384065563506844657` · TDk `node_11807039290996064009`
- Restrict Comments Confirmation · TL `node_3263886162660576180` · TDk `node_7121406180502314224`

### MOD-02

- Pending Queue · DL `node_14872951297888046966` · DDk `node_2244778425839337069` · ML `node_292733936026028174` · MDk `node_10096850785080558913` · TL `node_10334182559032877144` · TDk `node_16072253144723943086`
- Pending Material Edit · DL `node_1842479398560687052` · DDk `node_13158539245542713617` · ML `node_528648170219659997` · MDk `node_10644386868710139875` · TL `node_17868269623635656919` · TDk `node_13125615944032868106`
- Removed Parent · DL `node_12489752312308295278` · DDk `node_12841933844942018238` · ML `node_383821019539036074` · MDk `node_5145553787822023233`

### MOD-03

- Open Queue · DL `node_11531935613250990394` · DDk `node_7949427220845423558` · ML `node_5385767014234023038` · MDk `node_13158539245542711349` · TL `node_7410191384904420744` · TDk `node_9816960498821159582`
- Report Detail · DL `node_3575180730041658835` · DDk `node_10072616212656692786` · ML `node_6545907587611506399` · MDk `node_11418398453487059927` · TDk `node_9377279042313535473` · TL `node_2078497433316865490`

### MOD-04

- Populated List · DL `node_4382615909931000368` · DDk `node_15937960636059830642` · ML `node_8657568533689560461` · MDk `node_4792725862492724321` · TL `node_12940484991757102901` · TDk `node_16675943989763317034`
- Response Composer · DL `node_2507126754145710805` · DDk `node_17885278286422020885` · ML `node_1102778727193582410` · MDk `node_9098528301316232134` · TL `node_6964321350424175836` · TDk `node_10240675123980047161`
- Convert To Idea Confirmation · TL `node_14626409276951813047` · TDk `node_9507400513851010841`

### MOD-05

- Mixed Inbox · DL `node_7833961792257887363` · DDk `node_341354053130399769` · ML `node_6342368492363186890` · MDk `node_6101712017717349047` · TL `node_16417540932140969778` · TDk `node_2872565525479774787`
- General Inquiry Detail · DL `node_673193632014854295` · DDk `node_9845554647223807725` · ML `node_7019198766273912921` · MDk `node_172829468087065296` · TL `node_11083363919211352191` · TDk `node_1032487946084662173`
- Bug Report Detail · DL `node_7194563168221185739` · DDk `node_6690827541384833919` · ML `node_12966730682059522900` · MDk `node_6001154473783985831`

### NTF-02

Context in the DS-04 Studio topbar. Link to authorized destinations. Mark read only updates notification state.

- Mixed Read Unread · DL `node_7557803900317005800` · DDk `node_14991832148719093081` · ML `node_12733681792461036127` · MDk `node_2607952726886833749` · TL `node_16764269348016136293` · TDk `node_12112236614870012501`
- Notification Detail Navigation · DL `node_6447064457912905987` · DDk `node_4962662737620771` · ML `node_17584244804910017863` · MDk `node_5424146700647207613` · TDk `node_10162056196408934922` · TL `node_8408954182675586750`

### CMP-01

- Mixed Consent Statuses · DL `node_211162132216238568` · DDk `node_7843372985227052397` · ML `node_14112309010268330196` · MDk `node_14831673080139985733` · TL `node_15533513313571780405` · TDk `node_17080083423051737747`
- Active Consent Detail · DL `node_708972347227685891` · DDk `node_2666061387359771261` · ML `node_16129005224009320691` · MDk `node_9451649509044897673` · TDk `node_1205779840902262982` · TL `node_846404807722927259`

### CMP-02

- Mixed Campaign List · DL `node_17214120449415901811` · DDk `node_12372838230348560756` · ML `node_6597330569342540004` · MDk `node_12187006668067643283` · TL `node_11786041876585037868` · TDk `node_17040707600653492606`

### CMP-03

- New Empty Draft · DDk `node_12489752312308295205` · DL `node_10839075094767499120` · ML `node_992032398354014088` · MDk `node_583277909401538179`
- Article Source Picker · DDk `node_15998232573161058287` · ML `node_11189014474281197862` · MDk `node_15698765514168436241` · DL `node_2840102002478107800`
- Custom Copy Draft · DL `node_13038248558862500237` · ML `node_1765372722366876134` · MDk `node_2627257834979427473` · DDk `node_17217004155467435416` · TL `node_15927379488386698718` · TDk `node_7963214113656424797`
- Email Preview Desktop Width · DL `node_16697327543605970394` · DDk `node_6614438337956307316` · ML `node_3682633093486775496` · MDk `node_5889068344627281777` · TL `node_6064916312185211504` · TDk `node_4691928493699857647`
- Email Preview Mobile Width · DL `node_5058597773278351980` · ML `node_7460008151418706058` · MDk `node_3398149017291024999` · DDk `node_7716800151766201544`
- Test Recipient Entry · DL `node_15957335718522693296` · DDk `node_4105761496119977403` · MDk `node_13771298143639912400` · ML `node_13776942579268765001`
- Frozen Queued Campaign · DL `node_5073342593382701075` · DDk `node_16830449776927437961` · ML `node_11317910807248172208` · MDk `node_11953992320134234383`
- Completed Results · DL `node_17270099630610133667` · DDk `node_17141514289787978276` · ML `node_10607930172657294293` · MDk `node_11992695496977206987` · TDk `node_5029107915858181064` · TL `node_14024524716786869115`
- Delivery Details · DL `node_3796545710838452358` · DDk `node_8930756761562321805` · ML `node_4342315740814883940` · MDk `node_1360666719306677726`
- Partial Failed Results · TL `node_10453799872473703552` · TDk `node_11724973553582927596`

### CMP-04

Context under CMP-03. Freeze eligible content and audience cutoff. Recheck consent. Cancel unsent deliveries and reconcile unknown outcomes.

- Dispatch Confirmation · MDk `node_7758822629095094239` · DL `node_3945831913935075039` · DDk `node_7994341388924365566` · ML `node_15856138834417419434` · TL `node_15122549608445383577` · TDk `node_9492186924415022928`
- Cancel Confirmation · DL `node_17146372472002802466` · DDk `node_16975470453246710590` · ML `node_1495079401470982215` · MDk `node_3166599665961068327` · TDk `node_12902650289969763002` · TL `node_10656145611675325307`
- Needs Review · TL `node_9051050480208056021` · TDk `node_3793541481238902854`

### ANL-01

- Fresh No Data · DL `node_8250423530324920270` · DDk `node_15148679440720060282` · ML `node_18177940831695886787` · MDk `node_9416520040516451102`
- Populated Overview · MDk `node_2133350631032120233` · DL `node_13306604351362467311` · ML `node_2370274921940018635` · DDk `node_5905016896933482378` · TDk `node_8722572652570253502` · TL `node_13722790617805905366`
- Accessible Data Table · DDk `node_14760642968179178955` · ML `node_15684532514739902215` · MDk `node_9515051867771391254` · DL `node_12477204187155588111` · TDk `node_1074957434645674821` · TL `node_10607174093385962506`

### SET-01

- Settings Overview Configured · DDk `node_13653596717814122552` · MDk `node_6766472323488253800` · DL `node_10640824113016612859` · ML `node_13007475158154086845` · TL `node_15761299476878360734` · TDk `node_4269553372646636866`
- Publication Identity · DDk `node_16932037220569527592` · ML `node_13865361533651742096` · DL `node_9606047260253467679` · MDk `node_11276429140240027046`
- Brand Assets · DL `node_9612211890137818494` · DDk `node_7164534831012250528` · ML `node_13656434449136689010` · MDk `node_1788243267058047069`
- Public Author Profile · DL `node_17638638983403669542` · DDk `node_16292890819474446119` · ML `node_2042326991153516259` · MDk `node_1338449789944452103`
- Default SEO · DL `node_13266224595681942602` · DDk `node_3080199306559843587` · ML `node_16216775808440757974` · MDk `node_724786873447767004`
- Editorial Defaults · DL `node_12044070167554389924` · DDk `node_9678564839282165173` · MDk `node_4120428914891703016` · ML `node_18152491370902664059`
- Community Preferences · DL `node_10161057041302168819` · DDk `node_11708826436023860867` · ML `node_5472599990017456220` · MDk `node_13680121366141542719`
- Public Page Content · DL `node_17990142725084181252` · MDk `node_8848780878899605702` · DDk `node_14508717057043848907` · ML `node_17817040838674346249`
- Support Links Configured · DL `node_2044716479692000955` · ML `node_8260652175756704192` · MDk `node_5732839716389794034` · DDk `node_11980136913557166427`
- Email Configuration Status · DL `node_6378738015391178957` · DDk `node_8247068828665357279` · ML `node_14611108512370988457` · MDk `node_3203229624773469657`
- Notification Defaults · DDk `node_16736937610896409250` · ML `node_14413403647291114463` · MDk `node_17619553963282158872` · DL `node_9630788193936254452`
- AI Limits Configured · DDk `node_3199203717069248328` · MDk `node_5180804445663734056` · DL `node_14002706858459309596` · ML `node_5281598239391845210`
- Stale Version Conflict · TDk `node_233822989110197055` · TL `node_13363585028319096990`

### SET-02

- Security Overview · MDk `node_3902804947227921445` · DDk `node_14116373850550700822` · ML `node_5869993378529092201` · DL `node_16987385519751140417` · TDk `node_12902650289969762546` · TL `node_16268131561623385036`
- Owner Profile Edit · DL `node_9764533568932715322` · DDk `node_17615085110173224193` · ML `node_4430715606052440957` · MDk `node_9044009545050920964`
- Password Change Form · ML `node_11642969790420682245` · DL `node_4152176118172151474` · MDk `node_13564080324963002806` · DDk `node_9111958405352473653`
- Session List · DL `node_1280100167851371679` · DDk `node_5697524133961368911` · MDk `node_12199351854817924631` · ML `node_7281232027660908847`
- Recovery Code Regeneration Confirmation · DL `node_3006223210939074595` · DDk `node_15882298186166508762` · ML `node_3858145256216166124` · MDk `node_13538088014971119904`
- MFA Reenrollment Handoff · ML `node_7423509897015752278` · MDk `node_8931323265612412042` · DL `node_2967413165063536388` · DDk `node_4048265247600441520`
- Sensitive Action Reauthentication · TL `node_17568166969471325410` · TDk `node_10122912011803899858`
- New Recovery Codes Once · TL `node_15329077266381057615` · TDk `node_2331572614353937884`

### SET-03

- Populated Activity · DL `node_3925339931660974701` · ML `node_14727175927841351316` · MDk `node_10559995350054201651` · DDk `node_15616601354645667492` · TDk `node_4571497430798745386` · TL `node_10453799872473702693`
- Redacted Detail · DL `node_15518637410801759955` · DDk `node_4242542028968792884` · ML `node_16862739344245330505` · MDk `node_4413244790838468352` · TL `node_17728057523261093005` · TDk `node_6147627990666303166`

### SET-04

Use safe metadata and retry only eligible jobs with known outcomes. Unknown external outcomes require reconciliation.

- Mixed Job List · DL `node_4416818426142182671` · DDk `node_17993356835244104303` · ML `node_17553984347559215767` · MDk `node_8702868125003839824` · TL `node_6454694753742711310` · TDk `node_2425037043363441509`
- Job Detail Safe · DL `node_13145533879507412415` · DDk `node_10274674489517240906` · ML `node_10686456096749407273` · MDk `node_1212272269433890412`
- Reconciliation Review · DL `node_15329077266381054437` · DDk `node_12733681792461036319` · ML `node_17925522564245978184` · MDk `node_6140954497062422764`
- Retry Eligible Confirmation · TL `node_9470119854303687855` · TDk `node_3717658852919780660`
- Unknown Delivery Detail · TL `node_2425461744267367956` · TDk `node_8928375786563587229`

## Supplemental references

The tracker contains 23 dedicated storyboard sets and 10 Batch E tablet sets. Original inventory mappings, storyboard parent sequences and the four named supplemental publish/update combinations per state remain independently traceable.
