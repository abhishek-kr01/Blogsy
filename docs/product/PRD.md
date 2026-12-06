# Blogsy V2 — Product Requirements Document (PRD)

| Document control | Details |
|---|---|
| Product | Blogsy |
| Product release | V2.0 |
| Document version | 1.0 |
| Date | 2 December 2026 |
| Status | Proposed baseline — ready for owner review |
| Product owner | Single publication owner |
| Basis | Approved Product Discovery Rounds 1 and 2 and repository strategy |
| Next document | Technical Requirements Document (TRD), following technical discovery |

## 1. Executive summary

Blogsy V2 transforms the existing basic blogging application into a premium, independent personal publication for knowledge sharing and meaningful reader engagement. The owner is the sole author and publisher. Visitors can read all published articles for free; registered readers can save content, participate in discussions, suggest topics, and manage their personal reading experience. Blogsy Studio provides the owner with a complete yet approachable publishing and audience management workspace.

V2 is a substantial upgrade in the existing repository, developed on `dev` while V1 remains on `main`. V2 begins with fresh application data. The public AI chatbot, contextual article Q&A, and associated retrieval infrastructure are explicitly reserved for V3. The existing admin-only AI writing capability is retained and improved in V2.

**Product principle:** Simple by design. Premium by experience. Professional by engineering.

## 2. Problem and opportunity

The existing V1 product provides article browsing, basic administration, publishing, comment moderation and AI content generation. It lacks a complete editorial lifecycle, personalized reader features, meaningful community workflows and a functional audience-growth experience. V2 addresses those gaps without turning Blogsy into a multi-author platform, a social network or a website builder.

The opportunity is to build an actively maintained publication that readers trust, enjoy returning to, and can engage with naturally, while allowing a single owner to manage it efficiently.

## 3. Goals, non-goals and success measures

### 3.1 Goals

- G1 — Deliver a modern, premium, accessible and distraction-free reading experience.
- G2 — Give the owner complete control of the editorial lifecycle and publication identity.
- G3 — Enable useful reader participation and private personalization without mandatory registration for reading.
- G4 — Build an audience through newsletters, meaningful feedback and optional author support.
- G5 — Establish secure, reliable, maintainable foundations without unnecessary technical or product complexity.
- G6 — Replace V1 safely only after V2 is verified, retaining Git history and keeping V1 data recoverable.

### 3.2 Non-goals

V2 is not a commercial multi-tenant CMS, open author platform, social network, learning-management system, payment platform, or public AI assistant. No paywalls, reader-created articles, additional publishing roles, direct messaging, followers, independent forums, complex marketing automation, public AI chatbot, RAG, embeddings, vector search, or AI chat history are included. Native mobile applications and advanced analytics are outside the V2 scope.

### 3.3 Success measures

| Measure | Definition / validation |
|---|---|
| Reading accessibility | Every published article is available without login; private/unpublished content is inaccessible publicly. |
| Editorial completion | Owner can create, autosave, preview, schedule, publish, revise, archive, restore and manage an article. |
| Reader activation | Track registrations and aggregate engagement (likes, saves, approved discussions); no invented adoption targets. |
| Audience growth | Track confirmed newsletter subscribers, net subscriber growth and campaign delivery outcomes. |
| Community quality | Track pending moderation, reports and suggestion resolution; owner can complete each workflow. |
| Usability | Core journeys work on mobile and desktop, with keyboard access and clear feedback. |
| Release quality | All mandatory acceptance checks pass; no unresolved critical or high-severity security defects or release-blocking functional defects. |

Baseline audience metrics start at zero. Numeric growth targets will be established only after real usage data is available. Performance budgets are proposed in section 12 and confirmed in technical discovery.

## 4. Audience and user roles

| User | Needs | Permissions |
|---|---|---|
| Guest | Find, read and share articles without friction; subscribe or contact the author. | Public pages, search, public discussions, newsletter, contact, support. |
| Registered reader (`READER`) | Save and revisit content, ask questions, contribute feedback, control personal data. | Guest capabilities plus own interactions, library, suggestions, notifications and settings. |
| Administrator (`ADMIN`) | Write and publish, maintain the publication, moderate and understand the audience. | Reader capabilities plus all editorial, moderation and administrative functions. |

Guest is an unauthenticated state, not a persisted role. Public registration can never grant administrator permissions. There is one owner/author in V2; no invitation or editor-role system. Authorization must be enforced server-side, including ownership of reader-specific resources.

## 5. Product structure and navigation

One cohesive product, three experiences, one shared design system.

