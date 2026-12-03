# Blogsy V2 — Design direction and discovery decision record

**Version:** 1.0 | **Status:** Recommended baseline, ready for owner review  
**Purpose:** Reconcile the approved PRD/TRD/SDD, initial Blogsy creative direction and supplied UI/UX design library. This is not a set of finished screen mockups or an implementation verification report.

## 1. Source selection and precedence

The uploaded `UI_UX_DESIGN_LIBRARY(1).zip` contains 52 Markdown files. It is a standards and reference library, not a collection of rendered screen designs. Use the following sources selectively:

| Source within ZIP | Application |
|---|---|
| `UI_UX_DESIGN_GUIDELINES.md` | Universal quality baseline, including embedded sizing standard |
| `UI_UX_LAYOUT_AND_SIZING_GUIDELINES.md` | Original sizing standard; consult only when needed, do not duplicate conflicting rules |
| `DESIGN_SELECTION_GUIDE.md` | Product profiles, visual expression and motion selection |
| `categories/EDITORIAL_MEDIA_DESIGN_GUIDELINES.md` | Primary category: public publication, discovery and reading |
| `categories/SAAS_APPLICATION_DESIGN_GUIDELINES.md` | Secondary category: authenticated Studio and account controls |
| `categories/SOCIAL_COMMUNITY_DESIGN_GUIDELINES.md` | Targeted reference for article discussions and moderation only |
| `categories/PRODUCTIVITY_COLLABORATION_DESIGN_GUIDELINES.md` | Targeted reference for editor workspace only |
| `categories/DASHBOARD_DESIGN_GUIDELINES.md` | Targeted reference for analytics and data tables only |
| `reference/COLOR_PALETTE_LIBRARY.md`, `reference/VISUAL_DESIGN_STYLE_LIBRARY.md`, `reference/MOTION_AND_IMMERSIVE_DESIGN_GUIDELINES.md` | Optional visual and motion references |

PRD/TRD/SDD govern scope, roles, routes, data, security and architecture. This record governs proposed project-specific visual choices. Applicable accessibility, security and privacy requirements override aesthetics. Category palette and dimension examples are flexible defaults, not mandatory brand rules. Keep the generic library unmodified; retain this record as the project-specific interpretation. Do not load every category into a design tool.

## 2. Selected visual identity

**Premium Modern Editorial (editorial + Swiss typography) with Functional Minimalism for authenticated workspaces.** A calm, authored, credible publication rather than a SaaS marketing site or social network.

| Area | Expression | Density | Composition |
|---|---|---|---|
| Public homepage and discovery | Level 2, refined/professional | Comfortable | Editorial grid, strong typography, intentional whitespace |
| Article reading | Level 1, restrained | Reading | Single prose column, optional contextual TOC |
| My Library | Level 1 | Standard app / reading list | Lightweight lists and local navigation |
| Discussions | Level 1, conversational | Standard | Article-linked threads, explicit moderation state |
| Reader authentication and Studio security | Level 1 | Focused | Single-task forms |
| Studio | Level 1 | Standard, compact for tables | Functional modular workspace |
| Editor | Level 1 | Reading + standard app | Focused writing area with contextual settings |

Use one brand, one semantic token system, two layout personalities. Do not mix multiple strong art directions or introduce glassmorphism, scroll hijacking, cinematic transitions, decorative 3D engines, neon, gradients on controls, heavy shadows or pervasive bento cards. The publication's content is the visual focus.

## 3. Brand, color and typography

### Brand

Keep the name Blogsy. The recommended wordmark concept is lowercase `blogsy.` in a carefully spaced sans serif, with an indigo period; favicon/monogram concept `b`. The original V1 `client/src/index.css` defines primary `#5044e5` and Outfit typography. Retain the recognizable indigo; update typography and layout rather than replacing the brand unnecessarily. Final vector logo and favicon are not created by this record. Use authentic author details and a real approved photograph; no invented credentials or proof. Suggested homepage line, subject to copy review: “Ideas worth exploring.”

### Color roles

The editorial category's suggested palette 14 Quiet Luxury (`#EDE8DF`, `#2A1D16`, `#B8643E`) informs warm restraint, not the Blogsy accent. Palette 05 Navy & Electric Coral (`#141B2D`, `#F4F1EA`, `#FF5A4E`) is useful for professional hierarchy, but coral would introduce a second competing brand color. Retain the proposed Editorial Indigo, with warm near-white and charcoal neutrals. Use independent light, dark and system themes. Colors below are project-specific seeds, not transcriptions from the ZIP.

