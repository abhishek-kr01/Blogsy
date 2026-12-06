# Blogsy V2 — Design System

**Version:** 1.0 • **Status:** Prepared for design review • **Target location:** `docs/design/DESIGN_SYSTEM.md`

## 1. Design contract

Based on the approved Blogsy V2 PRD, TRD, SDD and Design Direction v1.0. Product/security behavior follows PRD/TRD/SDD; this document defines visual and interaction rules. The companion Screen Inventory provides route/state coverage. New component-level values below are proposed implementation defaults, not measured conformance or final rendered assets.

**Premium Modern Editorial + Swiss Minimalism** for publication; **Functional Minimalism** for My Library and Studio. One brand and semantic token system, distinct task-appropriate layout density. Public reading is free without login. No public AI chatbot, paywall, social feed or multi-author features. Preserve the existing indigo brand identity. Use content-led composition, deliberate whitespace, thin dividers and strong typography rather than decoration. Do not add generic SaaS marketing sections, fake proof, large gradients, glassmorphism or unnecessary cards.

## 2. Identity and copy

- Wordmark concept: lowercase `blogsy.`; indigo period, Geist semibold/bold, optical letter spacing. Favicon concept `b` monogram; prepare separate SVG wordmark and small-size favicon after visual review. These are not completed logo files. Wordmark accessible name: Blogsy; decorative period excluded from speech where appropriate. Use monochrome variant if necessary.
- Optional editorial label: Independent publication. Suggested masthead: Ideas worth exploring. Final copy must be owner-approved; no fictional author credentials or photography. Use the real approved author identity, only a real approved photograph; if absent use initials or omit the image.
- Voice: concise, confident, natural. Use sentence case for UI labels. Action verbs (Save draft, Publish article, Subscribe, Try again), avoid vague “Submit” when the action can be named. Distinguish publication from saving, acceptance from email delivery, and pending from approved.
- Mockups may use clearly labeled illustrative articles, dates, comments and metrics; production starts empty and must not seed invented engagement.

## 3. Color tokens

Use semantic CSS custom properties mapped to Tailwind/shadcn components, not raw hex scattered through components. The first 16 roles are adopted from the approved direction. Supplemental roles are proposed for implementation and require contrast testing.

| Semantic token | Light | Dark | Usage |
|---|---|---|---|
| canvas | #FAFAF8 | #111113 | Page background |
| surface | #FFFFFF | #1B1B1F | Panels, controls |
| elevated | #FFFFFF | #222228 | Dialogs, menus |
| foreground | #18181B | #F4F4F5 | Primary text |
| muted-foreground | #62626C | #A1A1AA | Supporting text |
| primary | #5044E5 | #A5A0FF | Links, primary actions |
| primary-foreground | #FFFFFF | #18181B | Filled button text |
| primary-hover | #3730A3 | #BDB9FF | Action hover |
| selected | #EFEDFF | #292640 | Active tabs, selections |
| selected-foreground | #5044E5 | #D0CCFF | Selection text |
| border | #E4E4E7 | #36363D | Decorative separation |
| input-border | #73737F | #8B8B98 | Meaningful control outline |
| success | #166534 | #86EFAC | Positive status text |
| warning | #854D0E | #FDE68A | Pending/attention text |
| destructive | #B91C1C | #FCA5A5 | Errors and dangerous actions |
| info | #1D4ED8 | #93C5FD | Informational status |
| muted | #F0F0ED | #26262B | Neutral grouping, skeleton base |
| hover-surface | #F4F4F1 | #24242A | Neutral row hover |
| primary-pressed | #312A91 | #9690F5 | Pressed filled action |
| focus-ring | #5044E5 | #A5A0FF | 2px outline, 2px offset |
| disabled-bg | #ECECEA | #303036 | Disabled controls |
| disabled-fg | #6E6E76 | #A1A1AA | Disabled text; still legible |
| success-bg | #E8F5EB | #173322 | Status background |
| warning-bg | #FFF4D9 | #392C17 | Status background |
| destructive-bg | #FDEBEC | #3A2024 | Status background |
| info-bg | #EAF1FF | #202D46 | Status background |
| overlay | rgba(17,17,19,.48) | rgba(0,0,0,.65) | Dialog backdrop |
| code-bg | #18181B | #18181B | Code blocks both themes |
| code-fg | #F4F4F5 | #F4F4F5 | Code text |