| Area | Primary navigation / destinations |
|---|---|
| Public website | Home, Articles, Topics (categories and tags), Series, About; search, theme and sign-in controls. Footer/contextual links: Newsletter, Support, Contact, Help, Privacy, Terms, Community Guidelines. |
| My Library | Saved articles, Liked articles, Reading history, My discussions, My suggestions, Notifications, Account settings. |
| Blogsy Studio | Overview, Publishing, Content organization, Media, Community, Newsletter, Analytics, Settings. |

Use tabs, filters, contextual actions and settings subsections rather than a separate top-level menu item for every capability. Authentication, errors, confirmation screens and legal content are shared or contextual. Exact routes and responsive navigation are design/technical deliverables.

## 6. Functional requirements

All requirements below are in V2 unless explicitly marked conditional. Requirement identifiers are stable for design, implementation and testing. “Required” means part of the V2 release; “Conditional” means only included when the owner supplies the needed configuration or service. Implementation can be phased without silently dropping approved scope.

### 6.1 Public publication and reading

| ID | Requirement | Acceptance criteria |
|---|---|---|
| PUB-01 | Homepage | Show real featured/latest content, topics and newsletter entry point; show popular content only when meaningful data exists; meaningful empty state on a fresh publication. |
| PUB-02 | Article discovery | Browse, search, filter and sort published articles with pagination; preserve useful filters and handle no results; no private content leakage. |
| PUB-03 | Topics and series | Browse categories and tags; series landing and detail display ordered published articles only. |
| PUB-04 | Article reading | Display title, optional subtitle/cover, author, publication/update dates, reading time, formatted content, topic and series links. |
| PUB-05 | Reading aids | Reading progress, heading-based table of contents when useful, code syntax highlighting/copy, images with captions, tables, quotes, links, and responsive layouts. |
| PUB-06 | Related content | Show relevant published articles and appropriate previous/next series navigation; hide irrelevant or empty sections. |
| PUB-07 | Sharing | Copy canonical link and offer functional sharing actions; public preview metadata represents the article. |
| PUB-08 | Public information | About, newsletter, support, contact, help/FAQ, privacy, terms and community guidelines contain real, owner-approved information. |
| PUB-09 | Public visibility | Direct URLs, search, RSS, sitemap, social metadata and related-content APIs must not reveal drafts, scheduled-before-due, archived or trashed content. |
| PUB-10 | Errors | Proper unavailable/not-found and retry states; no perpetual loading or broken placeholder actions. |

### 6.2 Accounts and access

| ID | Requirement | Acceptance criteria |
|---|---|---|
| AUTH-01 | Email/password registration | Create a reader account, validate inputs, prevent duplicate identities, verify email ownership, and communicate verification status clearly. |
| AUTH-02 | Google sign-in | Reader can sign in with Google; account association must require verified identity and prevent account takeover or duplicate accounts. No public admin provisioning. |
| AUTH-03 | Sign-in and sessions | Secure login/logout, expiration and revocation; reader can manage active sessions and sign out everywhere. |
| AUTH-04 | Recovery and password management | Expiring, single-use recovery links; safe password changes; responses avoid unnecessary account enumeration. Google-only accounts receive appropriate password-management guidance. |
| AUTH-05 | Profiles and account settings | Edit display name, avatar and optional bio; email/account changes require appropriate verification; expose relevant security and privacy controls. |
| AUTH-06 | Admin and role access | Bootstrap the owner through a controlled procedure; restrict Studio and admin APIs; readers cannot elevate privileges or access other readers' private data. |
| AUTH-07 | Account restriction/deletion | Owner can suspend/restore a reader or restrict commenting; restrictions enforced on subsequent protected actions. Readers can request/delete own accounts through an explicit confirmation flow and approved retention policy. |

Verified identity is required for community participation. Account linking, session design, password hashing, token lifetimes and email change implementation are specified in the TRD.

### 6.3 My Library and reader engagement

| ID | Requirement | Acceptance criteria |
|---|---|---|
| LIB-01 | Saved articles | Save/unsave a published article; list saved articles privately; duplicate requests do not create duplicate entries. |
| LIB-02 | Article likes | Like/unlike and see own liked articles; aggregate counts reflect valid reactions and cannot be inflated by duplicate writes. |
| LIB-03 | Private history | Track signed-in reading activity where enabled; clear all, delete individual entries and disable future tracking; never expose to other readers or routine admin views. |
| LIB-04 | Continue reading | Offer a simple return-to-article action from history where available, without complex personalization. |
| LIB-05 | Personal activity | List own comments/replies, suggestions and their statuses, and notifications; links open the corresponding accessible item. |
| LIB-06 | Personal settings | Manage profile, security, privacy and newsletter/notification preferences. |
| LIB-07 | Guest-to-reader transition | Interaction prompts invite sign-in without blocking reading; after sign-in, return to the relevant article or intended action when safe. |

