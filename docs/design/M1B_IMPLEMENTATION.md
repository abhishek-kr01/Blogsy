# M1B application shells

M1B starts from approved `dev` commit `57825ba6ea41b30b6002be53c4ef134787dba853`. Next.js route groups own layout. The root keeps the fonts, theme provider, metadata, and skip link. Express still owns the HTTP listener, operational endpoints, and API prefix.

## Route map

| Routes                                                                                                                                                | Shell and availability                                                                                                                   |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                                                                                                                                                   | Public header, content region, and grouped footer. The existing server-rendered publication heading and optimized image remain wired.    |
| `/articles`, `/topics`, `/series`, `/about`, `/search`, `/newsletter`, `/support`, `/contact`, `/help`, `/privacy`, `/terms`, `/community-guidelines` | One allowlisted public route presents the destination and an explicit unavailable message. Unknown paths return a 404.                   |
| `/sign-in`, `/sign-up`                                                                                                                                | Reader auth shell with desktop editorial panel, mobile header, and legal links. Public layout placeholders without authentication forms. |
| `/my-library` and approved subsections                                                                                                                | Development-only reader workspace with the shared header, account and notification presentation, and 1080px secondary navigation.        |
| `/studio`, `/studio/articles`                                                                                                                         | Development-only Studio overview and publishing navigation. The six future primary destinations are labeled and inactive.                |
| `/studio/sign-in`, `/studio/mfa`                                                                                                                      | Separate centered administrator identity shell. Sign-in is a public unavailable placeholder. MFA layout is development-only.             |
| `/studio/articles/new`, `/studio/articles/[id]/edit`                                                                                                  | Development-only writing workspace. The edit specimen accepts only `layout-example`.                                                     |
| `/studio/articles/[id]/preview`                                                                                                                       | Development-only compact toolbar and editorial reading region. The specimen accepts only `layout-example` and has no draft content.      |
| `/design-system`                                                                                                                                      | Existing development-only M1A showcase.                                                                                                  |

Production compilation eliminates the development-only shell imports. The protected route branches return 404 in production instead of establishing any authentication bypass. Reader and Studio identity layout responses use dynamic rendering to avoid public caching. No real authenticated header is rendered on a public route.

Before enabling these routes in production, M2 must authorize the reader and check resource ownership for Library routes. Studio, editor, and private preview routes require an MFA-verified administrator session. The MFA challenge has its own restricted state. Apply these checks on the server before loading private data or rendering protected content.

## References