Light/dark/system: persist explicit choice, honor OS for system, avoid flash and hydration mismatch, never invert images. Color does not convey status by itself: use text and icon. Underline prose links, preserve visible hover/focus. Use input-border where boundary alone identifies a control; border is decorative only. Focus on filled buttons needs an offset or dual contrasting ring. Do not reduce opacity indiscriminately. Use an accessible syntax palette on code-bg: keyword #C4B5FD, string #86EFAC, comment #A1A1AA, number #FDE68A, function #93C5FD. Charts: primary first, distinguish series with labels, dash/pattern and markers; proposed secondary colors light #0F766E / #854D0E / #475569 and dark #5EEAD4 / #FDE68A / #CBD5E1. Chart legends and data tables are required; do not depend on color alone.

Approved direction's selected contrast checks: primary white text 6.36:1, light accent on canvas 6.09:1, light muted on canvas 5.77:1, dark accent on canvas 8.15:1, dark muted on surface 6.70:1, light control on canvas 4.48:1, dark control on elevated 4.70:1. Verify all new pairs, adjacent backgrounds, overlay states, charts and focus in rendered screens.

## 4. Typography

| Role | Family | Desktop / mobile size | Line height | Weight |
|---|---|---|---|---|
| Masthead | Source Serif 4 | 48–56 / 36px | 1.12–1.2 | 600 |
| Article H1 | Source Serif 4 | 48 / 32–36px | 1.15–1.25 | 600 |
| Editorial H2 | Source Serif 4 | 28–32 / 24px | 1.3 | 600 |
| Editorial H3 | Source Serif 4 | 22–24 / 20–22px | 1.35 | 600 |
| Article prose | Source Serif 4 | 19 / 18px | 1.7 | 400 |
| Article card heading | Source Serif 4 | 20–24 / 20–22px | 1.3 | 600 |
| Studio page H1 | Geist | 28–32 / 24px | 1.25 | 600 |
| UI section | Geist | 18–24 / 18–20px | 1.35 | 600 |
| UI body | Geist | 14–16 / 14–16px | 1.5 | 400 |
| Label / button | Geist | 14 / 14–16px | 1.4 | 500–600 |
| Metadata | Geist | 12–14 / 12–14px | 1.5 | 400–500 |
| Code | Geist Mono | 14 / 13–14px | 1.65 | 400 |

Use relative units, natural wrap and appropriate fallback fonts. Touch form inputs 16px minimum. Use tabular numerals for metrics/dates when aligning columns. Prose max 70ch, verify real 60–75-character measure with the actual serif. Paragraph spacing ~1em; headings have more space above than below. Keep readable link states and semantic heading hierarchy. No letter-spaced all caps for long phrases; optional small editorial labels only. Limit font weights and load only required subsets; verify font licensing and fallback behavior.

## 5. Layout, spacing and adaptive shells

4px base, preferred 8px rhythm: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96, 128. Control radius 6–8px; image radius 8px; panel 8–12px. Subtle 1px borders; overlay shadow only (proposed 0 12px 36px rgba(0,0,0,.12) light, .35 dark). No fixed-height cards that clip content.

| Layout token | Value / rule |
|---|---|
| Public outer width | 1280px max |
| Article outer / prose | 1440px max / 70ch max |
| Library | 1080px max |
| Focused form | 480px max; up to 640px if justified |
| Public header | 72px desktop / 60px mobile minimum |
| Studio top bar | 64px minimum |
| Studio sidebar | 248px expanded, 72px collapsed; drawer up to 320px |
| Standard / compact desktop controls | 40px / 32px minimum, compact only in dense contexts |
| Touch controls | Prefer 44–48px |
| Table row | 44–52px baseline, natural growth |
| Gutters | 12–16px at 320; 16px at 390; 24px at 768; 32–48px at 1280–1440 |
| Reference canvases | 1440×900, 390×844, 768×1024 |

Proposed adaptive bands (content may trigger earlier): <640 single column, 640–1023 tablet grid/compact nav, 1024–1279 expanded content with collapsible Studio navigation, ≥1280 full desktop shell. TOC appears only when prose measure and side space remain comfortable. Public cards 1/2/3 columns depending on available width; featured image/text stacks on narrow widths. Public header Articles, Topics, Series, About, search, theme and account; mobile drawer for overflow. Footer groups newsletter, help, contact, support and legal. Authenticated account menu links Library and sign-out, Studio for authorized admin. No role elevation control.