Reading-history default and precise retention are to be finalized before launch; the proposed default is off until the reader enables it. Disabling history stops future collection; clearing history is a separate explicit action.

### 6.4 Discussions and moderation

| ID | Requirement | Acceptance criteria |
|---|---|---|
| COM-01 | Article discussions | Verified readers can post comments and threaded replies on articles with comments enabled; guests see only public approved content. |
| COM-02 | First-time moderation | First eligible comment requires admin approval. After approval, the reader becomes trusted for direct commenting unless restricted or trust revoked. Pending/rejected content is not publicly visible. |
| COM-03 | Comment controls | Readers edit/delete their own comments, react/unreact, report content and sort available discussions; author identity is visibly distinguished. |
| COM-04 | Admin moderation | Owner reviews pending, approved, rejected and reported comments; approve, reject, remove, pin/unpin, restrict commenters and record decisions. |
| COM-05 | Abuse handling | Validate input, apply anti-spam and rate limits; do not allow duplicate reports/reactions to distort results; report identities remain private. |
| COM-06 | Thread integrity | Deletion/removal preserves readable reply structure when necessary; inaccessible parents must not leak their content. |
| COM-07 | Notifications | Notify appropriate readers of visible replies and author responses according to preferences; no notifications exposing unapproved content to unrelated readers. |

Proposed simple defaults: one top-level comment plus a single visible reply level (deeper conversations can remain in that thread); material edits to previously moderated comments may require review again. Exact trust-revocation, edited-comment moderation and deletion rules must be documented before implementation. No standalone forums or direct messaging.

### 6.5 Suggestions, feedback and application support

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FDB-01 | Structured suggestions | Signed-in readers submit article requests, corrections, content improvements, feature requests, bug reports or general feedback, optionally linked to an article. |
| FDB-02 | Status and responses | Reader sees own submissions, status and author responses. Admin can filter, review, respond, update status and resolve items. |
| FDB-03 | Editorial connection | Accepted article requests can be converted to private ideas/drafts without exposing private feedback. |
| FDB-04 | Guest contact | Public contact form allows general inquiries and accessible bug-report contact; validates content, limits abuse and gives a clear submission result. |
| FDB-05 | Help and privacy | Provide FAQs and support guidance; submissions remain private to sender and authorized owner; no public voting or ticketing system. |

Proposed status transitions: `Submitted → Under review → Accepted → In progress → Completed/Resolved`; `Under review → Declined` is a terminal path unless reopened by the owner. The owner may resolve straightforward corrections directly with a recorded response. Avoid complex ticket SLAs or assignment workflows.

### 6.6 Notifications

| ID | Requirement | Acceptance criteria |
|---|---|---|
| NOT-01 | In-app notifications | Reader sees relevant replies, author responses, suggestion status/response and opted-in publication updates; read/unread and mark-all-read work. |
| NOT-02 | Essential email | Send verification, recovery and essential account messages; configurable reader reply/feedback emails respect preferences. |
| NOT-03 | Owner notifications | Surface pending moderation, new reports/feedback and publishing or newsletter failures in Studio; avoid duplicate noisy alerts. |
| NOT-04 | Delivery safety | Notifications link only to authorized accessible content; retry failures safely; optional messages respect preferences and opt-outs. |

In-app notifications can use ordinary fetch/refetch; no real-time WebSocket or browser-push system is required. Newsletter consent remains separate from account and notification preferences.

### 6.7 Newsletter and author support

| ID | Requirement | Acceptance criteria |
|---|---|---|
| NWS-01 | Subscription | Guests and readers can subscribe without mandatory registration; confirmation, consent capture and unsubscribe work. |
| NWS-02 | Subscriber management | Owner can view and filter subscriber status; unsubscribed and suppressed addresses are excluded from future marketing deliveries. |
| NWS-03 | Manual campaigns | Create a draft newsletter from an article or custom content, preview, send test email, and explicitly confirm dispatch to eligible subscribers. |
| NWS-04 | Delivery | Process delivery in safe batches, prevent duplicate sends on retry, handle failures and provider events, and show meaningful delivery totals. |
| NWS-05 | Preferences | Subscribers can unsubscribe without login; signed-in readers can manage their own subscription preferences. |
| SUP-01 | Non-financial support | Support page offers genuine ways to share, subscribe, recommend and appreciate the publication. |
| SUP-02 | External contributions (conditional) | Show only owner-configured legitimate external contribution links with clear external destination; hide when absent. No in-app payments, donor ledger or paywalls. |

No automatic newsletter campaigns. Scheduled article publishing does not automatically dispatch a newsletter.

