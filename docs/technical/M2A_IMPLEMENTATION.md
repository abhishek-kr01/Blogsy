# M2A accounts and core authentication

M2A is based on the approved `dev` baseline `c970514712aa65061c02feb537a204f29da045e8`. M2B and M2C remain planned.

## Identity storage and authorization

| Collection   | M2A data and indexes                                                                                                                                                                                                                                 |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users`      | Normalized unique email, Argon2id credential, current status and verification, `authVersion`, role, and reader defaults. A partial unique role index allows one administrator. The role/status/creation index supports future scoped account access. |
| `sessions`   | Unique SHA-256 digest, owner and activity index, assurance, version, idle and absolute expiry, TTL, and revocation.                                                                                                                                  |
| `authTokens` | Unique SHA-256 digest, user/purpose/consumption index, explicit expiry check and TTL. Binding tokens to the issuing account version invalidates old reset links even when issuance races with a password reset.                                      |
| `rateLimits` | HMAC scope keys, atomic bounded counts, unique scope/window index and TTL.                                                                                                                                                                           |
| `jobs`       | Unique business key, due and lease indexes, authenticated encrypted delivery data and terminal retention TTL.                                                                                                                                        |

The initial index migration uses MongoDB's idempotent index creation with automatic Mongoose index synchronization disabled. Readiness requires a successful database ping and identity index initialization on a replica set or sharded cluster. Verification and recovery check eligibility and token expiry on every mutation. Account creation, token and job writes are transactional. Verification consumes related links. Password reset updates the credential and account version, revokes existing sessions, consumes related reset links and enqueues the security notice in one transaction. Reader registration accepts only the documented fields. Google identities and administrator enrollment belong to later milestones.

Server authorization checks current account status, verified email, role, requested ownership and session assurance. Only `VERIFIED_READER` sessions are issued or accepted by M2A. Login, logout and reset rotate or revoke server-side session state. Reader sessions expire after seven idle days or 30 days total, with activity updated at most once every five minutes and clamped to absolute expiry. Cookie scope is host-only, HttpOnly, SameSite=Lax and path `/`. Production uses Secure and `__Host-blogsy_session`. Local runtimes use a distinct name. Current-user responses are private and no-store.

## API and browser behavior

M2A implements all nine contracts. Seven POST routes cover registration, verification, resend, sign-in, sign-out, recovery and reset. Two GET routes provide CSRF bootstrap and current-user identity. The [M2A OpenAPI definition](m2a-auth.openapi.yml) documents their inputs and responses. Each authentication POST requires the exact configured Origin, JSON and an `X-CSRF-Token` obtained from `GET /api/v1/auth/csrf`. The pre-auth token binds to a short-lived signed HttpOnly cookie. An authenticated token binds to the live session. Rate limiting precedes expensive password work. The [decision log](DECISION_LOG.md) records the initial thresholds and the additional password proof on verification.

`/sign-up`, `/sign-in`, `/verify-email`, `/forgot-password` and `/reset-password` use the existing form, feedback and shell components. Links use a URL fragment so the server, reverse proxy and referrer do not receive tokens. The landing pages set no-store, no-referrer and restrictions on external content. Opening a link performs no verification or reset. The reader confirms via POST. Google remains deferred to M2B.

The public header uses server-verified identity for its account menu. The supported protected page is `/my-library`, which redirects guests to sign-in and shows an honest empty workspace after authentication. Unfinished Library subroutes, Studio, MFA, editor and preview remain gated in production. A disconnected development runtime still serves M1 specimen views for local design work. Development identity specimens require an explicit `specimen` query.

## Email and runtime configuration

The verification and recovery emails and the password-change notification use `@react-email/render` with React in the server workspace. The Resend transport uses the built-in HTTP client with a deadline and an idempotency key. The in-process processor leases one job at a time, uses a fresh claim token and a stable send key, marks external dispatch before sending, and updates state conditionally. Known provider throttling retries with bounded backoff. Unknown responses or interrupted potentially sent jobs go to `NEEDS_REVIEW` for operator review. Terminal payloads are purged, and expired or consumed links are ineligible for dispatch. The sink discards test mail. In Resend mode, a successful provider response records acceptance for processing. Inbox delivery requires separate evidence.

Copy [the environment example](../../.env.example) to the repository root as `.env`. Configure `APP_ENV`, canonical `APP_ORIGIN`, and the matching V2-only `MONGODB_URI` / `MONGODB_DB`. For local transactions use an isolated replica set and the `blogsy_v2_dev` database. Generate three separate keys with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` and set `AUTH_CSRF_KEY`, `AUTH_TOKEN_ENCRYPTION_KEY` and `AUTH_RATE_LIMIT_KEY`. Keep the keys stable per environment and set `AUTH_TOKEN_KEY_ID`. Drain outstanding authentication email jobs before replacing the active delivery key.