Library: compact local tabs/nav, not KPI dashboard. Studio: Overview, Publishing, Organization, Media, Community, Newsletter, Analytics, Settings. Nested routes stay under these groups. Studio sidebar drawer on small screens with focus return, clear selected item and breadcrumbs where useful. Editor has centered prose and optional settings panel; narrow layout moves settings to accessible drawer and retains save/preview/publish. Tables use priority columns or scoped horizontal scroll, never hide essential actions. Mobile safe areas, soft keyboard, landscape, scroll ownership and focus must work. Verify widths 320/390/768/1024/1280/1440/1920/2560, breakpoint edges, 200% text, 400% zoom/reflow where applicable; no global overflow masking.

## 6. Component library contract

Use shadcn/ui primitives and Lucide icons, customized to tokens. Each board should show representative light/dark and responsive variants, not every state multiplied into every page. Standard interactive states: default, hover (pointer only), focus-visible, pressed, selected, disabled, busy, success/error as applicable. Disabled controls explain prerequisites when helpful; busy controls prevent accidental duplicate actions without suppressing accessible feedback.

| Component family | Required variants and rules |
|---|---|
| Buttons | Primary, outline, ghost, destructive, icon-only; label + icon when useful; 40px normal, 44–48px touch; spinner retains label/width, no fake completion |
| Inputs | Persistent labels, hint, required/optional, normal/focus/invalid/disabled/read-only; email/password/search/textarea, reveal password, appropriate autofill; errors inline and summary for longer forms |
| Selection | Checkbox, radio, switch, select, combobox, multi-tag picker, date/time and timezone picker; keyboard navigation and explicit selected state |
| Navigation | Header, footer, account menu, breadcrumb, tabs, sidebar and drawer; active state text + indicator; not every item needs a card |
| Overlays | Dialog for explicit decision, popover for quick choices, drawer for contextual details, full screen if needed; trap focus in modal, return focus, Escape where safe |
| Feedback | Inline error, alert, toast, status chip, skeleton, progress, empty/error state; announcements for meaningful changes; toast never sole record of a critical outcome |
| Editorial cards | Featured, standard, compact, text-only; title semantic link, optional separate bookmark control (no nested buttons); image ratios proposed 4:3 featured, 16:10 cards; metadata concise |
| Article blocks | Prose, headings/anchors, links, lists, images/captions, code/copy, blockquote, table with scoped overflow, note/tip/warning/info callout; no uncontrolled embeds |
| Article utilities | Reading progress (long content), heading TOC, share/copy, likes, bookmark, series prev/next, related; no redundant floating rails |
| Discussion | Composer, root/reply, author badge, own pending/rejected state, visible old text + private pending edit, removed placeholder, reaction, pin/report; two visible levels |
| Personal lists | Saved/liked/history compact rows; unavailable item state, remove action, privacy opt-in and clear controls; notification unread marker and safe destination |
| Data tables | Search, bounded filters, sort, pagination, row menu, status, empty/loading/error; no bulk action invented; compact table with accessible headers |
| Metrics | KPI with date context, trend chart, legend, data table/summary, no-data and zero distinguish; do not invent percentages or unique-visitor measures |
| Editor | Formatting toolbar, keyboard shortcuts, media picker, title/excerpt, content, version-aware save indicator, metadata panel, preview, publish/schedule, revisions and AI output preview |
| Uploads | File picker/drop area (keyboard alternative), limits, progress, processing/ready/failed, retry/remove; avatar 2MB and article 10MB per proposed SDD; only JPEG/PNG/WebP/AVIF |
| Security | Password reveal, verification link feedback, TOTP entry (paste supported), recovery code copy/download where approved, reauthentication challenge, session list |
| Newsletter | Subscription consent, pending/confirmed/unsubscribe, campaign preview/test/dispatch, immutable sent status, accepted/delivered/failed/unknown distinctions |

## 7. Interaction patterns and trust