### 6.8 Blogsy Studio — overview and publishing

| ID | Requirement | Acceptance criteria |
|---|---|---|
| STD-01 | Studio overview | Real article/draft, audience and engagement summaries, quick actions, recent activity and pending tasks; no fake dashboard numbers. |
| ART-01 | Article creation/editing | Create, edit, duplicate and manage title, content, slug, excerpt, cover, metadata, category, tags, series and comment/featured controls. |
| ART-02 | Draft and autosave | Save explicitly and autosave; indicate saving/saved/error; prevent silent loss or stale overwrites and support retry. |
| ART-03 | Private preview | Owner can preview draft content with reader-style formatting; preview is authenticated and excluded from public discovery/indexing. |
| ART-04 | Publication | Publish immediately after validation; publication date and public availability agree; update existing live articles through a deliberate save/publish action. |
| ART-05 | Scheduling | Choose future time with explicit timezone; edit/cancel schedule; publish due content once; failures are visible and recoverable. |
| ART-06 | Revision history | Record meaningful editorial versions, list and preview them, and restore to an editable draft without losing current or historical versions. |
| ART-07 | Archive/trash | Unpublish, archive, soft-delete and restore content; public links stop exposing removed content; permanent deletion is separately confirmed and respects dependencies. |
| ART-08 | Article management | Search/filter by status, sort and paginate; distinguish draft, scheduled, published, archived and trashed items; clear confirmation for consequential actions. |
| ART-09 | Slugs and SEO | Unique stable slugs; metadata preview; safe redirects for changed public slugs; no redirect into private content. |
| ART-10 | Ideas | Lightweight private ideas list, notes, status and optional priority; convert to a draft, including accepted reader topic requests. |
| EDT-01 | Rich editor | Headings, paragraphs, text styles, lists, tables, links, images/captions, quotes, code blocks, callouts and undo/redo; keyboard-friendly; safe rendering. Approved embeds only if safely supported. |

### 6.9 Content organization and media

| ID | Requirement | Acceptance criteria |
|---|---|---|
| TAX-01 | Categories | Owner manages category name, slug, description; a category can be associated with articles; prevent destructive removal without resolving associations. |
| TAX-02 | Tags | Create, rename, manage and associate tags; prevent duplicates; public topic pages show only published content. |
| TAX-03 | Series | Create/edit series, description and order of articles; allow reordering and remove associations safely. |
| MED-01 | Media library | Upload, select/reuse, browse, search and manage images; validate type and size; store alt text/caption and support optimized delivery. |
| MED-02 | Safe asset management | Identify article references (including retained revisions where applicable); block unsafe deletion or require resolution; never orphan live content. |

Proposed simple taxonomy: one primary category per article, multiple tags, and at most one ordered series per article. Confirm in technical discovery; no nested category hierarchy or separate collection builder.

### 6.10 Admin-only AI writing assistant

| ID | Requirement | Acceptance criteria |
|---|---|---|
| AI-01 | Editorial assistance | Generate ideas, titles, outlines and drafts; rewrite/improve selected text, correct grammar, expand/shorten, summarize, suggest SEO/tags and newsletter excerpts. |
| AI-02 | Integrated experience | Accessible where useful in the editor and ideas workflow; show generation/loading/failure states; no separate public chat interface. |
| AI-03 | Human control | Preview generated output; explicit insert/replace action; never auto-publish or silently overwrite existing text. |
| AI-04 | Secure usage | Admin-only API, bounded request sizes and usage limits, server-held credentials, safe rendering, and clear provider-error handling. |

Use existing Gemini integration as the technical starting point. Owner is responsible for reviewing factual accuracy and editorial suitability. Do not send reader private data to the AI provider as part of writing workflows. Public chatbot, RAG and knowledge indexing remain V3 only.

### 6.11 Community management, analytics and settings

| ID | Requirement | Acceptance criteria |
|---|---|---|
| ADM-01 | Reader management | Search and filter readers; see account status and relevant moderation information; suspend/restore and restrict commenting with confirmation. |
| ADM-02 | Community workspace | Consolidate comments, reports, suggestions and contact messages into manageable views with status, filters and actions. |
| ANA-01 | Publication analytics | Display article views, popular articles/topics and engagement counts/trends over a selected period; clear empty/no-data states. |
| ANA-02 | Audience analytics | Display reader growth, confirmed subscriber growth and newsletter delivery statistics; label metric definitions and periods. |
| ANA-03 | Privacy | Aggregate metrics without unnecessary behavioral profiling or exposure of private reading history; distinguish page views from estimated unique visitors if latter is implemented. |
| SET-01 | Publication configuration | Owner manages publication name/description, brand assets, public author info, default SEO, community preferences and support links. |
| SET-02 | Operational configuration | Relevant editorial, email, notification and AI usage preferences available where appropriate; secrets remain environment-managed and are never displayed. |
| SET-03 | Account and security | Owner can manage own profile, password/session settings and appropriate sign-out actions. |
| LOG-01 | Administrative activity | Record meaningful actions including publish, restore, delete, moderation, suspension, campaign dispatch and settings changes; timestamps and actor visible to authorized owner; no credentials or unnecessary sensitive content in logs. |

