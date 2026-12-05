# M3A private editorial foundation

M3A starts from `c66c1424911a0ee068405379fd32779b7982206d` on `dev`. Review and hosted Foundation CI passed. [Implementation commit](https://github.com/abhishek-kr01/Blogsy/commit/086ddfd7d9d1e770018d8b6f08f57cde136e3c13) · [Hosted Foundation CI](https://github.com/abhishek-kr01/Blogsy/actions/runs/47506095537)

## Storage and API

The owner can start, list, search, sort, edit and duplicate private drafts. `articles` carries the server-assigned owner, independent working document and draft version, lifecycle, revision sequence, and reserved slots for live and schedule state. M3A does not write a live pointer or live taxonomy. Slug reservations are acquired in the same transaction as draft creation or update. Generated slugs carry the article ID as a unique suffix. Draft-only reservations can be released when changed. Public alias and canonical promotion belong to M3C.

`articleRevisions` stores immutable full content snapshots with a unique article and revision-number key. Explicit saves checkpoint material changes using a canonical fingerprint. Autosave persists the working draft. Identical draft updates keep the accepted version. Each material save increments it with compare-and-set. Checkpoints serialize against the article row. Bounded transactional retention keeps the latest 50 ordinary unprotected checkpoints, plus live, scheduled and explicitly retained revisions. Future operational references must be marked before they can race pruning. M6 will add history and restoration workflows.

Categories and tags have independently unique normalized names and slugs. Series has a unique slug and an ordering version. An article may select one category, up to 20 distinct tags and one series. Inactive entries cannot be newly selected. Existing references can be removed or retained. Draft writes and checkpoints lock the referenced taxonomy documents transactionally. Deletion checks working drafts, live summary fields and immutable snapshots. M3C must create the live membership collection and implement transactional live ordering against the series order version.

Idempotent MongoDB index creation runs through the existing environment-guarded migration path. Management queries use paged results and stable sorting. A bounded metadata DTO omits article bodies in the list. Private responses use no-store. All 18 operations use the owner MFA boundary. Mutations reuse same-origin CSRF, allowlisted Zod inputs and the standard error envelope. [OpenAPI contract](m3a-editorial.openapi.json)

## Editor and rendering

The Studio editor uses Tiptap 3.35.1 with its MIT-licensed React integration, core, ProseMirror workspace, StarterKit and TableKit. StarterKit supplies editing primitives including links and underline. The project adds a small callout node. Next.js initializes the editor after hydration and scopes the editor route and styles to Studio. Metadata appears in the desktop settings panel and a mobile sheet. Media slots remain unavailable.

The server accepts schema version 1 and validates the document before producing HTML. Supported blocks include paragraphs, headings 2–4, lists, quotations, code, tables, callouts and dividers. Inline marks include bold, italic, underline, strike, code and links. The renderer emits only allowlisted elements and attributes, escapes all text and link values, assigns deterministic unique heading anchors and calculates reading time at 220 words per minute. Links accept HTTP(S), mailto, same-site paths and fragments. Limits are 512 KiB editor JSON, 1 MiB rendered HTML, a 640 KiB API body, depth 16, 10,000 nodes, 300,000 text characters, and rectangular tables up to 30 rows by 12 columns. Images, external embeds and raw HTML are outside version 1.

Autosave debounces for about two seconds and serializes requests in one tab. New local changes stay in memory while a save is in flight. The editor uses the confirmed version for subsequent writes and checks server state after ambiguous failures. A stale version retains the local draft and offers copy or an explicit discard and reload. The editor warns before leaving with unsaved work. A browser unload can still discard uncommitted changes.

## Studio and Stitch references

Real routes include `/studio/articles`, `/studio/articles/new`, `/studio/articles/[id]/edit`, and the categories, tags and series pages under `/studio/content`. Each requires a full owner session. The overview uses persisted article and draft counts. Public discovery and preview remain unavailable. The earlier disconnected design specimens remain development-only.

Reviewed 17 selected HTML exports from the existing Stitch project. The project lists the draft edit frame under EDT-03, while the original screen inventory groups new and edit routes under EDT-02. Retained the inventory route mapping. Original Stitch screenshots and exact remote-asset comparison remain unverified.

| Stitch frame                                                                | Node                        |
| --------------------------------------------------------------------------- | --------------------------- |
| STD-01 — Studio Overview Empty — Desktop — Light                            | `node_15445998145605339867` |
| EDT-01 — Article Management — Desktop — Light — Fresh Empty                 | `node_13570979145989832631` |
| EDT-01 — Article Management — Desktop — Light — Populated All Articles      | `node_13488933316016225717` |
| EDT-02 — New Article Writing — Desktop — Light                              | `node_15639526177446757770` |
| EDT-03 — Edit Draft — Desktop — Light                                       | `node_13438329943595377076` |
| EDT-09 — Editor Metadata And SEO — Desktop — Light — Default Metadata Panel | `node_10246915554917862808` |
| TAX-01 — Categories — Desktop — Light — Empty                               | `node_5547705445900940306`  |
| TAX-02 — Tags — Desktop — Light — Empty                                     | `node_9754612392019984022`  |
| TAX-03 — Series — Desktop — Dark — Empty                                    | `node_12420667185045839892` |
| DS-03 — Editorial & Reading Components — Desktop — Light                    | `node_10726762127631561773` |
| DS-05 — Tables, Filters & Metrics — Desktop — Light                         | `node_4621908416768193969`  |
| DS-06 — Overlays & System Feedback — Desktop — Light                        | `node_6847456492831688268`  |
| DS-08 — Editor, Media & Publishing Patterns — Desktop — Light               | `node_16127073409686971184` |
| EDT-02 — New Article Writing — Mobile — Dark                                | `node_14782185941309946417` |
| EDT-02 — New Article Contextual States — Desktop — Light                    | `node_16422391209389970524` |
| EDT-03 — Article Editing Contextual States — Desktop — Light                | `node_4121100767297838269`  |
| EDT-09 — Editor Metadata And SEO — Mobile — Dark — Default Metadata Panel   | `node_4038275673787862968`  |

## Verification and handoff

Final review resolved two P2 issues. A failed explicit checkpoint can now be retried as a checkpoint after the working draft has been accepted. The validation renderer accepts allowlisted inline formatting on soft line breaks. The review also aligned slug normalization with lost-response reconciliation, kept leave warnings during uncertain saves, and keyed draft editor state by article ID.

The local regression suite passed 51 unit, 37 integration and 32 Chromium tests. The five new integration cases ran against an isolated MongoDB replica set and covered privileged access, CSRF, oversized documents, competing drafts and slugs, checkpoint retention, and taxonomy deletion races. The Chromium journey covers taxonomy management and association, formatted content and code, explicit checkpoints, autosave, stale tabs, recovery after a committed response is lost, duplication and denied public access. Two new axe scans cover the live editor and taxonomy management. Formatting, ESLint, strict TypeScript, production build and npm audit passed.

The isolated production smoke verified startup, readiness and liveness, MFA and secure cookies, private draft creation and route headers, denied public draft and preview requests, editor bundle isolation from the public article list, and graceful shutdown. Local synthetic accounts and databases were used throughout.

A focused Chromium rerun verified that the live table editor reflows at 390 and 768 pixels, that the table autosaves, and that Escape dismisses the mobile settings sheet. The desktop light editor and mobile dark sheet screenshots are local artifacts under `.pw-browsers/m3a-evidence/`.

Publishing, live URL resolution, public reading and discovery remain M3C. M3B should add authenticated R2 media and asset references, safe derivative processing, and an MFA-authorized no-store reader-style preview using the stored render artifacts. M6 owns advanced editorial lifecycle and revision UI. Live providers, manual assistive-technology checks, and actual Safari and mobile-device verification remain open.

TRD code highlighting and copy controls apply to the upcoming reader-style rendering surfaces. M3A provides editable code blocks and escaped render artifacts. Media captions remain part of the media workflow.

## Milestone acceptance

The final review covered all 18 API operations and six private editorial routes. The browser journey verified an explicit save while autosave was pending, a failed checkpoint and its retry, and the separate stale-tab and lost-response paths. Replica-set tests verified publication and schedule pointer protection alongside explicitly retained operational revisions. No material acceptance blockers remain.

The hosted run passed clean installation, Gitleaks, dependency audit, formatting, ESLint, strict TypeScript, unit tests, real isolated replica-set integration, production build and Chromium Playwright. The local suite includes 27 axe scans, with two focused on M3A. The production smoke ran against local fixtures. Hosted verification and M3A closure leave live provider, manual accessibility and device checks open.
