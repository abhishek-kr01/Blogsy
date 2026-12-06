# M1C experience integration

M1C starts from approved `dev` commit `226f020f29db7170572c9d77195338fbad1f7f5b`. The existing Express and Next.js architecture, route groups, theme provider and deployment workflow remain in place. The reviewed implementation is in [`641ead6`](https://github.com/abhishek-kr01/Blogsy/commit/641ead6272d813444fc1040df7e5ff8ef4e7df78).

## Route availability

| Surface                                   | Production                                                                                  | Local development                                                                                                         |
| ----------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Homepage `/`                              | Publication identity and truthful fresh state. Newsletter subscription is disabled.         | Add `?specimen=populated` for a featured article, latest stories, topic and series sections.                              |
| `/articles` and `/search`                 | Empty collection and unavailable search. Disabled inputs.                                   | Illustrative cards, local filter and sort by query string, pagination, and loading, empty, failure and no-match states.   |
| `/articles/[slug]`                        | 404 for missing and private content alike.                                                  | Rich article, short no-cover articles, contents, related reading, author and discussion states.                           |
| `/sign-in`, `/sign-up`, `/studio/sign-in` | Labeled disabled presentation with explicit availability copy and no credential submission. | Client-side validation, password visibility, loading, generic failure and registration verification-pending specimens.    |
| `/studio/mfa`                             | 404.                                                                                        | Code entry, validation, invalid and expired states, recovery-code presentation.                                           |
| `/my-library`, `/my-library/saved`        | 404.                                                                                        | Reader shell, saved rows, unavailable items, empty, loading and retrieval failure.                                        |
| `/studio` and dedicated article routes    | 404.                                                                                        | Fresh and populated overview, writing area, settings sheet, editor state and private draft or published-version specimen. |
| `/design-system/experience`               | 404.                                                                                        | Index of M1C specimens and shared access, session and connection feedback.                                                |
| Unknown routes                            | 404 with recovery links.                                                                    | Same behavior.                                                                                                            |

Authentication specimens do not send account data or create users, cookies, sessions or verification tokens. M2 is responsible for server-side identity, reader ownership, Studio MFA, and restricted challenges. Publishing, search indexing, analytics, newsletter delivery, reader actions and persistence stay with their scheduled milestones.

The pages compose M1A article and series cards, article metadata, contents, editorial prose, figures, code blocks, tables, feedback states, form controls, saved rows, comments, and save indicators. They use the existing M1B public, authentication, Library, Studio, editor and preview shells. Development-only route branches load fixture modules on demand. The production identity routes reuse the credential fields with disabled controls.

## Stitch reference mapping

Reviewed 130 authorized HTML exports from the [approved Stitch project](https://stitch.google.com/projects/9721708392284418396). Original screenshot files were unavailable through the connector. Representative HTML was rendered locally with remote imagery and fonts suppressed. The written route map remains authoritative where screen labels differ.

| Board   | Implementation mapping                            | Inspected exports                                                                                                                                                                                     |
| ------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DS-01   | Wordmark, type and token foundation               | Desktop Light `node_15280647140002101060`, Mobile Dark `node_9710734600986049291`                                                                                                                     |
| DS-02   | Filters and identity controls                     | Desktop Light `node_733819193425569751`, Mobile Dark `node_8261081312365749744`                                                                                                                       |
| DS-03   | Article cards, prose and tables                   | Desktop Light `node_10726762127631561773`, Mobile Dark `node_8538040124260719535`                                                                                                                     |
| DS-04   | Inherited public, Library and Studio navigation   | Desktop Light `node_5088276949971523287`, Mobile Dark `node_10702419578574791726`, Tablet Light `node_14968685358186436809`                                                                           |
| DS-05   | Studio metrics and tabular reading content        | Desktop Light `node_4621908416768193969`, Mobile Dark `node_7057335975589099739`                                                                                                                      |
| DS-06   | Shared feedback and editor sheet                  | Desktop Light `node_6847456492831688268`, Mobile Dark `node_11069620289889078711`                                                                                                                     |
| DS-07   | Saved rows and discussion threads                 | Desktop Light `node_7765001904570139216`, Mobile Dark `node_14567614708657769517`                                                                                                                     |
| DS-08   | Editor toolbar, draft and save state              | Desktop Light `node_16127073409686971184`, Mobile Dark `node_7691629566170303276`                                                                                                                     |
| PUB-01  | Fresh and populated homepage                      | Desktop Light `node_7954790955633465919`, Mobile Dark `node_11266351668228432282`, Desktop Light `node_13998680456616849111`                                                                          |
| PUB-02  | Articles directory, filters and tablet collection | Desktop Light Populated `node_7660108680760752317`, Mobile Dark Populated `node_7880156743403179558`, Tablet Light Populated Tablet `node_14987285764716739268`                                       |
| PUB-03  | Search prompt and collection states               | Desktop Light Initial Query `node_6477274534435809236`, Mobile Dark Initial Query `node_11656367664325244829`                                                                                         |
| ART-01  | Reading layout and rich content                   | Desktop Light `node_7002865464013341671`, Mobile Dark `node_5575599736735628569`                                                                                                                      |
| ART-02  | Contents and action row                           | Desktop Light `node_1699847765767145383`, Mobile Dark `node_17370450117547662338`                                                                                                                     |
| AUTH-01 | Reader sign-in                                    | Desktop Light `node_1647034157654701830`, Mobile Dark `node_13879095051664466982`                                                                                                                     |
| AUTH-02 | Reader registration and verification pending      | Desktop Light `node_1253795189283988366`, Mobile Dark `node_5334509831728689390`, Desktop Light `node_11725363271788092700`                                                                           |
| LIB-01  | Library overview                                  | Desktop Light Fresh Library `node_8695167227031447017`, Mobile Dark Populated Library `node_7022758897710556166`, Tablet Light Adaptation `node_4471169447645455036`                                  |
| LIB-02  | Saved articles                                    | Desktop Light `node_9292564689515972167`, Mobile Dark `node_18075158044119623305`                                                                                                                     |
| COM-01  | Guest and pending discussion                      | Desktop Light `node_17003184239934264069`, Mobile Dark `node_9793726333733546868`, Desktop Light `node_3445589405990090172`                                                                           |
| STD-01  | Fresh and populated Studio overview               | Desktop Light `node_3957086321119630536`, Mobile Dark `node_12958032708341007244`, Desktop Light `node_15445998145605339867`                                                                          |
| EDT-02  | Empty editor                                      | Desktop Light `node_16959710404400130029`, Mobile Dark `node_13526921824335613370`                                                                                                                    |
| EDT-03  | Draft changes on a published article              | Desktop Light `node_1767515231498482639`, Mobile Dark `node_11197733987012603185`                                                                                                                     |
| EDT-04  | Private preview                                   | Desktop Light `node_18408018242499206370`, Mobile Dark `node_1631806842735404689`                                                                                                                     |
| SEC-01  | Administrator sign-in                             | Desktop Light `node_8026749660606499383`, Mobile Dark `node_12933196967606678961`                                                                                                                     |
| SEC-02  | MFA and challenge states                          | Desktop Light `node_1278570488312500524`, Mobile Dark `node_8152852666978976386`, Desktop Light `node_13623120570987364620`                                                                           |
| SYS-01  | Not found and unavailable                         | Desktop Light Public Not Found `node_16170306711461655927`, Mobile Dark Public Not Found `node_3608388510044307842`                                                                                   |
| SYS-02  | Restricted and expired states                     | Desktop Light Guest Authentication Required `node_12422741680439692507`, Mobile Dark Guest Authentication Required `node_12256342279870779927`                                                        |
| SYS-03  | Validation and failure presentation               | Desktop Light 422 Inline Validation `node_8770389583822242896`, Mobile Dark 422 Inline Validation `node_6477719852018632134`, Tablet Light 409 Stale Edit Conflict Tablet `node_11114467429379788469` |
| SYS-04  | Loading, skeleton and empty feedback              | Desktop Light Initial Loading Skeleton `node_78370533165259735`, Mobile Dark Initial Loading Skeleton `node_9768700734925289820`                                                                      |

The development homepage uses a small named sample collection. Popular articles remain hidden because no popularity data exists. The published-version preview and draft use different versions of the same illustrative article. The displayed design intentionally omits unsupported controls, invented production content, and real form actions. Windows Playwright WebKit covers the engine on Windows. It does not replace manual Safari or device-specific checks. Exact Stitch typography and imagery could not be compared.

### Complementary theme references

- DS-01 `node_17516096794085187790`, `node_10447082856654338547`
- DS-02 `node_11540939858541170108`, `node_3721459368788782948`
- DS-03 `node_17587502173591369542`, `node_6756119429965083052`
- DS-04 `node_11010214346469400246`, `node_7554014142990472829`, `node_10784520353445190928`
- DS-05 `node_6195282389557611810`, `node_11848092403311437761`
- DS-06 `node_7535981517551770795`, `node_11877902801933455678`
- DS-07 `node_5343508588107157747`, `node_6975482075754683598`
- DS-08 `node_16979607578508421584`, `node_9561853293948138921`
- PUB-01 `node_14826519921154122902`, `node_1735799455553672217`, `node_8846940669004875`
- PUB-02 `node_12223742711077663473`, `node_4563712308197886229`, `node_8832075061289911550`
- PUB-03 `node_13147719278287835467`, `node_15980201642892234682`
- ART-01 `node_8012745549229805840`, `node_1558101273016551130`
- ART-02 `node_1167676409665813306`, `node_2191180462084201759`
- AUTH-01 `node_2511811511725296284`, `node_7335482937674501420`
- AUTH-02 `node_6659865516988038693`, `node_4940014264792144202`, `node_15733609802199367714`
- LIB-01 `node_15614427717601433016`, `node_18104222475619420864`, `node_11989439446655104701`
- LIB-02 `node_16730286062127726821`, `node_9032669082281791086`
- COM-01 `node_15858312187360834895`, `node_2236639281182976125`, `node_1746556875477351939`
- STD-01 `node_15943290262218278809`, `node_7069859023242721611`, `node_6216135203596712875`
- EDT-02 `node_8521980552612117483`, `node_3437119615430395988`
- EDT-03 `node_9362996062168872144`, `node_6361523377334268051`
- EDT-04 `node_16414741482853976060`, `node_11154958078483798694`
- SEC-01 `node_2943517006307566408`, `node_12456252023461638500`
- SEC-02 `node_434949639575147022`, `node_12723836021388940975`, `node_8848611330794483206`
- SYS-01 `node_14531702439939827401`, `node_14562780409882731220`
- SYS-02 `node_2160282455949477662`, `node_12297013582811835353`
- SYS-03 `node_14718252053478406450`, `node_16809359300948585432`, `node_5850989262207961810`
- SYS-04 `node_1209737803436784976`, `node_11242477544972102533`

## Verification

- Prettier, ESLint, strict TypeScript, and the production build passed. The dependency audit returned zero vulnerabilities. No dependency or CI configuration changed.
- The full regression suite passed 42 unit, 8 integration with disposable MongoDB, and 29 Chromium tests. A separate focused run passed four tests each in Chromium, Firefox 159, and WebKit 27.2. This run checked labels, field validation, datalist options and value, date/time values, drawer and popover interaction, tooltip dismissal, focus return, narrow reading layout, and theme persistence. Native picker popup appearance and device input methods were outside automated coverage.
- Chromium checked nine representative experience pages in light and dark at 320, 390, 768, 1024, 1280, 1440, 1920, and 2560 CSS px, plus 200% text sizing at 320 px. All 22 axe scans passed, including 10 M1C scans. The suite also checked keyboard tab navigation, Escape, focus restoration, skip navigation, associated validation errors, reduced motion, and numeric MFA input.
- Twenty-two captures are available in the ignored `test-results/m1c-review/` directory, including desktop light, mobile dark, and tablet readings in both appearances. The reading grid was constrained after the first run exposed page-level overflow from the code block on narrow viewports.
- The local production server started, served the real public and disabled identity states, returned 404 for protected routes and illustrative articles, and excluded fixture markers from browser bundles and server runtime files. Server-only debugging maps can retain source text. Liveness returned 200 and readiness returned the expected 503 with MongoDB deliberately omitted from the production smoke test. Graceful shutdown exited 0 and released the listener.

Manual screen-reader verification remains open because this session could not run and verify a real speech-output interaction. Check announcements, dialog focus, and native pickers with a screen reader and on actual Safari/mobile devices before claiming broader coverage.

## Final review and acceptance

Final review found one P2 identity presentation issue. Validation now associates the error before moving focus, and all development identity forms ask for example values. The browser regression checks the association when focus arrives. The scoped form-status assertion and serial cross-browser run retain the original interaction assertions. No dependencies or structural refactors were needed.

PRD §14 and SDD §19 define the M1 gate as the reviewed design system, responsive shells, routing, shared states, and review of the public, Library, and Studio layouts. The remaining screen-reader, native picker, and actual Safari/mobile-device checks carry forward under PRD NFR-02, TRD §19, and M8 release readiness.

Hosted Foundation CI passed on `641ead6`, including clean installation, Gitleaks, dependency audit, formatting, ESLint, strict TypeScript, unit tests, integration tests, the production build, and Playwright. The test counts above come from local runs. The configured hosted steps all passed. M1A, M1B, M1C, and M1 Experience Foundation are complete. [Hosted Foundation CI](https://github.com/abhishek-kr01/Blogsy/actions/runs/47406439280)

M2 can wire server-side accounts, verification and recovery, then secure sessions, OAuth and Studio MFA. Keep the workspace gates until server-side access and reader ownership checks are in place and covered by negative tests.