Keep analytics to actionable aggregate counts/trends. No advanced funnels, reader ranking, behavioral profiles or custom dashboard builder.

## 7. Key business rules

### 7.1 Article lifecycle

| State | Public visibility | Allowed next actions (owner) |
|---|---|---|
| Draft | No | Edit, preview, schedule, publish, trash |
| Scheduled | No until successfully published | Edit, reschedule, cancel to draft, publish now, trash |
| Published | Yes | Edit, update, unpublish to draft, archive, trash |
| Archived | No | Restore to draft, trash |
| Trashed | No | Restore to a safe non-public state, permanently delete with confirmation |

A private working draft of an already published article must not accidentally modify or hide its live version. Autosave applies to draft content; public changes require deliberate publication. Scheduling operates on the explicitly selected version. Restoring a revision does not automatically republish it. Public availability is based on authorized publication state, not UI visibility or timestamps alone.

### 7.2 Community and accounts

- Published articles remain readable without an account, including when a reader account is suspended.
- Article-level comment disabling prevents new comments/replies; existing approved discussion remains visible unless moderated or otherwise configured by the owner.
- Only verified, unrestricted readers and the owner may participate. Trusted-commenter status can be revoked.
- Likes, saves and reactions are unique per eligible actor and target; private library items are visible only to their owner.
- Guest contact and subscription are distinct from registration. Opt-in marketing consent is never inferred from account creation.
- Account deletion and content removal must balance privacy, thread integrity and necessary retention. Publish the agreed rules before launch.

### 7.3 Analytics definitions (initial)

- Views: valid public article-page view events, with basic duplicate/bot filtering where feasible; not a count of distinct people.
- Popular content: ranked by valid views in a stated time period; no invented popularity on launch.
- Engagement: separate counts of valid likes, bookmarks and approved comments/replies. No ambiguous combined engagement rate unless defined.
- Reader growth: completed registered accounts during the period, with deletion handling defined in the TRD.
- Newsletter: confirmed active subscribers, net growth, sent/delivered/failed outcomes where the provider supports them. Do not claim open or click statistics without supporting instrumentation and disclosure.

## 8. Core user journeys and release scenarios

| ID | Journey | End-to-end outcome |
|---|---|---|
| J-01 | Guest discovers article | Home/search/topic → published article → reads, navigates series, shares without sign-in. |
| J-02 | Guest becomes reader | Attempts save or comment → sign-in/registration and verification if required → returns to article → completes action. |
| J-03 | Reader revisits content | Signs in → My Library → saved/liked article or history → reads; can remove item and control history. |
| J-04 | Reader participates | Posts first comment → pending → owner approves → visible → trusted follow-up → reply notification → report or edit workflow. |
| J-05 | Reader suggests improvement | Submits private suggestion → owner reviews/responds → status updates → reader sees response; accepted topic may become private draft. |
| J-06 | Owner publishes article | Idea/draft → editor/autosave → taxonomy/media/SEO → private preview → publish now or schedule → public availability → deliberate update. |
| J-07 | Owner recovers content | Revision restore or trash recovery → non-public editable draft → explicit publish. |
| J-08 | Newsletter | Guest subscribes → confirms → owner drafts/test-sends/dispatches → eligible subscriber receives message → unsubscribe blocks later campaigns. |
| J-09 | Account security/privacy | Reset password, revoke sessions, manage history and notification preferences, delete account; protected access respects updated state. |
| J-10 | Administrative failure handling | Simulated failed publish/email/AI request → clear error and retry/recovery → no duplicate publishing/sending or silent data loss. |

## 9. Product design and experience requirements

### 9.1 Visual direction

Premium Modern Editorial for the public website; clean Minimal SaaS for Studio and account surfaces. Blogsy is the primary brand, with the owner's authentic author identity clearly visible. Use restrained colors, strong typography, readable line lengths, generous but purposeful spacing and high-quality content imagery. Avoid generic promotional banners, excessive gradients, glass effects, decorative animation and clutter. The publication must feel trustworthy and editorial, not like a template demo.

Light, dark and system themes; consistent tokens, components and feedback across all experiences. Exact palette, typography, iconography and layout are decided during UI/UX discovery, not locked by this PRD.