| Role | Light | Dark |
|---|---|---|
| Canvas | #FAFAF8 | #111113 |
| Surface | #FFFFFF | #1B1B1F |
| Elevated surface | #FFFFFF | #222228 |
| Text | #18181B | #F4F4F5 |
| Secondary text | #62626C | #A1A1AA |
| Primary action / link / focus | #5044E5 | #A5A0FF |
| On-primary | #FFFFFF | #18181B |
| Action hover | #3730A3 | #BDB9FF |
| Selected background | #EFEDFF | #292640 |
| Selected text | #5044E5 | #D0CCFF |
| Decorative divider | #E4E4E7 | #36363D |
| Meaningful control outline | #73737F | #8B8B98 |
| Success text | #166534 | #86EFAC |
| Warning text | #854D0E | #FDE68A |
| Error text | #B91C1C | #FCA5A5 |
| Info text | #1D4ED8 | #93C5FD |

Use semantic labels/icons as well as color. Decorative divider is not suitable as the only boundary for a control requiring visual identification. Disabled, active, overlay, focus on filled controls, syntax and chart tokens must be defined on the component board and verified against actual adjacent colors. Use dual outline/offset focus where needed. Avoid text on uncontrolled images and gradients.

Calculated WCAG relative-luminance contrast (opaque sRGB, rounded for display): white on light primary 6.36:1; light primary on canvas 6.09:1; dark primary on dark canvas 8.15:1; dark on-primary on dark primary 7.65:1; light secondary on canvas 5.77:1; dark secondary on surface 6.70:1; light control outline on canvas 4.48:1; dark control outline on elevated surface 4.70:1; selected text on selected background 5.52:1 light and 9.52:1 dark. These checks are limited to listed pairs, not a conformance claim.

### Typography

Use Geist for UI/navigation/forms/metadata, Source Serif 4 for editorial headlines and prose, Geist Mono for code. This preserves the editorial guide's Source Serif 4 direction while selecting Geist instead of Inter for the existing Next.js design direction. Use only necessary weights; licensed fonts, local/self-hosted where suitable, fallback coverage and loading behavior verified. Do not force serif into Studio tables or form controls. Reader body 18px mobile and 19px desktop, line-height 1.7; verify 60–75ch actual line length. Public H1 36px mobile and 48px desktop (homepage up to 56px); H2 24–32px. Studio title 24–32px, section 18–24px, UI 14–16px, metadata 12–14px with readable contrast, touch inputs 16px. Use relative units and fluid growth rather than clipping.

## 4. Sizing, shell and responsive system

Base spacing 4px, rhythm 8px: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96, 128. Control radii 6–8px, editorial imagery 8px, panels 8–12px. Use elevation only for overlays and meaningful hierarchy. Public outer container 1280px max; article outer shell may reach 1440px with TOC; article prose max 70ch with actual line-length verification. Studio workspace fluid, not restricted by the public width. Focused form 480px max (may expand to 640px when content justifies it). My Library content max 1080px. Desktop header 72px minimum, mobile 60px minimum; Studio topbar 64px, expanded sidebar 248px, collapsed 72px, mobile drawer up to 320px. Standard controls 40px, touch 44–48px, compact desktop 32px where appropriate. Tables use 44–52px normal rows, compact only when needed. Gutters 12–16px at 320, 16px at 390, 24px at 768, 32–48px at 1280–1440; grow appropriately on wide screens. Avoid fixed heights that clip translated or zoomed content.

Primary design references: 1440×900 desktop, 390×844 mobile, 768×1024 tablet for adaptive shell and high-risk workflows. Routine implementation verification: widths 320, 390, 768, 1024, 1280, 1440, 1920, 2560, plus landscape, zoom, short heights and breakpoint edges as needed. Use content-driven breakpoints, natural document scrolling, safe areas and keyboard-aware mobile layouts. No hidden global scrollbar or overflow to mask defects.

## 5. Experience decisions

### Public publication

Header: logo, Articles, Topics, Series, About, search, theme and sign-in/account. On mobile show compact menu and key actions; remaining links in drawer. Account menu exposes Library, notifications and sign-out; administrator can reach Studio. Footer holds support, newsletter, contact, help and legal. Home: compact publication introduction alongside or immediately before featured story; latest articles; topics; series; popular only when meaningful data exists; short author introduction; newsletter; footer. Avoid a full-screen marketing hero. At launch with fresh data, show a truthful welcome and empty article state; do not manufacture a feature, count, popularity or subscriber testimonial. Cards have featured, standard and compact variants, image optional. Search and filters remain simple, shareable, paginated and preserve state; no infinite feed required.

### Article reading and discussions

Title, excerpt if appropriate, authentic author and dates, reading time, optional cover, concise actions, body, series/related links and discussion. Prefer one action row near header and contextual actions near end; avoid duplicate fixed rails. Desktop TOC only when useful and enough width remains; mobile disclosure. Reading progress subtle and only for long content; respect reduced motion. Code blocks use scoped scrolling, highlighting and copy action; accessible tables/figures/callouts and captions. Threaded comments with two visible levels per approved moderation defaults; first-time commenter sees pending status, approved readers see actual published state, edits/reporting follow existing policies. Guest interaction prompts sign-in only when invoked, preserving intended article context. No intrusive registration or newsletter popups.

