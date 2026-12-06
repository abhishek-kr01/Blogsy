# M1A design system implementation

M1A builds on the approved `b8cd3ab` foundation and the later `955d68d` Vercel branch policy. It stays on local `dev`. The design system uses the existing Next.js, Tailwind, shadcn-compatible utility patterns, Lucide and next-themes.

## Component and reference mapping

[Approved Stitch project](https://stitch.google.com/projects/9721708392284418396). The 34 DS boards and nine supplementary frames listed below were accessed through their HTML exports. The connector returned no screenshot resource for individual screens. Frame dimensions below describe full boards and can exceed the browser viewport height. DS-04 supplies the two tablet variants.

| Module | Components                                                                                                                                  | Implementation destination                                                        |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| DS-01  | Color, focus, spacing, radii, type, theme, container widths                                                                                 | `app/globals.css`, `app/design-system.css`, `components/theme.tsx`                |
| DS-02  | Button and icon button, input, password, search, textarea, field, choices, select, native suggestions and dates                             | `components/ui/button.tsx`, `fields.tsx`, `password-input.tsx`                    |
| DS-03  | Article variants, series, metadata, topics, prose, quote, code, image, callout, TOC and reading utilities                                   | `components/editorial/article-card.tsx`, `reading.tsx`                            |
| DS-04  | Active links, breadcrumb, tabs, avatar, account popover, theme and responsive sheet                                                         | `components/shared/navigation.tsx`, `ui/tabs.tsx`, `ui/overlays.tsx`, `theme.tsx` |
| DS-05  | Semantic scrollable table, sortable header, selection, search, filter chip, pagination, metric, chart specimen                              | `components/ui/data.tsx`, `ui/feedback.tsx`                                       |
| DS-06  | Dialog, destructive confirmation, sheet, popover, tooltip, alert, toast, spinner, skeleton, progress and empty/error states                 | `components/ui/overlays.tsx`, `ui/feedback.tsx`                                   |
| DS-07  | Reader identity, bounded replies, author and pending indicators, composer primitives, reactions, saved rows and notifications               | `components/shared/community.tsx`, `ui/fields.tsx`                                |
| DS-08  | Formatting controls, draft and save states, metadata fields, media, upload progress, revisions, publish confirmation and suggestion preview | `components/editorial/workspace.tsx`, `ui/fields.tsx`, `ui/overlays.tsx`          |

| Module  | Stitch frame and appearance                           | Screen ID                   | Frame       |
| ------- | ----------------------------------------------------- | --------------------------- | ----------- |
| DS-01   | Brand Foundations — Desktop — Light                   | `node_15280647140002101060` | 1440 × 2724 |
| DS-01   | Brand Foundations — Desktop — Dark                    | `node_17516096794085187790` | 1440 × 2724 |
| DS-01   | Brand Foundations — Mobile — Light                    | `node_10447082856654338547` | 390 × 1465  |
| DS-01   | Brand Foundations — Mobile — Dark                     | `node_9710734600986049291`  | 390 × 1465  |
| DS-02   | Controls & Forms — Desktop — Light                    | `node_733819193425569751`   | 1440 × 1879 |
| DS-02   | Controls & Forms — Desktop — Dark                     | `node_11540939858541170108` | 1440 × 1879 |
| DS-02   | Controls & Forms — Mobile — Light                     | `node_3721459368788782948`  | 390 × 1215  |
| DS-02   | Controls & Forms — Mobile — Dark                      | `node_8261081312365749744`  | 390 × 1215  |
| DS-03   | Editorial & Reading Components — Desktop — Light      | `node_10726762127631561773` | 1440 × 3481 |
| DS-03   | Editorial & Reading Components — Desktop — Dark       | `node_17587502173591369542` | 1440 × 3481 |
| DS-03   | Editorial & Reading Components — Mobile — Light       | `node_6756119429965083052`  | 390 × 1313  |
| DS-03   | Editorial & Reading Components — Mobile — Dark        | `node_8538040124260719535`  | 390 × 1313  |
| DS-04   | Navigation & Responsive Shells — Desktop — Light      | `node_5088276949971523287`  | 1440 × 2069 |
| DS-04   | Navigation & Responsive Shells — Desktop — Dark       | `node_11010214346469400246` | 1440 × 2069 |
| DS-04   | Navigation & Responsive Shells — Tablet — Light       | `node_14968685358186436809` | 768 × 1111  |
| DS-04   | Navigation & Responsive Shells — Tablet — Dark        | `node_10784520353445190928` | 768 × 1111  |
| DS-04   | Navigation & Responsive Shells — Mobile — Light       | `node_7554014142990472829`  | 390 × 1276  |
| DS-04   | Navigation & Responsive Shells — Mobile — Dark        | `node_10702419578574791726` | 390 × 1276  |
| DS-05   | Tables, Filters & Metrics — Desktop — Light           | `node_4621908416768193969`  | 1280 × 3700 |
| DS-05   | Tables, Filters & Metrics — Desktop — Dark            | `node_6195282389557611810`  | 1280 × 3700 |
| DS-05   | Tables, Filters & Metrics — Mobile — Light            | `node_11848092403311437761` | 390 × 1760  |
| DS-05   | Tables, Filters & Metrics — Mobile — Dark             | `node_7057335975589099739`  | 390 × 1760  |
| DS-06   | Overlays & System Feedback — Desktop — Light          | `node_6847456492831688268`  | 1280 × 2647 |
| DS-06   | Overlays & System Feedback — Desktop — Dark           | `node_7535981517551770795`  | 1280 × 2647 |
| DS-06   | Overlays & System Feedback — Mobile — Light           | `node_11877902801933455678` | 390 × 1421  |
| DS-06   | Overlays & System Feedback — Mobile — Dark            | `node_11069620289889078711` | 390 × 1421  |
| DS-07   | Community, Library & Notifications — Desktop — Light  | `node_7765001904570139216`  | 1280 × 1832 |
| DS-07   | Community, Library & Notifications — Desktop — Dark   | `node_5343508588107157747`  | 1280 × 1832 |
| DS-07   | Community, Library & Notifications — Mobile — Light   | `node_6975482075754683598`  | 390 × 1137  |
| DS-07   | Community, Library & Notifications — Mobile — Dark    | `node_14567614708657769517` | 390 × 1137  |
| DS-08   | Editor, Media & Publishing Patterns — Desktop — Light | `node_16127073409686971184` | 1280 × 2087 |
| DS-08   | Editor, Media & Publishing Patterns — Desktop — Dark  | `node_16979607578508421584` | 1280 × 2087 |
| DS-08   | Editor, Media & Publishing Patterns — Mobile — Light  | `node_9561853293948138921`  | 390 × 1056  |
| DS-08   | Editor, Media & Publishing Patterns — Mobile — Dark   | `node_7691629566170303276`  | 390 × 1056  |
| PUB-01  | Homepage — Desktop — Light                            | `node_13998680456616849111` | 1280 × 2358 |
| ART-01  | Article Reading — Desktop — Light                     | `node_7002865464013341671`  | 1280 × 4840 |
| ART-02  | Article Utilities & Interactions — Desktop — Light    | `node_1699847765767145383`  | 1280 × 1764 |
| AUTH-01 | Sign In — Normal — Desktop — Light                    | `node_1647034157654701830`  | 1280 × 1024 |
| AUTH-02 | Sign Up — Normal — Desktop — Light                    | `node_1253795189283988366`  | 1280 × 1024 |
| COM-01  | Discussion Guest — Desktop — Light                    | `node_17003184239934264069` | 1280 × 1024 |
| LIB-02  | Saved Articles — Desktop — Light                      | `node_9292564689515972167`  | 1280 × 1638 |
| STD-01  | Studio Overview — Desktop — Light                     | `node_3957086321119630536`  | 1280 × 1296 |
| EDT-02  | New Article Empty — Desktop — Light                   | `node_16959710404400130029` | 1280 × 1024 |

## Usage

Use `ds-container` with the named width tokens as needed and the `ds-*` type roles on semantic elements. Tailwind utilities handle layout and spacing. The inherited light/dark variables feed both Tailwind and component CSS. Geist and Geist Mono are local Next font assets and Source Serif 4 is bundled locally from Fontsource.

Use `Field` with a stable input ID. Connect messages with `aria-describedby` using the field's `-hint` and `-error` suffixes, and set `aria-invalid` when an error is present. Use native dates, times and select options. Checkbox groups support bounded choices, and `ComboInput` uses native datalist suggestions. Use explicit names on `IconButton`. Loading buttons retain the label's width and accessible name.

Use `Dialog` for modal interactions, its sheet variant for narrow layouts, and `Popover` for small nonmodal groups. Supply descriptive text and meaningful statuses from caller state. Publication, moderation, suggestions, and metrics use caller-provided data. The local gallery contains illustrative examples only.

## Design decisions and scope

Some Stitch HTML palettes differ from the approved written token system, particularly secondary surfaces and success/warning backgrounds. The written core colors take precedence. The supplemental light disabled text was darkened from `#6E6E76` to `#686870` after measurement. Its contrast on the approved disabled background increased from 4.27:1 to 4.67:1. Filled destructive buttons use a derived foreground that passed the contrast check in each theme.

The local gallery puts related specimens together. It uses the reference's indigo actions and selected states, fine borders, reading hierarchy, and stacked mobile confirmation actions. It reuses an existing local editorial image and uses native input, date picker, and overlay behavior. Stitch's individual screenshots were unavailable through the connector. All 34 exported design-system boards were rendered locally for visual inspection with remote fonts and images suppressed. Comparing those renders to the implementation establishes visual direction and responsive structure. Exact image composition, typography rendering in the reference, and custom picker appearance remain comparison limits.

Full public, reader, and Studio shells belong to M1B. Feature milestones own authentication, publishing, editor integration, scheduling/timezones, pickers backed by service data, revision restores, storage, analytics, notification delivery, and community persistence. The chart specimen demonstrates a labeled chart and text values without a runtime chart package. A richer multi-tag picker, configurable toast queue, and editor integrations can be assessed when their features introduce concrete needs.

## Local showcase and verification

Run `npm run dev`, then open `http://localhost:3000/design-system`. The route uses a development-only import. Use the Theme selector to switch between light, dark, and system appearance.

- Chromium checked both themes at 320, 390, 768, 1024, 1280, 1440, 1920, and 2560 CSS pixels. It found no page-level horizontal overflow. The test also checked 200% text sizing, 18/19px reading type, local font loading, and readable fallbacks with font requests blocked.
- Four axe scans passed at 390 and 1440 widths across light and dark. Tests exercised field labels and validation, switch keyboard operation, native dialog focus and Escape restoration, tab arrow navigation, overlay dismissal on navigation, tooltip hover and keyboard dismissal, static and announced statuses, table sorting, and reduced motion. The results establish coverage of these specimens. Cross-browser and manual assistive-technology checks remain open, including native datalist, date/time inputs, and overlay announcements.
- The production build served the existing home SSR and Express health endpoints. The showcase returned 404, the fixture text was absent from production bundles, and the production process shut down with exit 0 and released its listener. A separate development probe opened a real browser Fast Refresh socket on the showcase and verified that shutdown closed the socket and exited 0.
- The local suite passed 42 unit tests, 8 integration tests with disposable loopback MongoDB, and 12 Chromium tests. Clean `npm ci`, Prettier, ESLint, strict TypeScript, and the production build passed. npm audit reported zero vulnerabilities. The only dependency addition is the test-only `axe-core@4.14.1`.

Six full-page screenshots at 390 × 844, 768 × 1024, and 1440 × 900 in both themes are in the ignored `test-results/m1a-review/` directory. The rendered Stitch reference crops are in the ignored `.pw-browsers/stitch-reference/` directory. Playwright can recreate the implementation captures when run locally.

## Review approval

The local review is approved. It resolved three P2 findings covering tooltip dismissal and narrow-screen fit, overlay dismissal on navigation, and support for caller styling on the password field. The full regression suite passed after the fixes.

M1A is complete. Foundation CI passed on [`14f0281`](https://github.com/abhishek-kr01/Blogsy/commit/14f02811c55a8de150c1731d5b33c2ae71074b8f), including clean installation, Gitleaks, dependency audit, Prettier, ESLint, strict TypeScript, unit and integration tests, the production build, and Playwright Chromium. [Hosted run](https://github.com/abhishek-kr01/Blogsy/actions/runs/47377026689)