### 9.2 Interaction standards

- Public reading is never interrupted by forced registration, intrusive pop-ups or persistent promotions.
- My Library remains lightweight; Studio uses consolidated navigation and contextual tools.
- Provide normal, loading, empty, validation, error, success and restricted states where relevant, with responsive desktop/tablet/mobile behavior.
- Support keyboard navigation, visible focus, accessible labels, contrast, screen-reader-friendly structure and reduced-motion preferences.
- Confirm destructive actions; show understandable error/retry states and truthful save/delivery statuses.
- Use real author details, real content and real metrics. On fresh data, show helpful empty states rather than fake articles, comments, testimonials or statistics.
- Avoid unnecessary screens, duplicate settings and complex multi-step flows unless required for security or safety.

## 10. Trust, privacy and operational policies

- Public author information, contact details and brand assets require owner approval; no fabricated credentials or claims.
- Publish accurate privacy, terms and community guidelines based on the implemented data flows and applicable obligations; owner reviews final text before release.
- Minimize data collection; do not expose private history, contact messages, suggestions, report identities, emails or security information to the public.
- Support data deletion, preference changes, unsubscribe and account restrictions reliably. Document retention for deleted accounts, moderated content, logs, backups and email data.
- Essential account/security emails are distinct from optional community emails and newsletters.
- Ensure appropriate anti-abuse protection on authentication, comments, reports, contact, subscriptions, uploads and AI requests.
- Admin moderation actions are attributable; content and user actions respect least privilege. Never log secrets, password-reset links or raw session tokens.

## 11. Technology and architecture boundaries

The established direction is to retain and modernize the existing MERN foundation: React, Vite, Node.js/Express, MongoDB/Mongoose, and TypeScript; use REST and a modular monolith backend, with one coherent frontend experience. Existing ImageKit and Gemini integrations are preferred starting points; Resend is the proposed email provider. Keep dependencies justified by actual requirements.

Detailed stack selection belongs to the TRD: public-page rendering/SEO, secure session architecture and Google OAuth, rich-text editor (Quill vs Tiptap), component and form libraries, jobs and scheduling, provider choices, environment configuration, testing and deployment. No mandatory Redis, queue service, microservices, Kubernetes, extra database or real-time infrastructure in V2. Use the simplest reliable background-job mechanism that satisfies scheduling and newsletter acceptance criteria.

This PRD specifies behavior, not endpoint contracts, database schema or final dependency versions. No implementation has been performed by this document.

## 12. Non-functional requirements

| ID | Requirement | Release verification |
|---|---|---|
| NFR-01 | Security | Server-side access checks, ownership and input validation, secure session handling, CSRF protection where applicable, rich-text sanitization, upload restrictions, rate limiting, no exposed secrets; negative authorization tests pass. |
| NFR-02 | Accessibility | WCAG 2.2 AA target; automated checks plus manual keyboard, focus, form and representative screen-reader checks on core journeys. |
| NFR-03 | Performance | Optimize public rendering, images, fonts, pagination and caching; proposed Core Web Vitals goals: LCP ≤2.5s, INP ≤200ms, CLS ≤0.1 at p75 where sufficient field data exists; use representative lab tests prelaunch. |
| NFR-04 | SEO | Public articles have crawlable content and meaningful titles/descriptions, canonical URLs, Open Graph metadata, sitemap, RSS and appropriate structured data; private pages excluded; meaningful HTTP status handling. |
| NFR-05 | Reliability | Autosave, publish and dispatch failures recover safely; duplicate retries do not create duplicate effects; dependency failures surface clear messages and actionable logs. |
| NFR-06 | Maintainability | Modular domains, typed contracts, documented setup and consistent coding standards; avoid speculative abstractions and duplicated logic. |
| NFR-07 | Privacy | Reader data is private by default; consent and preference changes enforced; minimal data collection, retention and deletion documented and tested. |
| NFR-08 | Observability | Structured logs, health checks, relevant error tracking and operational status for jobs and provider failures; no secret leakage. |
| NFR-09 | Testing | Unit, API integration and critical E2E coverage; automated lint, type checks, tests and builds in CI; explicit authorization, concurrency and failure-path tests. |
| NFR-10 | Recovery | Document and test backup/restore and release rollback; maintain separate V1 and V2 data/configuration. |
| NFR-11 | Compatibility | Responsive at representative mobile, tablet and desktop sizes; test supported modern browsers; graceful behavior for slow connections. |

Performance thresholds are proposed engineering targets, not measured current results. Capacity, retention periods, browser matrix, service budgets and monitoring choices are finalized in technical discovery. Do not promise an uptime SLA without operational evidence.