### Auth and My Library

Reader auth: simple focused form, optional small editorial panel on desktop; no heavy stock illustrations. Google and password flows, recovery, email verification and linking states as approved. Studio sign-in and TOTP use a centered, focused form; recovery and reauthentication states follow SDD. My Library: saved, liked, history, discussions, suggestions, notifications and account settings. Lightweight text-led lists, optional small thumbnails, accessible navigation and helpful empty states. History disabled by default with explicit opt-in; do not imply tracking before consent. No reader KPI dashboard, gamification or public social feed.

### Studio and editor

Eight main navigation groups: Overview, Publishing, Organization, Media, Community, Newsletter, Analytics, Settings. Nested functions stay within these groups; notifications in topbar, security/activity/jobs in settings. Overview prioritizes publishing and moderation actions plus actual metrics; no synthetic charts on empty data. Tables have labeled filters, selected state, pagination, loading/empty/error and clear row actions. Use contextual drawer for quick details, full page for complex editing, dialogs for focused confirmations. Editor: title, summary, optional cover, structured content, accessible formatting toolbar, autosave status, preview, explicit publish/update, collapsible metadata/SEO/settings panel; schedule/revision workflows reflect immutable revisions and draft/live separation. AI assistance only in admin editing context with preview, accept/reject and errors; no public bot or AI branding. On mobile settings become drawer; do not hide editing or publication safety actions.

## 6. Motion and accessibility

Public homepage: level 2, 120–180ms control feedback, 200–260ms overlay transitions, rare 320–400ms reveal for noncritical imagery only (4–12px). Reading, Library, auth and Studio: level 1, 100–160ms feedback, 180–240ms overlays, 0–8px movement; no decorative route entrance. Native CSS first, existing Motion only where justified. No animation gates, autoplay, scroll takeover, dedicated 3D or runtime dependencies. Reduced-motion mode removes nonessential movement and preserves immediate feedback. Use layout-preserving skeletons only for real loading, not artificial delay.

Target WCAG 2.2 AA: 4.5:1 normal text, 3:1 large and applicable non-text contrast; 24×24 CSS px target criterion or valid exception, prefer 44–48 for touch. Keyboard navigation, visible unobscured focus, semantic headings, labels, accessible error announcements, skip links, focus restoration, accessible charts with textual/table equivalents, 200% text resize and 320px reflow. Don't rely on color or hover alone. Use persistent form labels and correct autofill. Confirm irreversible/destructive actions, not reversible likes/bookmarks. Distinguish pending, succeeded, failed and uncertain operations. Preserve safe draft input; retry safely. Actual tests required.

## 7. Screen inventory and design sequence

Derive route-by-route screen inventory from SDD §14 and PRD requirements rather than multiplying feature modules into routes. Inventory must include shared states and role-specific variations: DS (tokens, typography, controls, editorial components, tables, overlays, status, responsive shells); PUB/ART (home, listings, topics, series, article, about/search); AUTH/SEC (reader login/signup/verification/recovery/link, Studio login/TOTP setup/verification/recovery); LIB/COM/FDB/NTF (library, comments, suggestions, notifications, preferences); SUP/NWS (contact, FAQ, support, legal, newsletter confirmation/unsubscribe); STD/EDT/TAX/MED/MOD/CMP/ANL/SET (Studio overview, publishing/editor/ideas/revisions/scheduling, taxonomy, media, moderation, newsletter, analytics, settings); SYS (not-found, restricted, session expiry, stale edit, rate-limit, provider failure, network errors). These are coverage groups, not counts of unique pages.

Design order: (1) design system and reusable components, (2) vertical slice: home → article → reader sign-in → bookmark/discussion → My Library and Studio draft → preview → publish, (3) review desktop/mobile and both themes before expansion, (4) remaining public/reader/Studio modules, (5) tablet adaptation, interaction states and audit, (6) implementation-ready specifications. Use realistic labeled sample content in design mockups only; never ship fake production content. Reuse shared shells/state boards instead of generating every possible viewport × theme × state permutation. Primary screens should have desktop/mobile in light/dark and verify tablet adaptation on key layouts. Verify high-risk flows independently. The next artifact is the detailed design system and screen inventory, then Stitch-ready prompt package if requested.

## 8. Decision changes and limits

Refinements to earlier creative proposal: retain original indigo with stronger secondary text and distinct control borders; use 70ch prose rather than fixed pixel width; add explicit size matrix and motion by task; reduce hero height and redundant sticky actions; consolidate Studio and Library, avoid invented analytics; keep auth simpler for security. Palette, wordmark, exact type and dimensions are design decisions recommended for review, not prior explicit owner approval. No changes to product scope, architecture, PRD/TRD/SDD, original library, or repository. No final logo, rendered screens, browser tests, external reference/license audit or WCAG certification performed. Verify real rendered behavior and contrast for all remaining component states before implementation acceptance.
