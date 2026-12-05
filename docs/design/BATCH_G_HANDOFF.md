# Blogsy V2 Batch G design-to-development handoff

Audit date **5 December 2026** · [Stitch project 9721708392284418396](https://stitch.google.com/projects/9721708392284418396) · [85-entry design index](BATCH_G_DESIGN_INDEX.md) · [Full frame tracker](BATCH_G_FRAME_TRACKER.csv)

## Executive status

**Inventory verified. Design acceptance remains open.** Stitch returned **4,908 distinct screens** and **4,908 matching canvas instances**, plus one design-system canvas node. Every original ID has at least one mapped design. All **4,500** expanded desktop/mobile titles are present, including **64** conditional publish/update frames. Those are name and existence results.

The audit obtained **1,440** HTML exports, with at least one for every original ID. **201** have explicit content findings recorded in the tracker. **3,468** have metadata only. Stitch exposed no original screenshot resource for any existing screen. Eight representative exports were rendered and visually checked in local Chromium at 1440×900, 768×1024 or 390×844, with external assets blocked and some embedded artwork suppressed. Each sample had a document width equal to its viewport. Exact typography, imagery, interactive behavior and full-canvas visual acceptance remain open.

Stitch produced no verifiable new canvas frame. The post-generation project and screen listings returned all 4,908 original IDs. Their screen records and canvas instance metadata matched the baseline. No owner acceptance was verified at frame level. The repository's milestone approvals concern engineering scope and are linked below.

| Batch | Original IDs | Canvas screens |          Expanded exact-title matches | Tablet screens | Storyboard screens | HTML exports | Content findings |
| ----- | -----------: | -------------: | ------------------------------------: | -------------: | -----------------: | -----------: | ---------------: |
| A     |            8 |             34 |                        Original scope |              2 |                  0 |           34 |                0 |
| B     |           13 |            176 |                        Original scope |              0 |                  0 |          176 |               71 |
| C     |           27 |            732 |                               712/712 |              4 |                 16 |          317 |               41 |
| D     |           10 |            850 |                               820/820 |             10 |                 20 |          143 |               20 |
| E     |           12 |          1,464 | 1,420/1,420 (includes 64 conditional) |             20 |                 24 |          271 |               42 |
| F     |           15 |          1,652 |                           1,548/1,548 |             72 |                 32 |          499 |               27 |

4,796 screens map directly to original IDs, including the 64 supplemental publishing frames. The 112 remaining are identifiable supplemental references, including 92 storyboard screens and 20 separate Batch E tablet screens. The tracker records every stable screen ID. There are zero unmapped frames and zero exact-title collisions. Content-equivalent duplicates or duplicate visuals across the full project remain unverified.

## Inventory and responsive review

- Desktop metadata has 2,400 screens at 1280 px and eight at 1440 px. Mobile has 2,392 screens at 390 px. Tablet has 108 at 768 px. The recorded heights describe full mockups and may exceed the reference viewport. A title/device match alone provides no evidence of behavior at 1440×900, 390×844 or 768×1024. Treat the 1280 px desktop source widths as a reference-size deviation and verify the implemented layouts at the specified sizes.
- A and B have the required title-level baseline references for desktop/mobile and both themes. DS-04 also has two named tablet shell frames. For E, TAB-E01 through TAB-E10 map to the screen families in the tracker. C, D and F use original IDs in their tablet titles. An absent tablet title for an individual workflow does not establish a gap by itself. Review material adaptation against DS-04 and the high-risk flow, starting with ART-02, reader identity, SEC-02, EDT-02 and EDT-04.
- Approved references are the written design system, Stitch asset `assets/canvas_node_node_2512085914417928547`, and DS-01–08. Use lowercase blogsy., Geist for UI, Source Serif 4 for editorial and Geist Mono for code. Use the approved semantic tokens when a generated export diverges. Studio uses the shared sidebar and topbar. Public and Library surfaces use the appropriate DS-04 shell. Design states reuse DS-06 feedback and overlays. [Design system](DESIGN_SYSTEM.md) · [Existing M1A visual review](M1A_IMPLEMENTATION.md)
- Local render sample covers DS-01 brand foundations (`node_15280647140002101060`), DS-04 tablet shell (`node_10784520353445190928`), PUB-01 fresh homepage (`node_7954790955633465919`), AUTH-03 verification (`node_9959414375415337908`), SEC-02 mobile MFA (`node_8152852666978976386`), EDT-04 live update failure (`node_9462460523031932166`), LIB-08 accepted deletion (`node_13577154786575493068`) and SET-04 tablet reconciliation (`node_2425461744267367956`).

## Confirmed gaps and deviations

| Issue | Severity | Original ID     | Existing evidence                                                                                                                                                                                                                      | Required treatment and smallest correction                                                                                                                                                                                                                                                                                                                                          | Stitch status                                                                                                                       |
| ----- | -------- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| G-01  | P1       | AUTH-03         | `node_9959414375415337908` · `node_4021620564376723504` · `node_3656783947484850448` · `node_1545700466985134931`                                                                                                                      | All four ready-to-verify sources depict token-only confirmation. Add the registration password field with explicit Verify email submit and recovery guidance. Show accepted, wrong/expired and rate-limited outcomes using neutral copy and existing feedback components.                                                                                                           | Desktop Light was attempted. The returned result is absent from the project. Desktop Dark and both mobile modes remain outstanding. |
| G-02  | P1       | SEC-02          | `node_1278570488312500524` · `node_434949639575147022` · `node_12723836021388940975` · `node_8152852666978976386` · `node_13623120570987364620` · `node_8848611330794483206`                                                           | All 18 routine challenge sources were searched. They show TOTP and recovery guidance but provide no recovery-code input. Add the code-mode switch and the single-use recovery form under the same password-verified restricted challenge. Cover invalid/used, busy and challenge expiry using existing feedback. SEC-03 code display and SEC-04 proof do not cover routine sign-in. | Desktop Light generation stopped at component prediction. Desktop Dark and both mobile modes remain outstanding.                    |
| G-03  | P2       | EML-01          | `node_9943034003310404939` · `node_13334873906262414316` · `node_2762107407964834392` · `node_6024814464114605715`                                                                                                                     | Existing email implies the CTA confirms the address. Change it to open verification, explain that the password is entered on Blogsy, and keep credentials out of the message. **AUTH-03 Verifying** variants should reference the corrected submission state.                                                                                                                       | Existing designs need copy/state reconciliation. No standalone page or additional email template is required.                       |
| G-04  | P1       | SEC-04 / EDT-07 | `node_15637169997981097446` · `node_15329236902666132415` · `node_911560082756135927` · `node_286760405120317305` · `node_5238941457738200417` · `node_15492518203924422874` · `node_4072894053423940228` · `node_5472590580822962023` | SEC-04 shows TOTP-only and offers a recovery code for sensitive-action proof. EDT-07 shows TOTP-only. Align sensitive operations with the M2C decision for password plus TOTP. Refer to one shared proof UI, preserving the intended action.                                                                                                                                        | Existing designs need alignment. SB-F06 and SET-02 are comparison references.                                                       |
| G-05  | P2       | LIB-08          | `node_13679578127177828577` · `node_16139496055533094092` · `node_13577154786575493068` · `node_11755505721515929591`                                                                                                                  | The processing state says sessions are being revoked. Reflect access revoked when the deletion request has been accepted, while cleanup remains asynchronous. Keep the neutral signed-out and completion states distinct.                                                                                                                                                           | Existing surfaces need copy alignment.                                                                                              |
| G-06  | P2       | MOD-04          | `node_16102125217341373658` · `node_7763429317293820557` · `node_1526013779991553359` · `node_1694470877939952239`                                                                                                                     | The Submitted Detail header appears with an Under review record in the reviewed exports. Show a record in Submitted with actions allowed from that state.                                                                                                                                                                                                                           | Required state content is unresolved despite four matching titles. Stitch append behavior was unverified.                           |

Missing design reference titles use the following exact pattern, with `Desktop — Light`, `Desktop — Dark`, `Mobile — Light` and `Mobile — Dark` substituted for `{viewport — theme}`.

- `AUTH-03 — Verify Email — {viewport — theme} — Registration Password Proof`
- `SEC-02 — MFA Verification — {viewport — theme} — Recovery Code Entry`

Treat wrong-password, invalid/used recovery code and expiry messaging as shared form-feedback states unless a separate view is needed to convey a distinct transition. Use the existing four MOD-04 Submitted Detail references as evidence of the mismatch and attribute a corrected Submitted view to the same required state.

## Stitch generation and preservation

1. **SEC-02 Desktop Light.** Text generation was called with the approved design system asset. Stitch reported it created a design-system response asset and then stopped because component prediction returned no components. It returned no screen ID. The response system `assets/47d429a423aa4224b358c2a3073cada0` is absent from project canvas and design-system listings.
2. **AUTH-03 Desktop Light.** Source-based generation with one refined variant returned “Requested entity was not found” for a baseline screen that could be read through the connector. An independent, single-screen text-generation call returned `2b1373cb690f40df81a5a1417658222d`. It cited the response-only design system and supplied 2560×2048 metadata. Direct screen and HTML reads returned “Requested entity was not found”. Repeated project readbacks, including after reconnecting, still list 4,908 screens and one approved design system. The returned result is ineligible for the canonical index.
3. **Outstanding.** Both missing form states remain open in both themes and target layouts. The same connector behavior prevents dependable append and style verification for additional writes. The connector reported no project-capacity error and exposed no capacity limit. Any later attempt should start with project and screen readback to avoid introducing duplicates.

## High-risk storyboards

Read the reference IDs left to right. They link the actual canvas states by stable ID. The tracker resolves paired light/dark and mobile variants. The current storyboard review checked selected export copy and structure. Interactive transitions, authorization and production data remain engineering verification.

### PUB-01

Fresh copy and conditional sections. **Selected content inspected.** Homepage source distinguishes fresh publication and populated reference.

| Step or storyboard      | Stitch screen ID            | Evidence                   |
| ----------------------- | --------------------------- | -------------------------- |
| PUB-01 · Homepage Empty | `node_7954790955633465919`  | Selected content inspected |
| PUB-01 · Homepage       | `node_13998680456616849111` | Selected content inspected |

### ART-01 / ART-02

Guest bookmark, safe sign-in return and mobile TOC. **Selected content inspected.** The public article and ART-02 board show mobile TOC, guest bookmark prompts and safe-return intent. Test restoration with an actual authenticated session.

| Step or storyboard                        | Stitch screen ID           | Evidence                   |
| ----------------------------------------- | -------------------------- | -------------------------- |
| ART-01 · Article Reading                  | `node_7002865464013341671` | Selected content inspected |
| ART-02 · Article Utilities & Interactions | `node_2191180462084201759` | Selected content inspected |
| AUTH-01 · Sign In — Normal                | `node_1647034157654701830` | Selected content inspected |
| LIB-02 · Saved Articles                   | `node_9292564689515972167` | Selected content inspected |

### COM-01 / COM-02

First post pending, approval, private edit with prior public text and removed parent. **Selected content inspected.** Source distinguishes first pending, approved, private material edit, prior approved public text and removed parent.

| Step or storyboard                                                                   | Stitch screen ID            | Evidence                   |
| ------------------------------------------------------------------------------------ | --------------------------- | -------------------------- |
| COM-01 · Discussion Pending Moderation                                               | `node_3445589405990090172`  | Selected content inspected |
| MOD-02 · First Comment Approved                                                      | `node_7554789315154743160`  | Selected content inspected |
| COM-02 · Material Edit Awaiting Review Private View                                  | `node_3789913043332647502`  | Selected content inspected |
| COM-02 · Prior Approved Text Public View                                             | `node_977410609526955320`   | Selected content inspected |
| COM-02 · Removed Parent With Replies                                                 | `node_17419244491424180264` | Selected content inspected |
| SB-D01 · COM-01 / COM-02 / LIB-05 — Comment Moderation & Edit Lifecycle — Storyboard | `node_8095548339650672608`  | Selected content inspected |

### AUTH-03 / AUTH-05 / AUTH-06

Explicit password proof and neutral link outcomes, ownership proof and explicit linking. **Confirmed gap.** Source shows explicit link actions, recovery and linking conflict. AUTH-03 ready state omits registration password.

| Step or storyboard                                  | Stitch screen ID            | Evidence                   |
| --------------------------------------------------- | --------------------------- | -------------------------- |
| AUTH-03 · Ready to Verify                           | `node_9959414375415337908`  | Selected content inspected |
| AUTH-03 · Verified                                  | `node_6729029714782443810`  | Selected content inspected |
| AUTH-03 · Expired Link                              | `node_14377550822367412027` | Selected content inspected |
| AUTH-03 · Used Link                                 | `node_14377550822367410280` | Selected content inspected |
| AUTH-05 · Valid Link and Form                       | `node_9156135029524841136`  | Selected content inspected |
| AUTH-05 · Expired Link                              | `node_5747235698920026958`  | Selected content inspected |
| AUTH-05 · Used Link                                 | `node_6377325693962643076`  | Selected content inspected |
| AUTH-06 · Link Required                             | `node_5092772118338934018`  | Selected content inspected |
| AUTH-06 · Ownership Proof and Reauth                | `node_11142644712748128294` | Selected content inspected |
| AUTH-06 · Explicit Link Confirmation                | `node_8898696828998318313`  | Selected content inspected |
| AUTH-06 · Link Conflict                             | `node_9820476620366007107`  | Selected content inspected |
| SB-01 · Auth Token and Linking Journey — Storyboard | `node_3245420582215566867`  | Selected content inspected |

### SEC-02 / SEC-03 / SEC-04

Restricted sign-in, enrollment and verification, routine single-use recovery and recent proof. **Confirmed gap.** Source shows restricted TOTP and enrollment. SEC-02 routine recovery is missing. SEC-04 contains an older alternative proof design.

| Step or storyboard                                               | Stitch screen ID            | Evidence                   |
| ---------------------------------------------------------------- | --------------------------- | -------------------------- |
| SEC-01 · Studio Sign In — Normal                                 | `node_8026749660606499383`  | Selected content inspected |
| SEC-03 · Setup QR and Manual Key                                 | `node_7437262052693247416`  | Selected content inspected |
| SEC-03 · Recovery Codes Shown Once                               | `node_3382808113971654733`  | Selected content inspected |
| SEC-02 · MFA Verification — Normal                               | `node_1278570488312500524`  | Selected content inspected |
| SEC-02 · MFA Verification — Invalid Code                         | `node_8258461535067152546`  | Selected content inspected |
| SEC-02 · MFA Contextual States                                   | `node_13623120570987364620` | Selected content inspected |
| SEC-04 · Expired Proof or Challenge                              | `node_12195036486076493747` | Selected content inspected |
| SEC-04 · Recent Reauth Required                                  | `node_6455428175490721874`  | Selected content inspected |
| SEC-04 · Recovery Code Entry                                     | `node_14302418319411944836` | Selected content inspected |
| SB-02 · Admin MFA Enrollment and Recovery Journey — Storyboard   | `node_467425407536167003`   | Selected content inspected |
| SB-F06 · SET-02 Recent Proof, Recovery Codes & MFA Re-enrollment | `node_7270260195924162772`  | Selected content inspected |

### LIB-04

Opt-in and separate clear and disable behavior. **Selected content inspected.** Source shows opt-in, clear and disable as separate actions, and disabled history with retained entries.

| Step or storyboard                                                                      | Stitch screen ID            | Evidence                   |
| --------------------------------------------------------------------------------------- | --------------------------- | -------------------------- |
| LIB-04 · Default Off No History                                                         | `node_15931461965895467109` | Selected content inspected |
| LIB-04 · Opt In Explanation                                                             | `node_5230168799644226817`  | Selected content inspected |
| LIB-04 · Enabled Populated                                                              | `node_16249719272482064199` | Selected content inspected |
| LIB-04 · Clear All Confirmation                                                         | `node_14965950249243093335` | Selected content inspected |
| LIB-04 · Disable Recording Confirmation                                                 | `node_7384104088752277382`  | Selected content inspected |
| LIB-04 · Disabled With Retained History                                                 | `node_9370700580850753711`  | Selected content inspected |
| SB-D02 · LIB-04 / LIB-07 — Reading History Opt-In & Separate Clear/Disable — Storyboard | `node_13600303442326351085` | Selected content inspected |

### LIB-08

Explicit delete confirmation, accepted processing, revocation and eventual completion. **Partial with a confirmed mismatch.** Source distinguishes accepted processing, signed-out outcome and safely confirmed completion.

| Step or storyboard                                                            | Stitch screen ID            | Evidence                   |
| ----------------------------------------------------------------------------- | --------------------------- | -------------------------- |
| LIB-08 · Delete Account Confirmation                                          | `node_4247715630166629676`  | Selected content inspected |
| LIB-08 · Delete Account Reauthentication                                      | `node_9813409164159267780`  | Selected content inspected |
| LIB-08 · Deletion Request Accepted Processing                                 | `node_13679578127177828577` | Selected content inspected |
| LIB-08 · Signed Out After Deletion Accepted                                   | `node_12625678054377203924` | Selected content inspected |
| LIB-08 · Deletion Completion If Safely Confirmed                              | `node_16271747130199242468` | Selected content inspected |
| SB-D04 · LIB-07 / LIB-08 — Account Settings, Security & Deletion — Storyboard | `node_5489833175426505968`  | Selected content inspected |

### EDT-02

Save confirmation, offline/stale edit retention and live with changed draft. **Selected content inspected.** Source maps new and existing article editing surfaces and the contextual recovery board.

| Step or storyboard                                             | Stitch screen ID            | Evidence                   |
| -------------------------------------------------------------- | --------------------------- | -------------------------- |
| EDT-02 · New Article Empty                                     | `node_16959710404400130029` | Selected content inspected |
| EDT-02 · New Article Contextual States                         | `node_16422391209389970524` | Selected content inspected |
| EDT-03 · Edit Draft                                            | `node_13438329943595377076` | Selected content inspected |
| EDT-03 · Unpublished Changes                                   | `node_1767515231498482639`  | Selected content inspected |
| EDT-03 · Article Editing Contextual States                     | `node_4121100767297838269`  | Selected content inspected |
| SB-04 · Session Return and Stale Conflict Journey — Storyboard | `node_10770358761329709652` | Selected content inspected |

### EDT-04 / EDT-05

Validate, queue, commit and retain old live on failure. Schedule immutable timezone-aware revision with cancellation.. **Selected content inspected.** Source distinguishes validation, queue, commit, failed update, and immutable scheduling context.

| Step or storyboard                         | Stitch screen ID            | Evidence                   |
| ------------------------------------------ | --------------------------- | -------------------------- |
| EDT-04.PUB · Publication Validation Block  | `node_1030244570473187594`  | Selected content inspected |
| EDT-04.PUB · Queued                        | `node_12301569725489731576` | Selected content inspected |
| EDT-04.PUB · Committed Live Update         | `node_16145328439340748508` | Selected content inspected |
| EDT-04.PUB · Publish Failure Live Update   | `node_8614800003504532974`  | Selected content inspected |
| EDT-04.PUB · Uncertain Outcome             | `node_17887422921129317751` | Selected content inspected |
| EDT-05 · Ambiguous DST Time                | `node_2170752384471860159`  | Selected content inspected |
| EDT-05 · Selected Revision Summary         | `node_15230373014336468838` | Selected content inspected |
| EDT-05 · Newer Draft Differs               | `node_5339436879693195381`  | Selected content inspected |
| EDT-05 · Cancel Schedule Confirm           | `node_2320303573554454661`  | Selected content inspected |
| EDT-05 · Schedule Failed Live Update       | `node_285277036451190039`   | Selected content inspected |
| SB-E01 · Publish & Update Lifecycle        | `node_13736668927985094019` | Selected content inspected |
| SB-E02 · Schedule Publication & DST Safety | `node_10601513145572941030` | Selected content inspected |

### EDT-06 / EDT-07

Restore remains draft. Permanent delete checks reauth and dependencies.. **Partial with a confirmed mismatch.** Source shows nonpublic restore and dependency blocking. Permanent delete proof design shows TOTP only.

| Step or storyboard                         | Stitch screen ID            | Evidence                   |
| ------------------------------------------ | --------------------------- | -------------------------- |
| EDT-06 · Restore Confirmation              | `node_17518038707070208017` | Selected content inspected |
| EDT-06 · Restore Success                   | `node_14213953648895816244` | Selected content inspected |
| EDT-07 · Restore Trashed Confirmation      | `node_2982076319401499046`  | Selected content inspected |
| EDT-07 · Restore Success                   | `node_11808450148376443322` | Selected content inspected |
| EDT-07 · Permanent Delete Confirmation     | `node_14607948945321402057` | Selected content inspected |
| EDT-07 · Permanent Delete Reauth           | `node_5238941457738200417`  | Selected content inspected |
| EDT-07 · Permanent Delete Dependency Block | `node_3722490414586876340`  | Selected content inspected |
| SB-E03 · Revisions & Article Lifecycle     | `node_1153205574013971159`  | Selected content inspected |

### EDT-10

Preview, explicit accept or reject, stale selection and provider/quota failure. **Selected content inspected.** Source shows review, explicit application, rejection, stale selection and failure.

| Step or storyboard                      | Stitch screen ID            | Evidence                   |
| --------------------------------------- | --------------------------- | -------------------------- |
| EDT-10 · Task Picker                    | `node_11583449228178927074` | Selected content inspected |
| EDT-10 · Valid Output Preview           | `node_15564799166096625197` | Selected content inspected |
| EDT-10 · Insert Confirmation Or Action  | `node_14942369786220641014` | Selected content inspected |
| EDT-10 · Reject Output                  | `node_6887184880350149352`  | Selected content inspected |
| EDT-10 · Stale Text Selection           | `node_9114499692103140323`  | Selected content inspected |
| EDT-10 · Quota Exhausted                | `node_7703366897288087272`  | Selected content inspected |
| EDT-10 · Provider Failure               | `node_6850856685656244717`  | Selected content inspected |
| SB-E05 · Human-Controlled AI Assistance | `node_12455986098292048821` | Selected content inspected |

### MED-01

Private processing, failure, ready and reference-gated deletion. **Selected content inspected.** Source shows private processing, failure, readiness and referenced deletion blocking.

| Step or storyboard                 | Stitch screen ID            | Evidence                   |
| ---------------------------------- | --------------------------- | -------------------------- |
| MED-01 · Processing                | `node_11135868742615608416` | Selected content inspected |
| MED-01 · Processing Failure        | `node_13758458883262933110` | Selected content inspected |
| MED-01 · Ready Private Asset       | `node_12121692837880331417` | Selected content inspected |
| MED-01 · Referenced Delete Blocked | `node_10661335185491799577` | Selected content inspected |
| SB-E06 · Protected Media Lifecycle | `node_827428361196044574`   | Selected content inspected |

### MOD-02 / MOD-04

Review pending material edit and private feedback status/response. **Partial with a confirmed mismatch.** Source shows material edit approval/rejection and private feedback responses. Submitted Detail shows Under review.

| Step or storyboard                                            | Stitch screen ID            | Evidence                   |
| ------------------------------------------------------------- | --------------------------- | -------------------------- |
| MOD-02 · Pending Material Edit                                | `node_1842479398560687052`  | Selected content inspected |
| MOD-02 · Approve Edit Confirmation                            | `node_7780676660469713579`  | Selected content inspected |
| MOD-02 · Reject Edit Confirmation                             | `node_14762510572238893838` | Selected content inspected |
| MOD-04 · Submitted Detail                                     | `node_16102125217341373658` | Selected content inspected |
| MOD-04 · Status Transition Confirmation                       | `node_5492622369548377274`  | Selected content inspected |
| MOD-04 · Response Recorded                                    | `node_3884545527534045596`  | Selected content inspected |
| SB-F02 · MOD-02 First Comment, Material Edit & Removed Parent | `node_14380436908343136397` | Selected content inspected |
| SB-F04 · MOD-04 Private Feedback, Response & Idea Conversion  | `node_2979727632014039012`  | Selected content inspected |

### CMP-03 / CMP-04

Test, preview and explicit send, provider acceptance versus delivery, uncertainty and cancel. **Selected content inspected.** Source shows provider-accepted test, dispatch states, cancellation and reconciliation context.

| Step or storyboard                                             | Stitch screen ID            | Evidence                   |
| -------------------------------------------------------------- | --------------------------- | -------------------------- |
| CMP-03 · Test Recipient Entry                                  | `node_15957335718522693296` | Selected content inspected |
| CMP-03 · Test Provider Accepted                                | `node_11146409199109378115` | Selected content inspected |
| CMP-03 · Email Preview Desktop Width                           | `node_16697327543605970394` | Selected content inspected |
| CMP-04 · Dispatch Confirmation                                 | `node_3945831913935075039`  | Selected content inspected |
| CMP-04 · Sending In Progress                                   | `node_12438622436101742663` | Selected content inspected |
| CMP-04 · Partial Failure                                       | `node_18233118767871309826` | Selected content inspected |
| CMP-04 · Uncertain Provider Result                             | `node_2721342654618727760`  | Selected content inspected |
| CMP-04 · Cancel Confirmation                                   | `node_17146372472002802466` | Selected content inspected |
| SB-F05 · CMP-03/04 Test Send, Preview, Dispatch & Cancellation | `node_4638005832463996271`  | Selected content inspected |

### SET-04

Exhausted job, eligible retry and reconciliation of unknown external outcomes. **Selected content inspected.** Source shows eligible retry distinct from unknown external outcomes.

| Step or storyboard                                               | Stitch screen ID            | Evidence                   |
| ---------------------------------------------------------------- | --------------------------- | -------------------------- |
| SET-04 · Dead Exhausted                                          | `node_17126290958354931451` | Selected content inspected |
| SET-04 · Retry Eligible Confirmation                             | `node_977779034746310793`   | Selected content inspected |
| SET-04 · Unknown Delivery Detail                                 | `node_6037021436351112794`  | Selected content inspected |
| SET-04 · Reconciliation Review                                   | `node_15329077266381054437` | Selected content inspected |
| SB-F07 · SET-04 Exhausted Retry & Unknown Outcome Reconciliation | `node_12795008423023192461` | Selected content inspected |

## Design acceptance checklist

| Check                                                          | Status                                | Evidence or remaining verification                                                                                                                                                                                                                                     |
| -------------------------------------------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Original inventory and expanded matrices                       | Pass for enumeration                  | 85 unique original IDs, C–F exact names 4,500/4,500, supplemental coverage traceable.                                                                                                                                                                                  |
| PRD §6 and distinct SDD templates                              | Partial                               | Index traces the original rows, PRD references, milestones and contextual surfaces. Full route/template and role/state checks remain open. RSS, sitemap, provider callback internals and redirects are engineering checks.                                             |
| Design system and A/B vertical slice                           | Partial                               | DS-01–08 and the public-to-reader and owner-to-editor families located. M1 records design implementation review. The routine SEC-02 recovery and current AUTH-03 proof references are open.                                                                            |
| Breakpoints, themes, tablet and accessibility intent           | Partial                               | Desktop/mobile titles and 108 tablet references enumerated. Check reflow, overflow, long titles, focus, keyboard and touch targets, both themes and reduced motion. Verify at 320/390/768/1024/1280/1440/1920/2560 px and at 200% text / 400% reflow where applicable. |
| Publication, guest reading and launch content                  | Partial                               | Fresh home reference shows a welcome and publishing placeholder. Existing content in populated mockups is illustrative. Test unauthenticated reading, safe return, missing/private routes, scoped code/table overflow, feeds, SEO and redirects.                       |
| Role boundaries and high-risk workflow states                  | Fail for documented design mismatches | G-01 through G-06 and the 15 storyboard sequences above. Verify ownership, moderation privacy, protected previews/media, saved and committed state, restore/reauth, durable job recovery and verified external outcomes.                                               |
| Production logo, author facts/photo, legal and sender identity | Not inspected                         | Obtain owner approval on actual assets, real sender and configured URLs. Verify hosted OIDC, email-client rendering and provider delivery evidence.                                                                                                                    |
| Editable source and screenshots                                | Partial                               | Stitch HTML resource names are available in the tracker. Original screenshots were unavailable. No editable bundle was exported.                                                                                                                                       |
| Owner acceptance and release                                   | Open                                  | No frame-level acceptance was recorded. Run manual screen reader, native pickers, Safari/mobile devices, provider, SEO, performance, production accessibility, security, rollback and release checks under M8.                                                         |

## Engineering handoff by milestone

- **M2 identity.** The repository records M2A and M2B complete on dev and M2C in implementation review. Use the M2A registration-password decision for AUTH-03, and the M2C proof contract for SEC-02/SEC-04 and EDT-07. Use M2B for explicit Google linking, reader session revocation and asynchronous deletion. [Project status](../PROJECT_STATUS.md) · [Decision log](../technical/DECISION_LOG.md)
- **M3 publishing and public rendering.** Use EDT-02 for new and edit routes, EDT-03 for private preview, and canvas EDT-04.PUB for publishing or updating. Use PUB/ART, TAX and MED references for public rendering, taxonomy and private media. A successful commit alone changes public content. Failed updates retain the previous live revision.
- **M4 reader and community.** Use ART-02, COM and LIB references for reactions, history, moderation and reporting. History opt-in, clear and disable are separate. Moderation keeps pending edits private and retains prior approved text until approval.
- **M5 communication.** Use NWS, EML, SUP, FDB, NTF and CMP references for consent, contact, feedback, notifications and campaigns. Provider accepted, delivered, failed and unknown are distinct. Keep consent separate from notification preferences and recheck consent before each dispatch.
- **M6 advanced editorial.** Use EDT-05–10 for immutable schedules, draft-only restoration, lifecycle actions and explicit AI output application. Use the E storyboards for sequence and the matching state ID for each view.
- **M7 operations.** Use STD, MOD, ANL, SET and Studio notifications for authorized operations. Show real metrics, distinguish zero from no data and unavailable, and keep sensitive metadata redacted. Require reconciliation before retrying unknown external outcomes.
- **M8 release.** Validate the implementation against the design system, PRD, TRD and SDD and close the acceptance checks with the owner. [PRD](../product/PRD.md) · [TRD](../technical/TRD.md) · [SDD](../technical/SDD.md)

## Resume point

Canvas enumeration is complete. Resume detailed source/visual review with PUB-02 — Articles Directory — Desktop — Light — Filtered (`node_14012561441524809477`), then proceed batch by batch with the tracker inspection status.
The post-M4 review below supersedes the generation follow-up for G-01 and G-02. Retain the original audit evidence and use the component specifications for implementation review.

## Approved UI corrections after M4 closure

Baseline: M4 closure commit `e6b5495b4f5d9e88548516a931ccfcc25cfb1057`. The historical audit, canonical index and frame tracker remain the evidence for the 4,908-screen canvas. The implementation review used the existing design system and did not write to Stitch.

| Area                      | Implementation disposition                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Navigation                | Kept M4's live Library and Community routes and its intentional suggestions interim state. Removed the unavailable Studio notification control and omitted inactive groups from the signed-in Studio navigation. Public information pages now have page-specific content or explicit interim copy, with a link back to published articles. Owner-approved legal copy and unfinished features remain release or milestone work. |
| EDT-04 publishing         | The confirmation distinguishes first publication from a live update and shows the saved public URL and any current URL. Persistent feedback covers pending, success, errors and an unconfirmed outcome. A retry of the same saved version reuses its publication key. A confirmed write with a failed status fetch, or an unconfirmed withdrawal, offers a read-only status check.                                             |
| PUB-02/03 and ART-01/02   | Retry links retain the query, filters, sort and page. Unavailable filter options are distinguished from genuine empty results. Secondary filters use a disclosure. Reading progress is reserved for articles estimated at five minutes or longer, contents are collapsed initially for articles with at least three headings, and clipboard feedback appears by the relevant code block.                                       |
| EDT-02 editor             | Frequent formatting stays in the toolbar. Secondary forms of emphasis and block insertion commands use the existing popover. Formatting capabilities, save behavior and private preview are retained.                                                                                                                                                                                                                          |
| G-01/G-03, AUTH-03/EML-01 | The shared reader auth shell shows the registration-password field, explicit verification submit, neutral feedback, and links for a fresh verification link or password recovery. The email directs the reader to enter the password on Blogsy.                                                                                                                                                                                |
| G-02, SEC-02              | The centered Studio auth shell switches between the authenticator and single-use recovery inputs. Mode-specific instructions and invalid-code feedback explain the difference. Temporary challenge-status failure offers a retry; an expired challenge directs the owner to sign in again. The restricted challenge and server-side checks remain in force.                                                                    |
| G-04 through G-06         | The existing sensitive-action flow uses password plus fresh TOTP. SEC-04 and EDT-07 Stitch examples showing TOTP alone remain historical, and future lifecycle work should reuse the current proof pattern. Account-deletion copy distinguishes immediate loss of access after acceptance from asynchronous cleanup. The feedback state mismatch belongs with the suggestions and feedback milestone.                          |

### Verification

The local production build, ESLint and Prettier checks for the changed code, 56 unit tests, 53 integration tests on isolated MongoDB, and 33 Chromium tests passed. Browser coverage included registration-password verification, MFA status retry and recovery-code sign-in, publication retry with the same request key, live update and withdrawal, confirmation focus restoration, keyboard access to editor formatting, mobile code-copy feedback, and search/filter retry at 390 and 1440 px in dark and light respectively. The existing shell and experience suites also checked both themes, reflow from 320 through 2560 px, and automated axe rules on their sampled states.

The owner approved the targeted UI corrections. Final legal copy, live-provider checks, physical-device and Safari testing, and manual accessibility verification with assistive technology remain open for release readiness. The Batch G visual evidence still applies to the inspected references from the original audit.