The [approved Stitch project](https://stitch.google.com/projects/9721708392284418396) supplied HTML exports through the authorized connector. The connector did not expose original screenshot files for these frames. Representative exports were rendered locally with remote fonts and images suppressed. The frame IDs below identify the inspected exports.

| Board   | Implementation mapping                                                  | Inspected frames                                                                                                                                                                                    |
| ------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DS-01   | Wordmark and serif identity                                             | desktop light `node_15280647140002101060`, mobile dark `node_9710734600986049291`                                                                                                                   |
| DS-04   | Public header/footer and drawer, Library width, Studio rail and sidebar | desktop light `node_5088276949971523287`, tablet light `node_14968685358186436809`, tablet dark `node_10784520353445190928`, mobile dark `node_10702419578574791726`                                |
| DS-06   | Native drawer and bottom-sheet composition                              | desktop light `node_6847456492831688268`, mobile dark `node_11069620289889078711`                                                                                                                   |
| PUB-01  | Public navigation and footer groups                                     | desktop light `node_13998680456616849111`, mobile dark `node_8503989372803237126`, desktop dark `node_8846940669004875`, mobile light `node_2197440509043499086`                                    |
| ART-01  | Public reading width reused for preview                                 | desktop light `node_7002865464013341671`, mobile dark `node_5575599736735628569`                                                                                                                    |
| AUTH-01 | Reader sign-in layout                                                   | desktop light `node_1647034157654701830`, mobile dark `node_13879095051664466982`, desktop dark `node_2511811511725296284`, mobile light `node_7335482937674501420`                                 |
| AUTH-02 | Reader sign-up layout                                                   | desktop light `node_1253795189283988366`, mobile dark `node_5334509831728689390`                                                                                                                    |
| LIB-02  | Reader header and secondary navigation                                  | desktop light `node_9292564689515972167`, mobile dark `node_18075158044119623305`                                                                                                                   |
| STD-01  | Studio sidebar and responsive top bar                                   | desktop light `node_3957086321119630536`, mobile dark `node_12958032708341007244`, desktop dark `node_15943290262218278809`, mobile light `node_7069859023242721611`                                |
| EDT-02  | New article workspace and settings panel                                | empty desktop light `node_16959710404400130029`, empty mobile dark `node_13526921824335613370`, settings desktop light `node_8730562599603404656`, settings mobile dark `node_11629373229581089166` |
| EDT-03  | Dedicated edit workspace                                                | desktop light `node_13438329943595377076`, mobile dark `node_4156928502409659660`                                                                                                                   |
| EDT-04  | Compact private preview toolbar and reading region                      | desktop light `node_18408018242499206370`, mobile dark `node_1631806842735404689`                                                                                                                   |
| SEC-01  | Centered Studio sign-in layout                                          | desktop light `node_8026749660606499383`, mobile dark `node_12933196967606678961`                                                                                                                   |
| SEC-02  | Focused Studio challenge layout                                         | desktop light `node_1278570488312500524`, mobile dark `node_8152852666978976386`                                                                                                                    |

The written SDD route names take precedence. Stitch calls the edit and preview screen families EDT-03 and EDT-04, while the written screen inventory groups editing under EDT-02 and private preview under EDT-03. Mobile footer links reflow into groups so all requested links remain available. RSS, feature pages, article content, charts, identity forms, and policy copy remain deferred. The editorial auth panel uses the approved text-led placement without the featured essay. The editor shows disabled actions and a writing region. The preview shows an empty reading region and private-preview status. Typography and imagery could not be compared exactly against the exported references.

## Components and behavior

- Public header, footer, and reader account presentation share the publication link set. Destination selection closes the native drawer. Studio has a 248px desktop sidebar, a 72px collapsed rail, and a tablet rail with a drawer trigger. Phones use the drawer alone. The drawer is 320px wide where space permits. Collapse remains local UI state.
- My Library wraps the secondary links to fit. The editor settings panel collapses on desktop and opens as a native sheet on smaller layouts. The reader and administrator authentication layouts use the existing theme selector and focused width tokens.
- The shells reuse the M1A dialog, popover, navigation link, breadcrumb, theme selector, status, form fields, and formatting bar. The dialog adds an icon trigger and a leading drawer variant. No dependency or persistence mechanism is added.

## Verification

- Prettier, ESLint, strict TypeScript, and the production build passed. npm audit reported zero vulnerabilities.
- The local suite passed 42 unit tests, 8 integration tests with disposable loopback MongoDB, and 21 Chromium tests. The 21 browser tests include nine M1B tests and the M0/M1A regressions. Eight M1B axe scans and four M1A axe scans passed.
- Chromium checked light and dark at 320, 390, 768, 1024, 1280, 1440, 1920, and 2560 CSS pixels. It also checked 200% text sizing at 320px, long breadcrumbs, theme persistence, keyboard focus, Escape and focus return, active navigation, drawer width, sidebar collapse, and the editor settings sheet. The 31 representative screenshot files are in the ignored `test-results/m1b-review/` directory.
- The local production build served the homepage and identity placeholders. Identity responses used `no-store`. Liveness returned 200 and readiness returned 503 with MongoDB deliberately unconfigured. The private specimen routes and M1A showcase returned 404. Fixture markers were absent from the server runtime and browser bundles. Direct HTTP requests for a sampled server-only source map returned 404. Graceful shutdown exited 0 and released the listener.

Cross-browser and manual screen-reader verification remain pending, including native controls and overlay announcements. Hosted CI on the M1B changes awaits review and commit.

The final review covered the complete diff, 38 Stitch exports, and 31 implementation captures. It found no actionable issues. The application and test code remain as verified in the local regression run. Hosted Foundation CI is the remaining milestone gate.

M1C owns complete public and identity presentation. M2 owns real identity, authorization, sessions, and challenge enforcement. Publishing, editing, storage, and reader activity remain in their assigned feature milestones.
