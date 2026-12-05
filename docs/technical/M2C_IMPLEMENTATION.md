# M2C administrator security

M2C implements the Studio owner identity on the approved `dev` baseline `56d98a853c92b6dcf88df48cc6c399bd90f028c9`. The final review and hosted Foundation CI passed. [Implementation commit](https://github.com/abhishek-kr01/Blogsy/commit/6689ceef2b22047ffbca591d66dc265b29555e59) · [Hosted Foundation CI](https://github.com/abhishek-kr01/Blogsy/actions/runs/47501803863)

## Provisioning and recovery

Run `npm run build:packages`. For local provisioning, set `APP_ENV=dev`, `MONGODB_DB=blogsy_v2_dev` and the canonical localhost `APP_ORIGIN`. Use a replica-set URI whose database name matches `MONGODB_DB`. Generate the three existing authentication keys and a fourth independent 32-byte random hexadecimal `AUTH_TOTP_ENCRYPTION_KEY`. Retain the key with its `AUTH_TOTP_KEY_ID` in the environment's secret store. Use `AUTH_MAIL_TRANSPORT=sink` on an isolated development system. Studio sign-in is unavailable without the dedicated key.

Run `npm run owner:bootstrap -- --env dev` from an authorized interactive terminal. Review the environment and database, enter the owner email and type the displayed confirmation. Enter a unique password twice at the hidden prompts. The database enforces uniqueness for the normalized email and ADMIN role. Visit `/studio/sign-in`, enter the owner password, scan the QR or enter the manual setup key in a TOTP app, and verify a current code. Store the recovery codes offline or in a password manager.

For lost credentials, use an authorized operations host and authenticated, environment-scoped database access. Verify the target cluster and database. Capture and verify a fresh backup from that target, restrict access to it and retain its matching key. Run `npm run owner:recover -- --env dev --backup <file>` with the intended environment name. The CLI confirms the target and checks for a nonempty file. The operator verifies backup provenance, age and restorability. Password recovery preserves existing MFA. Add `--reset-mfa` only to replace a lost authenticator or after changing the key during a recovery. This revokes all sessions and invalidates challenges, proofs and recovery codes before mandatory re-enrollment. An interrupted setup can restart with the owner password.

Never point these commands at V1 resources. M8 must verify operational access, backup restoration, key lifecycle and recovery on isolated staging. Restores may contain pre-recovery credentials. Repeat the authorized recovery procedure after a rollback if those credentials may have been restored.

If the recovery-code response is lost or the browser closes before the codes are saved, sign in with the enrolled authenticator and replace the codes in Studio security settings. That action requires the current password and a fresh TOTP code. If no usable factor remains, use the offline recovery procedure.

## Security model

- Studio passwords use the existing Argon2id implementation and rate limits. Restricted challenges expire after five minutes, allow five verification attempts and use two independent browser cookies. Store only digests. Cancellation invalidates the challenge. MongoDB checks expiry before TTL cleanup.
- TOTP uses six digits, a 30-second period and one neighboring step in each direction. Atomic monotonic updates reject repeated or older steps. AES-256-GCM binds each pending setup key to its challenge and each active key to the owner and enrollment version. Generate the QR locally on the server. Return the setup key and ten random recovery codes only when issued. Store recovery codes as SHA-256 digests and consume each once.
- Studio uses opaque sessions with 12-hour idle and 24-hour absolute limits. Privileged requests verify role, active and verified identity, MFA assurance and security versions. Conditional renewal retains MongoDB's clock check. Future privileged routes should reuse the owner guard in the auth router or call `createAuthService(...).current(raw, touch, "ADMIN")` before accessing protected data.
- A current password and fresh TOTP step issue proof for one operation and session for ten minutes. Recovery codes are only accepted at the sign-in MFA step. Password changes and global sign-out revoke all sessions. Code regeneration replaces old codes and rotates the current session. Re-enrollment invalidates existing privileged state and starts a new restricted challenge.
- Audit entries record sensitive owner transitions with actor, entity, action and timestamp. Audit browsing remains M7. Publishing, editor, private previews and future Studio modules remain unavailable. Real protected routes are `/studio` and `/studio/settings/security`, with no-store and noindex responses. Design fixtures are available only in development without a configured Studio TOTP key.

See the [M2C OpenAPI definition](m2c-admin.openapi.json) for the Studio login extension, five approved MFA endpoints, challenge status and cancellation, and owner identity, sessions, reauthentication and password contracts.

## Stitch references

Inspected 22 Stitch HTML exports across desktop light and mobile dark. Original screenshots, remote fonts and imagery were unavailable for pixel comparison. The connected Studio uses actual owner data and shows an honest empty publication state.

| Frame                                         | Nodes inspected                                          |
| --------------------------------------------- | -------------------------------------------------------- |
| SEC-01 — Studio Sign In                       | `node_8026749660606499383`, `node_12933196967606678961`  |
| SEC-02 — MFA Verification                     | `node_1278570488312500524`, `node_8152852666978976386`   |
| SEC-03 — Administrator MFA Enrollment         | `node_7437262052693247416`, `node_17974425998176378114`  |
| SEC-04 — Sensitive Action Reauth and Recovery | `node_6455428175490721874`, `node_7361690024838910558`   |
| SET-02 — Owner Account And Security           | `node_9764533568932715322`, `node_3902804947227921445`   |
| STD-01 — Studio Overview                      | `node_3957086321119630536`, `node_12958032708341007244`  |
| DS-02 — Controls & Forms                      | `node_733819193425569751`, `node_8261081312365749744`    |
| DS-04 — Navigation & Responsive Shells        | `node_5088276949971523287`, `node_10702419578574791726`  |
| DS-06 — Overlays & System Feedback            | `node_6847456492831688268`, `node_11069620289889078711`  |
| SYS-02 — Access and Session Restrictions      | `node_12422741680439692507`, `node_12256342279870779927` |
| SYS-03 — Request and System Failure           | `node_8770389583822242896`, `node_6477719852018632134`   |

## Verification and limits

The final security review found one P1 issue. Studio credential forms could fall back to GET before JavaScript initialized, placing submitted values in the URL. The sign-in, MFA, and security forms now declare POST, and the browser journey checks each method. All 15 documented operations were checked against the Express routes and their authorization boundaries. The replica-set tests also verify explicit challenge cancellation and denial when the enrolled owner becomes unverified or suspended.

Local verification on Node 24.20.0 covered 48 unit, 32 integration and 31 Chromium tests. Seven new integration cases ran against a loopback MongoDB 8.0.4 replica set. They cover concurrent owner provisioning, competing enrollment and TOTP use, single-use recovery codes, session fencing, operation-bound proof, credential rotation and interrupted re-enrollment. The full browser suite ran 25 axe scans, including two focused Studio scans. The Studio journey checked mobile dark and desktop light layouts.

Interactive provisioning rejected a mismatched environment. The isolated CLI fixtures confirmed owner provisioning and offline MFA reset by reading the resulting authentication and enrollment versions and security audit entries. The recovery smoke used a fixture file for the backup argument. Managed backup provenance and restore verification remain M8 work.

A synthetic production-mode smoke test verified application startup, health probes, host-only secure cookies, denial before MFA, authorized overview and settings, no-store and noindex headers, rejection of unfinished routes, and graceful shutdown. Existing bundle tests verified that illustrative fixtures are absent. npm audit reported zero vulnerabilities.

The previous Windows run left Playwright child processes listening after the assertions finished. Playwright uses forced process-tree cleanup on Windows and ignores the configured POSIX graceful shutdown signals. The final run exited normally with process management available. Independent graceful shutdown evidence comes from the production smoke test, which sent a console break, observed exit code zero and confirmed that the listener closed. [Playwright web server documentation](https://playwright.dev/docs/test-webserver)

No live owner was provisioned. Track Atlas isolation and restore verification, Render ingress and memory sizing, live Resend and Google verification, physical authenticator setup, manual assistive technology and actual-device behavior for release. Automated accessibility scans cover selected states. M2C itself was exercised in Chromium.

## Milestone acceptance

Foundation CI passed clean installation, Gitleaks, dependency audit, formatting, ESLint, strict TypeScript, unit tests, isolated MongoDB replica-set integration, production build and Playwright. The PRD M2 exit condition and SDD section 19 are met. The reviewed M2A, M2B and M2C implementations cover reader and administrator identity, verification, recovery, role and ownership enforcement, sessions, Google OIDC and mandatory administrator MFA with negative tests. Release verification and future avatar and deletion integration remain with their approved milestones.
