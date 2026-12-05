# M2B Google authentication and reader account management

Starting baseline `331dfc1267098ac079c9d7324a31ba381145082c` on `dev`. M2A password-proof verification, the Argon2id parameters, session-renewal fence, and direct Resend transport carry forward.

## Contracts and routes

[Account management OpenAPI](m2b-account.openapi.json) extends the [M2A contracts](m2a-auth.openapi.yml). The reader can edit the name and optional bio, review active sessions with real UTC activity and deadlines, revoke an owned session, and sign out everywhere. The current cookie is cleared when it is revoked. Resource selectors use the authenticated account. Avatar uploads, provider unlinking, newsletter, history, notifications, and Studio actions are deferred. The account settings use initials.

| Surface                     | Contracts                                                                                               |
| --------------------------- | ------------------------------------------------------------------------------------------------------- |
| Profile and sign-in methods | `GET /me`, `PATCH /me`, `GET /me/auth-methods`                                                          |
| Sessions                    | `GET /me/sessions`, `DELETE /me/sessions/:id`, `POST /auth/logout-all`                                  |
| Sensitive changes           | `POST /me/reauth`, `POST /me/password`, `POST /me/email/change`, `POST /me/email/confirm`, `DELETE /me` |
| Google                      | `GET /auth/google/start`, `GET /auth/google/callback`, `POST /auth/google/link/start`                   |

Paths are relative to `/api/v1`. Account and session reads use the private no-store envelope. An unowned session lookup returns 404. Missing or stale recent proof returns 403. Email-change and deletion requests return 202. Session revocation and sign-out everywhere return 204.

Every unsafe account request uses the existing exact-origin JSON and session-bound CSRF protection. Sensitive changes require either the current password or a ten-minute, single-use proof tied to the account, session, auth version, and operation. Google-only readers start a separate browser-bound OIDC check that requires a signed recent Google authentication time for the same linked subject. If Google does not provide current proof, sensitive changes are denied. Google-only password management directs the reader to Google.

Changing a password atomically replaces the Argon2id hash, increments the auth version, revokes sessions, invalidates outstanding tokens, and queues a security email. Email change keeps the old address until a 24-hour purpose token sent to the proposed address is consumed. Concurrent changes use unique normalized email and auth-version guards. The new address becomes verified, sessions are revoked, and the previous address receives a security notice. The link uses a fragment and an explicit POST, with no-referrer and no-store. Google associations remain keyed to subject.

## Google OIDC

Node's `openid-client` implements code exchange, PKCE S256, state/nonce, discovery, and signature verification through the discovered JWKS. Blogsy verifies the trusted Google issuer, expected audience through the library, authorized party, verified email, and bounded subject. The credentials and session variables are server-side. The authorization context expires in ten minutes, uses a browser cookie, and stores the PKCE verifier encrypted with AES-GCM. The callback consumes the context atomically. No Google access or refresh token is stored.

