# M7 administration and analytics

M7 is complete on `dev` from the approved baseline `c756acc8ce9ae59bc71f113103454703bc8e7e2e`. [Reviewed implementation](https://github.com/abhishek-kr01/Blogsy/commit/94d1e91c6d2e71da668ac8fd91c18c2052a12334)

## Studio workflows

- Overview shows the current publication and audience counts, recent administrative activity, outstanding work and links to the relevant Studio tools.
- Reader management searches display-name prefixes or exact email addresses and paginates current accounts. Suspension and restoration require a fresh password and MFA proof. Both invalidate old sessions, and the existing comment restrictions and trust controls remain available. Reader detail includes moderation counts and excludes private reading history.
- Publication settings use version-checked writes and explicit public fields. These cover identity, public author copy, a referenced brand image in private R2, editorial and SEO defaults, public pages and external support. Optional community email still requires reader consent. The Studio AI limit can lower the environment cap. Provider credentials stay in the environment.
- Activity and job lists use allowlisted fields and safe error summaries. Job retry requires fresh administrator proof and the last observed job version. Eligible operations are current scheduled publication, guarded reader deletion and idempotent media cleanup. Delivery reconciliation processes existing recorded and verified provider events. Uncertain mail is never blindly resent.

## Analytics definitions

- Article views are recorded after two seconds of continuous visible browser time. The same-origin endpoint rate-limits requests, rejects common bot signatures, and verifies live article eligibility in the counter transaction. It deduplicates per article across fixed 30-minute windows using an HMAC of the window, a coarse IPv4 or IPv6 prefix and a bounded browser user agent. Dedupe records contain the digest and expiry and are eligible for TTL cleanup after 30 to 60 minutes. Views are approximate page visits and shared networks can suppress distinct visits. Analytics does not use browser tracking storage, reading history, or per-reader records.
- View totals retain anonymous aggregate history when an article is withdrawn. Popularity considers only currently live articles and attributes views to current categories and tags. Likes, bookmarks and approved comments count current qualifying records on live articles added or approved during the UTC period.
- Growth records the first verification, verified-account deletion, newsletter confirmation and cessation of active consent from successful domain transitions in the same transaction. Analytics does not backfill prior growth or views. Current active audience totals come from live account and subscription state. Delivery totals use the latest durable outcomes for campaigns dispatched inside the selected interval. Unknown, accepted and delivered are distinct outcomes.

## Design references

Reused Studio navigation, forms, dialogs, feedback and typography from STD-01, MOD-01, ANL-01 and SET-01 through SET-04. The analytics daily table follows the accessible table pattern. [Batch G canonical design index](../design/BATCH_G_DESIGN_INDEX.md)

## Remaining release checks

The project status consolidates outstanding live provider, privacy, performance, accessibility and recovery checks. [Outstanding release verification](../PROJECT_STATUS.md#outstanding-release-verification)

## Focused review

The review confirmed the approved M7 workflows, including analytics definitions, reader privacy, suspension and restoration, saved settings, Studio MFA, redacted activity and job controls, and provider-event reconciliation. Campaign finalization and receipt processing now serialize status decisions. This prevents overlapping worker and Studio reconciliation from leaving the campaign in a stale partial-failure state. The same signed-event regression checks concurrent reconciliation and verifies that it causes no resend.

## Verification

- 57 unit and 64 MongoDB replica-set integration tests passed. The checks include concurrent duplicate views, bot and cross-origin filtering, live-only rankings and engagement, subscriber and verified-account transitions, newsletter outcomes, session revocation, settings validation, audit redaction and safe job controls.
- All 34 Chromium regression tests passed. M7 checks include the visible article-view request, the analytics table and settings at 390 px, automated accessibility scans, reader search, and focus return from job reconciliation. The existing responsive and theme checks also passed.
- Production build, strict TypeScript, ESLint and formatting passed. The integration suite passed on its isolated rerun after the existing startup process test timed out during concurrent browser verification. All 64 integration tests passed again after the reconciliation fix, and hosted Foundation CI passed all gates on the reviewed commit. [Hosted Foundation CI](https://github.com/abhishek-kr01/Blogsy/actions/runs/47576579063)