Run `npm ci` and `npm run dev`. Use the default `AUTH_MAIL_TRANSPORT=sink` for discard-only verification. Set `AUTH_MAIL_TRANSPORT=local` with a local Mailpit instance exposed on loopback port 8025 to exercise links from the local inbox. For production use `AUTH_MAIL_TRANSPORT=resend`, a verified `AUTH_MAIL_FROM`, and `AUTH_RESEND_API_KEY`. Explicit live sends outside production require an `AUTH_MAIL_ALLOWLIST` of approved recipient addresses. Use a sending domain with click tracking disabled so verification and recovery links stay direct. Configure `TRUST_PROXY_HOPS` to match the actual ingress before release.

## Stitch references inspected

Reviewed 48 HTML exports across desktop, mobile, light and dark. The desktop verification and recovery exports use the same split layout as the existing reader shell. Password copy and recovery duration follow the M2A policy. The Library saved-state frames inform the empty presentation. Saved-article persistence remains deferred. [Approved Stitch project](https://stitch.google.com/projects/9721708392284418396)

| Board                  | Exported frame IDs                                                                                                                                                                                                                |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AUTH-01                | `node_1647034157654701830`, `node_2511811511725296284`, `node_7335482937674501420`, `node_13879095051664466982`                                                                                                                   |
| AUTH-02                | `node_1253795189283988366`, `node_6659865516988038693`, `node_4940014264792144202`, `node_5334509831728689390`                                                                                                                    |
| AUTH-03                | `node_9959414375415337908`, `node_4021620564376723504`, `node_3656783947484850448`, `node_1545700466985134931`                                                                                                                    |
| AUTH-04                | `node_6172686203603572435`, `node_4066679162426971001`, `node_15697374843503725021`, `node_14673535800044287812`                                                                                                                  |
| AUTH-05                | `node_9156135029524841136`, `node_17973305242100032427`, `node_15447880530046659228`, `node_15133199758427923585`                                                                                                                 |
| LIB-01                 | `node_8695167227031447017`, `node_17191302809443937820`, `node_15614427717601433016`, `node_3365603577782423632`                                                                                                                  |
| LIB-02                 | `node_9550016681255508605`, `node_4081791246799304599`, `node_6498663576367256798`, `node_2594854035605694366`                                                                                                                    |
| EML-01                 | `node_9943034003310404939`, `node_13334873906262414316`, `node_2762107407964834392`, `node_6024814464114605715`, `node_1968910816867986779`, `node_12798541246444306963`, `node_13909616226758680502`, `node_9760336338202744074` |
| EML-01 security notice | `node_16170306711461657929`, `node_2375129921441432096`, `node_13056492460649008318`, `node_13039766115671637190`                                                                                                                 |
| SYS-02                 | `node_12422741680439692507`, `node_2160282455949477662`, `node_12297013582811835353`, `node_12256342279870779927`                                                                                                                 |
| SYS-03                 | `node_8770389583822242896`, `node_14718252053478406450`, `node_16809359300948585432`, `node_6477719852018632134`                                                                                                                  |

## Verification and deferrals

Set `BLOGSY_TEST_MONGODB_URI` to a loopback MongoDB replica set with the `blogsy_v2_test` URI database for `npm run test:integration` and the authenticated Playwright journey. CI provisions a disposable replica set explicitly. The tests use isolated database records and local mail, never a live sending domain.

The initial implementation rerun addressed a locator that matched both the application alert and Next.js's route announcer. A separate retry was blocked by local test processes holding the ports. Final review expanded the browser journey to cover resend and session expiry. Opening a resent verification link in the same document exposed stale success feedback. The interface now binds feedback to the active link, and the test checks cache and referrer headers through a separate HTTP request.

- Local final verification passed 47 unit, 19 integration, and 30 Chromium tests. The browser run included 23 axe scans and exercised the real identity journey against a loopback replica set and local inbox simulator. The API suite repeated index creation and checked transaction rollback, concurrent registration and token consumption, purpose and expiry, password-reset revocation, session rotation and renewal fencing, production cookie attributes, ownership and administrator denial, malformed and oversized requests, NoSQL input rejection, default proxy trust, durable throttling, and email lease recovery.
- Prettier, ESLint, strict TypeScript, and the production build passed. The dependency audit reported zero vulnerabilities. The local production-mode smoke test used an isolated replica set and synthetic account to verify liveness, readiness, Secure cookies, the authorized Library, 404s for protected specimens, and graceful shutdown. The production bundle test confirmed development fixture marker exclusion.
- The six approved specifications and main-only deployment settings are unchanged. Local and remote `main` and the annotated `v1.0.0` tag resolve to the verified V1 source baseline.

### Final review findings

- **P1, fixed.** Email verification now requires the registration password. Mailbox owners can recover an unverified account with a new password and invalidate previous verification links.
- **P2, fixed.** Session renewal uses the database clock and conditional checks to reject an expiry or revocation that occurs after the initial read.
- **P2, fixed.** Verification feedback now follows the active email link. Opening a resent link in the same tab shows its password prompt even after a previous resend confirmation.
- **P2, fixed.** The email worker sends malformed or ambiguous provider success responses to reconciliation instead of recording confirmed provider acceptance.

### Hosted CI and closure

M2A is complete on `dev`. Foundation CI passed for `f063fb4b8cc94dae21d2be3c6cad1a209c6c37d1`, including clean installation, Gitleaks, dependency audit, Prettier, ESLint, strict TypeScript, unit tests, real MongoDB replica-set integration tests, production build, and Playwright. The test counts above are from local runs. GitHub reported zero deployment records for the implementation commit. [Hosted Foundation CI](https://github.com/abhishek-kr01/Blogsy/actions/runs/47422079274)

Live Atlas, Resend inbox and domain verification, Render ingress and equivalent deployed-memory measurements remain open. Native-device and manual screen-reader limitations from M1 carry forward. Recommended M2B scope is reader profile and account security settings, session listing/revocation, and Google OIDC with explicit ownership proof for account linking. Studio authentication, owner bootstrap and MFA stay in M2C.

## Changed files

**Created**

- `client/app/(auth)/forgot-password/page.tsx`
- `client/app/(auth)/reset-password/page.tsx`
- `client/app/(auth)/verify-email/page.tsx`
- `client/components/experience/reader-identity.tsx`
- `client/components/shell/reader-account.tsx`
- `client/lib/auth-request.ts`
- `client/lib/current-reader.ts`
- `docs/technical/M2A_IMPLEMENTATION.md`
- `docs/technical/m2a-auth.openapi.yml`
- `server/src/modules/auth/crypto.ts`
- `server/src/modules/auth/http.ts`
- `server/src/modules/auth/mail.ts`
- `server/src/modules/auth/service.ts`
- `server/src/modules/auth/settings.ts`
- `server/src/modules/auth/store.ts`
- `server/tests/integration/auth.test.ts`
- `server/tests/unit/auth.test.ts`
- `shared/src/schemas/auth.ts`
- `tests/e2e/accounts.spec.ts`
- `tests/support/auth-mail-inbox.mjs`

**Modified**

- `README.md`
- `.env.example`
- `.github/workflows/ci.yml`
- `client/app/(auth)/sign-in/page.tsx`
- `client/app/(auth)/sign-up/page.tsx`
- `client/app/(reader)/my-library/[section]/page.tsx`
- `client/app/(reader)/my-library/layout.tsx`
- `client/app/(reader)/my-library/page.tsx`
- `client/components/experience/credentials-fields.tsx`
- `client/components/shell/library-shell.tsx`
- `client/components/shell/public-shell.tsx`
- `docs/PROJECT_STATUS.md`
- `docs/technical/DECISION_LOG.md`
- `package-lock.json`
- `playwright.config.ts`
- `server/package.json`
- `server/src/app.ts`
- `server/src/config/database.ts`
- `server/src/server.ts`
- `server/tests/integration/app.test.ts`
- `shared/src/index.ts`
- `tests/e2e/application-shells.spec.ts`
- `tests/e2e/experience.spec.ts`

Zero files were removed.