Provider identities use MongoDB unique indexes on issuer and subject and on user and issuer. A new verified identity can create a reader atomically when its address is available and Google is authoritative for the mailbox. Readers with other addresses can register and prove mailbox ownership through Blogsy before linking. An existing subject signs in through the same opaque session issuer as password users. An existing email leads to explicit linking with a verified Blogsy session, recent password proof, and a second Google exchange tied to the same session and account. This preserves the M2A password-proof verification requirement. Administrators, suspended accounts, and accounts being deleted are denied. Linking revokes existing sessions. [Google mailbox authority guidance](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token)

Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` together in the server environment. In Google Cloud, configure a Web application OAuth client and register the exact canonical `APP_ORIGIN/api/v1/auth/google/callback` redirect URI. Use a separate test OAuth client and approved test accounts for provider smoke checks. With no credentials, password-based account management continues and the sign-in page describes Google as unavailable. Automated checks use signed fixtures and an isolated replica set. No live Google, Atlas, Resend, or Render verification is implied.

## Deletion

The deletion request requires explicit confirmation and recent proof. A transaction marks the reader DELETING, removes the password hash, changes the security version, revokes sessions, and queues one cleanup job. The existing worker claims and fences the cleanup operation. It removes the reader, linked identities, sessions, tokens, bound OIDC contexts, and outstanding active email payloads. Already in-flight external mail may complete. Cleanup refreshes the short-lived HMAC guard in the transaction before removing the account. This rejects anonymous Google callbacks started before or during deletion while allowing legitimate later registration. An exhausted deletion job retains its work reference in NEEDS_REVIEW for operator recovery. A successful job removes the reference and expires normally.

M3 must remove avatar and media references through the media lifecycle. M4 must clean bookmarks, reactions and history, anonymize public discussions while preserving replies, and reconcile aggregates. M5 must handle notifications, suggestions, contact associations and verified linked newsletter consent without deleting unrelated guest subscriptions by email match. M8 must verify the whole lifecycle, approved retention policy and a restore-safe deletion ledger or operational equivalent. Active cleanup does not erase existing backups.

## Stitch references inspected

Reviewed 20 approved HTML exports and reused M1 shell, field and feedback components. [Stitch project](https://stitch.google.com/projects/9721708392284418396)

| Frame                                                                                      | ID                          |
| ------------------------------------------------------------------------------------------ | --------------------------- |
| AUTH-01 — Sign In — Normal — Desktop — Light                                               | `node_1647034157654701830`  |
| AUTH-01 — Sign In — Normal — Mobile — Dark                                                 | `node_13879095051664466982` |
| AUTH-02 — Sign Up — Normal — Desktop — Light                                               | `node_1253795189283988366`  |
| AUTH-02 — Sign Up — Normal — Mobile — Dark                                                 | `node_5334509831728689390`  |
| AUTH-06 — Link Google Account — Desktop — Light — Link Required                            | `node_5092772118338934018`  |
| AUTH-06 — Link Google Account — Mobile — Dark — Link Required                              | `node_7862290450606204429`  |
| AUTH-07 — Google Callback Outcome — Desktop — Light — Cancelled                            | `node_11866175586436004905` |
| AUTH-07 — Google Callback Outcome — Mobile — Dark — Cancelled                              | `node_9505351643505133783`  |
| LIB-07 — Reader Account Settings — Desktop — Light — Settings Overview                     | `node_17986839897249827206` |
| LIB-07 — Reader Account Settings — Mobile — Dark — Settings Overview                       | `node_13520922941939144399` |
| LIB-08 — Account Security and Deletion — Desktop — Light — Security Overview               | `node_1333786654050473495`  |
| LIB-08 — Account Security and Deletion — Mobile — Dark — Security Overview                 | `node_4913214026198342749`  |
| EML-01 — Transactional Email Templates — Desktop — Light — Verify Email                    | `node_9943034003310404939`  |
| EML-01 — Transactional Email Templates — Mobile — Dark — Verify Email                      | `node_6024814464114605715`  |
| SYS-02 — Access and Session Restrictions — Desktop — Light — Guest Authentication Required | `node_12422741680439692507` |
| SYS-02 — Access and Session Restrictions — Mobile — Dark — Guest Authentication Required   | `node_12256342279870779927` |
| AUTH-06 — Link Google Account — Desktop — Light — Ownership Proof and Reauth               | `node_11142644712748128294` |
| AUTH-07 — Google Callback Outcome — Mobile — Dark — Invalid Callback                       | `node_1781666331087975337`  |
| LIB-08 — Account Security and Deletion — Desktop — Light — Active Sessions List            | `node_14627700756561364475` |
| EML-01 — Transactional Email Templates — Desktop — Light — Security Account Notice         | `node_16170306711461657929` |

## Verification

- Passed 48 unit tests, 25 real MongoDB replica-set integration tests, and 30 Chromium Playwright tests with 23 axe scans. The browser journey exercised profile editing, session display, verified email change, and deletion alongside the M2A flow. The integration tests covered cross-reader denial, unique email and provider identities, callback replay, session-bound proof, and cleanup lease recovery.
- Formatting, ESLint, strict TypeScript, and the production build passed. The dependency audit found zero vulnerabilities. A local production-mode smoke verified Secure cookies, restricted routes, liveness and readiness, and graceful shutdown. Production regression checks verified that interactive development fixtures stay out of the production application.
- The application’s Google callback and recent-authentication path were verified against signed fixtures. Live Google authorization and its recent authentication behavior, Atlas, Resend sender and inbox delivery, Render sizing and ingress, actual devices, and manual assistive-technology checks remain outstanding. M2C is reserved for explicit owner provisioning, restricted administrator challenges, TOTP enrollment and verification, recovery and authorized Studio access.

### Final security review

- **P1, fixed.** First-time Google provisioning now requires an authoritative Google mailbox. Third-party mailbox owners can verify through Blogsy and then link explicitly.
- **P2, fixed.** The deletion guard now covers Google requests initiated while cleanup is pending. An exhausted cleanup enters NEEDS_REVIEW and retains its recovery reference.
- **P2, fixed.** Google reauthentication rejects a signed authentication time that is implausibly far in the future. A callback or account selection alone provides no recent-action proof.

### Hosted CI and closure

M2B is complete on `dev`. Foundation CI passed for `561a9398880cb9808a22038bca8b152dc274d697`, including clean installation, Gitleaks, dependency audit, formatting, ESLint, strict TypeScript, unit tests, an isolated MongoDB replica set, integration tests, production build, and Playwright. Test counts above are from local runs. Live provider and release checks remain open. [Hosted Foundation CI](https://github.com/abhishek-kr01/Blogsy/actions/runs/47488506782)

## Changed files

**Created**

- `client/app/(auth)/auth/link-account/page.tsx`
- `client/app/(auth)/verify-email-change/page.tsx`
- `client/app/(reader)/my-library/settings/page.tsx`
- `client/components/experience/account-settings.tsx`
- `docs/technical/M2B_IMPLEMENTATION.md`
- `docs/technical/m2b-account.openapi.json`
- `server/src/modules/auth/account.ts`
- `server/src/modules/auth/google.ts`
- `server/tests/unit/google.test.ts`

**Modified**

- `.env.example`
- `client/app/(auth)/sign-in/page.tsx`
- `client/app/(auth)/sign-up/page.tsx`
- `client/components/experience/reader-identity.tsx`
- `client/components/shell/library-shell.tsx`
- `client/components/shell/reader-account.tsx`
- `client/lib/auth-request.ts`
- `docs/PROJECT_STATUS.md`
- `docs/technical/DECISION_LOG.md`
- `package-lock.json`
- `server/package.json`
- `server/src/app.ts`
- `server/src/modules/auth/http.ts`
- `server/src/modules/auth/mail.ts`
- `server/src/modules/auth/service.ts`
- `server/src/modules/auth/settings.ts`
- `server/src/modules/auth/store.ts`
- `server/src/server.ts`
- `server/tests/integration/auth.test.ts`
- `shared/src/schemas/auth.ts`
- `tests/e2e/accounts.spec.ts`

Zero files were removed.