## 13. Repository, environments and release strategy

- Continue in the existing Blogsy repository. Preserve existing commit history. Before restructuring, tag the verified V1 release (e.g. `v1.0.0`, if available).
- Keep `main` stable for V1. Develop V2 on `dev`; optional short-lived feature branches are acceptable. Do not directly develop on `main` or deploy `dev` to the production domain.
- Remove obsolete V1 files and introduce V2 changes through normal commits on `dev`. No manual deletion of `main`, force push or history rewrite is required.
- V2 starts with fresh data: no migration of V1 articles, accounts, comments, newsletter data or media associations. Preserve V1 backups and assets for recovery; do not delete V1 data as part of this release.

| Environment | Purpose | Data and integrations |
|---|---|---|
| V1 production (`main`, before release) | Existing live application | Existing V1 database and configuration |
| V2 development (`dev`) | Local/preview testing | Separate V2 development database, test email/media/configuration, no production recipient sends |
| V2 production (`main`, after release) | New live publication | Fresh V2 production database, production-scoped credentials, verified email/media services |

Before launch, provision the owner and essential publication configuration in production. Owner supplies genuine launch content; do not import V1 automatically or seed fake public content. The release PR from `dev` to `main` must pass CI and owner review. Confirm merged tree matches approved V2 state, deploy, smoke-test public and protected journeys, then tag `v2.0.0`. Retain V1 code, environment information and recoverable data for rollback. A rollback must consider both code and database configuration; do not point V1 code at V2 data. Preserve `dev` for future updates and V3 development.

## 14. Implementation milestones (proposed sequencing)

| Milestone | Deliverable | Exit condition |
|---|---|---|
| M0 — Foundation | Repository baseline, V1 tag, environment separation, modular scaffold, CI, security foundation | Builds/tests pass; main and V1 data unaffected. |
| M1 — Experience foundation | Approved design system, responsive shells, routing and shared states | Public, My Library and Studio layouts reviewed. |
| M2 — Identity | Accounts, email verification, Google sign-in, recovery, sessions, roles | Authentication, role and ownership tests pass. |
| M3 — Publishing | Editor, drafts, media, taxonomy, series, preview, core publication and public rendering | Owner can publish and guests can read securely; SEO fundamentals working. |
| M4 — Community | My Library, reactions, history, discussions, moderation, reports | Reader journeys and first-comment trust workflow pass. |
| M5 — Feedback and communication | Suggestions, contact, notification preferences, subscription and manual newsletter | End-to-end feedback and consent/delivery flows verified. |
| M6 — Complete editorial tools | Scheduling, revisions, archive/trash, ideas and admin AI writing | Safe restore, retry, publication and AI review workflows verified. |
| M7 — Administration and analytics | Studio overview, reader management, settings, aggregate analytics and logs | Owner can operate publication with accurate data. |
| M8 — Release readiness | Regression, security, accessibility, performance, provider checks and deployment | All mandatory V2 requirements verified; production release approved. |

Milestones are sequencing, not a reduction of agreed V2 scope. Design and implementation may proceed incrementally after TRD/SDD approval; no arbitrary dates or estimates are committed.

## 15. Release acceptance checklist

- [ ] Approved requirements mapped to implementation and tests; outstanding product decisions resolved and recorded.
- [ ] Public reading, discovery, metadata and sharing work without login; private content never exposed.
- [ ] Reader email/password and Google sign-in, verification, recovery and revocation function securely.
- [ ] Admin-only publishing, moderation, settings and AI APIs reject unauthorized callers.
- [ ] Complete editorial workflow: autosave, preview, publishing, scheduling, revisions, archive and trash recovery.
- [ ] Reader likes, saves, private history, discussion, reporting, suggestions and settings work end to end.
- [ ] First-time commenter moderation and trusted-reader restrictions are verified.
- [ ] Newsletter confirmation, manual campaign, delivery/retry and unsubscribe verified with configured provider; essential email and in-app notifications verified.
- [ ] Media safety, SEO, analytics accuracy, account deletion and privacy preferences verified.
- [ ] Real publication identity, approved legal/community text, support/contact and truthful empty states in place.
- [ ] Responsive light/dark themes, accessibility, performance and regression checks pass.
- [ ] Fresh V2 production database, owner bootstrap, credentials, health checks, backup and rollback procedure verified.
- [ ] `dev` release PR approved and CI green; production smoke tests passed; release tagged.
- [ ] No V3 chatbot, RAG, embeddings or public AI conversation functionality included.

## 16. Risks and scope controls

