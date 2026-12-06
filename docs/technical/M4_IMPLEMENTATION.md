# M4 reader community

M4 started from the approved `1316cfa47beeea594b3c5c9a2dd5dbaadc3e324f` dev baseline. The reviewed implementation is in [`dafcc5c`](https://github.com/abhishek-kr01/Blogsy/commit/dafcc5cf1cbeee44072edfbdfcd596e2b9849eaf).

## Reader and moderation journeys

- Published articles expose guest-readable discussions and reaction totals. Signed-in readers can save, like, post, reply, edit, delete and report. The article's saved publishing settings control new discussion posts. Full MFA author posts receive author attribution.
- My Library contains private saved articles, likes, reading history, discussions and the community notification inbox. History is off by default. It starts only after a real visible-page scroll. Clearing all or one entry increments the generation. Disabling tracking preserves existing history.
- Studio Community contains discussions, reports and comment permissions. Pending first posts stay private until approved. Approval establishes reader trust transactionally without publishing other pending posts. Material reader edits retain the old public text until approved. Thread placeholders contain no identity or text from the removed parent. Moderators can resolve reports and revoke trust or commenting permission.
- Approved comment and opted-in reply notices appear in the private inbox. Unavailable targets use generic copy. Suggestion workflows, optional community email and the broader notification center remain M5 work. Full account suspension controls remain with reader administration.

## Persistence and privacy

The existing Express authentication, CSRF, rate-limit and MongoDB transaction utilities protect writes. A transaction checks current reader or MFA owner authority and locks relevant live article and account records. Compound unique indexes guard bookmarks, reactions, reports and notification deduplication. Public reading rules are shared with M3. Public discussions emit approved text and required placeholders, and private routes use no-store. History and notifications enforce 180-day and 90-day expiry respectively before TTL cleanup.

The existing account deletion job removes community records in bounded batches. Approved text is retained under Deleted reader attribution, while identifying fields and pending content are scrubbed. The job remains resumable until the final identity deletion. Existing release obligations for future feature cleanup, restore-safe deletion and backup handling still apply.

The UI follows the approved ART-02, COM-01/02, LIB-01–05, LIB-07, NTF-01 and MOD-01–03 specifications and reuses the existing design primitives. The unrelated Batch G files were preserved.

The public API exposes approved comments and replies under `/api/v1/articles/:id/comments` and `/api/v1/comments/:id/replies`. The private `/api/v1/me` routes provide library lists, personal article and comment state, bookmarks, history, consent preferences and the notification inbox. Studio moderation routes live under `/api/v1/admin/comments`, `/api/v1/admin/reports` and `/api/v1/admin/readers`. Reader comment writes are limited to 12 per ten minutes per account. Reports are limited to 10 per ten minutes per account. Both also enforce a network limit.

## Verification

- 56 unit tests, 53 integration tests on an isolated MongoDB replica set, and 32 Chromium Playwright tests passed. The final browser run used no retries.
- MongoDB coverage includes concurrent duplicate writes and first posts, private history generation and notification opt-out, inaccessible withdrawn articles, unpublished edits, moderator and recipient ownership, removed-parent placeholders and resumable account deletion.
- Chromium exercised a reader saving and liking an article, the keyboard-operated history consent switch, a private first post, MFA owner approval, the public result, and removal from the library. The approved-reader discussion passed the automated axe scan and the 390-pixel reflow check.
- Strict TypeScript, ESLint, tracked and M4 file formatting, production build and the dependency audit passed. The npm audit reported zero vulnerabilities.

Live-provider checks, Render sizing, bandwidth and latency measurements, manual assistive-technology verification and physical device checks remain open.

## Final review

Approving an edit to an already-public comment now preserves revoked commenter trust. First publication of a pending comment still establishes trust. The regression checks also verify that the Studio owner cannot read reader history.

The final review confirmed the PRD and SDD acceptance criteria for reader journeys, community privacy, first-comment trust, moderation, reporting and concurrency. After the correction, 109 local unit and integration tests passed, along with formatting, ESLint, strict TypeScript and the production build. Hosted Foundation CI passed all gates with 56 unit, 53 isolated MongoDB replica-set integration and 32 Chromium tests. GitHub recorded zero deployments for the implementation push. M4 is complete on `dev`. [Passing hosted run](https://github.com/abhishek-kr01/Blogsy/actions/runs/47547599691)