- Authentication: guest actions preserve safe intended destination; reading never gated. Generic verification/recovery acknowledgment, no account enumeration. Studio requires MFA; no access before verified challenge. Keep recovery codes and secrets out of regular UI/logs. Recovery screens are not marketing pages.
- Draft save: idle autosave ~2s; show Unsaved changes → Saving → Saved only on server confirmation. On 409 preserve local edits and offer compare/reload/copy/retry; no overwrite. Warn when leaving unsaved work. Offline is explicit, never claim offline sync.
- Publishing: lifecycle (active/archived/trashed), live revision and schedule are separate. Show Published + unpublished changes or Published + scheduled update as appropriate. Preview marked Private draft. Scheduling shows timezone and selected immutable revision, later edits do not alter schedule. Confirm publish/unpublish/archive/trash; restored items are non-public drafts. Permanent delete is separate, reauth and dependency check; 30-day trash policy.
- AI: admin-only contextual task selection, progress, preview/diff, explicit accept/reject; no automatic write or publish. Stale selection/version keeps both outputs safely. No chat widget or RAG.
- Media: private draft assets remain private; show processing, ready, failure and reference-blocked deletion, not a public CDN link for unpublished images.
- Comments: guest read-only; unverified readers receive verification guidance. First approved comment establishes trust, pending stays private. Material edits re-reviewed with previous approved text visible publicly; explain status to author. Report identity not public; no reader access to others’ private info.
- History: disabled by default, clear consent; disable stops new collection, clear is separate. Own history never shown in Studio. Show 180-day retention from approved defaults. Confirm destructive data/account deletion; show processing and completion truthfully.
- Feedback: private own submissions and admin responses. Status labels Submitted, Under review, Accepted, In progress, Completed/Resolved, Declined; no public voting. Declined terminal unless reopened.
- Newsletter: separate consent, neutral request acknowledgment, explicit confirmation/unsubscribe; no automatic campaign when publishing. Preview/test/confirm eligible audience before dispatch; frozen content/cutoff; cancel unsent only. Accepted ≠ delivered. Unknown delivery requires review, not blind resend.
- Metrics: genuine values, explicit range/timezone, zero vs unavailable; no fake activity, funnels or private reader history.

## 8. Motion and accessibility

Public discovery expression level 2; reading, auth, Library, Studio level 1. CSS first, Motion only where needed. Controls 100–160ms, public hover 120–180ms, menus 150–200ms, dialogs 180–240ms, drawers 200–260ms. Rare noncritical public imagery reveal 320–400ms with 4–12px travel; Studio 0–8px. Reduced motion removes nonessential motion, keeps immediate state feedback. No artificial skeleton delay, parallax, scroll takeover, animated gradient or route entrance gates.

Target WCAG 2.2 AA: normal text ≥4.5:1, large text/applicable nontext ≥3:1; 24×24 CSS px target or valid exception, prefer 44–48 touch. Logical focus order, skip link, visible focus not obscured by sticky UI, semantic HTML, accessible names, correct autofill, keyboard and screen-reader dialogs/tabs/menus, focus restoration, error announcements, alt text and captions, chart equivalent data. Reflow at 320 CSS px with scoped exceptions for intrinsically two-dimensional content. Use labeled statuses, no hover-only access, no text baked into imagery. Avoid CAPTCHA as sole accessibility barrier; use supported accessible abuse controls. Verify both themes and all relevant states with actual rendered UI and manual testing.

## 9. Design boards and handoff

Create DS-01 Brand/tokens/type; DS-02 controls/forms; DS-03 editorial and reading components; DS-04 navigation/shells/responsive; DS-05 tables/filters/metrics; DS-06 overlays/status/system feedback; DS-07 community/library/notifications; DS-08 editor/media/publishing/email patterns. Boards are reusable reference frames; their components feed every screen. Desktop and mobile variants on each board as applicable; tablet shell demonstration. Primary templates in both light/dark and mobile/desktop; prioritize selected high-risk states, reuse generic state boards for the rest. Keep naming stable: `ID — Name — Desktop/Mobile/Tablet — Light/Dark — State`. No mixing themes inside one product frame.

Handoff must record component tokens, route, role, state, accessibility notes, responsive behavior, data dependencies and outstanding issues. Use companion Screen Inventory as checklist; compare designs against PRD and SDD before coding. Actual mockups, vector logo assets, font rendering, provider flows and browser accessibility tests are not produced by this document.