| Risk | Mitigation |
|---|---|
| V2 becomes too large for a single owner | Consolidate navigation and workflows; implement in milestones; keep approved feature depth proportional; require explicit scope approval for additions. |
| Public rendering undermines SEO | Establish public rendering and article metadata early; verify crawler-visible content and response codes. |
| Autosave or revisions expose unfinished work | Separate working and published versions; explicit publish, concurrency and visibility tests. |
| Community spam and abuse | Verification, first-comment approval, trust controls, reporting and rate limits. |
| Email costs, duplicate sends or deliverability issues | Manual campaigns, consent/suppression, batch idempotency, test sending, provider monitoring and configured budgets. |
| AI output inaccurate or costly | Admin-only limits, preview/confirmation, human factual review; no automatic publishing. |
| V1 accidentally impacted | Separate credentials/data and production deployment controls; tag, backup, tested rollback. |
| Fresh launch lacks content or metrics | Honest empty states; owner-authored launch articles and configured real publication information. |

## 17. Approved decisions traceability

### Product Discovery Round 1 (approved)

| # | Decision | Requirements |
|---|---|---|
| 1 | Personal publishing, knowledge sharing and reader community | §§1–5, PUB, LIB, COM |
| 2 | Technology, AI, career, personal experiences and general interests | PUB-03, TAX-01/02/03 |
| 3 | Blogsy primary brand; owner as author | PUB-04/08, SET-01, §9 |
| 4 | All articles freely accessible without login | PUB-01–10, §7 |
| 5 | Optional registration for interaction and personalization | AUTH, LIB-07 |
| 6 | First-time comment approval; trusted readers direct | COM-02/04/05 |
| 7 | Subscription and manual newsletters | NWS-01–05 |
| 8 | Non-financial support and optional external links | SUP-01/02 |
| 9 | Structured suggestions, status tracking and responses | FDB-01–03 |
| 10 | Genuine actively maintained publication | §§2–3, 9, 13 |

### Product Discovery Round 2 (approved)

| # | Decision | Requirements |
|---|---|---|
| 1 | Email/password plus Google sign-in | AUTH-01/02 |
| 2 | My Library: saved, likes, history, discussions, suggestions, settings | LIB-01–07 |
| 3 | Complete publishing including autosave, schedule, revisions, archive/trash | ART-01–10 |
| 4 | Categories, tags, series | TAX-01–03 |
| 5 | Threaded replies, reactions, editing, reporting, pins | COM-01–07 |
| 6 | In-app and essential email with preferences | NOT-01–04 |
| 7 | Private history, clear/delete/disable | LIB-03, NFR-07 |
| 8 | Integrated admin AI writing assistant | AI-01–04 |
| 9 | Views, popularity, engagement, reader growth, newsletter stats | ANA-01–03 |
| 10 | Contact, FAQ, bug reports, structured feedback | FDB-01–05, PUB-08 |
| 11 | Essential publication configuration in Studio | SET-01–03 |
| 12 | Entirely fresh V2 data | §13, NFR-10 |

Repository decision: same repository, develop on `dev`, preserve V1 on `main` until approved V2 merge and deployment (§13). Product boundary: public chatbot and supporting AI retrieval reserved for V3 (§3.2, AI-04).

## 18. Decisions for technical and design discovery

Product scope is approved; these are implementation choices or operational defaults, not a new product discovery round.

| Topic | Proposed direction / pending decision |
|---|---|
| Rendering | Preserve React/Vite where feasible; choose crawlable public-page rendering approach. |
| Auth | Secure centralized sessions, Google identity verification/linking, admin bootstrap, account deletion and token policy. |
| Editor | Evaluate Quill versus Tiptap against approved formatting, autosave and revision requirements. |
| Publishing | Define live/draft storage, revision limits, schedule timezone, retry and concurrency policy. |
| Taxonomy and comments | Confirm proposed one category/one series, reply depth, edit moderation and trust-revocation rules. |
| Data/privacy | Confirm history default, retention windows, deletion/anonymization and audit rules. |
| Integrations | Confirm ImageKit, Gemini model/provider configuration, Resend, quotas, domains and test/production isolation. |
| Hosting/jobs | Select deployment model, simple reliable scheduled-job mechanism and operational monitoring. |
| Design | Finalize tokens, typography, navigation, responsive screens and states. |
| Launch | Confirm actual author profile, public URLs, initial content, legal text and contribution links (if any). |

## 19. Document approval and next steps

This PRD is the proposed v1.0 baseline derived from the 22 approved discovery decisions and agreed development strategy. Review the document once, including the explicitly proposed defaults. After owner approval, freeze the product baseline, perform focused technical discovery, then produce TRD v1.0 and SDD v1.0. UI/UX discovery and screen specifications follow before phased implementation. Any material scope change must be recorded rather than silently introduced during development.

**End of document.**
