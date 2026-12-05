# Foundation decisions

## Specification precedence

- Use the PRD for product scope and the later TRD and SDD for implementation. The older PRD preference for React/Vite and ImageKit is superseded by Next.js App Router and Cloudflare R2. Express, MongoDB, and the modular monolith remain part of the approved architecture.
- The task explicitly resolves the TRD's open interpretation of TD-15. Shared accounts or infrastructure capacity are permissible. V1, V2 development, V2 tests, and V2 production use distinct databases and scoped credentials.
- The SDD puts a provider-backed R2 visibility gate and configuration/migration work in the foundation gates. The requested M0 excludes media workflows and product database schemas. The gate remains open for R2 and publishing implementation, and there are no schema migrations to run at M0.
- Stitch remains the source for production screen designs. The four placeholder routes use the supplied semantic color tokens and typefaces. The single retained icon used for optimization checks is a V1 asset.

## Git and V1

The checkout and GitHub `main` both pointed at `ff85d558d10787e59f28f1913db57536b411a470`. GitHub advertised only `main` and no release tag. The ZIP matched all 86 tracked file blobs at that commit. The `v1.0.0` annotated tag records this verified source baseline. The public V1 Vercel URL returned HTTP 200 to a HEAD request. Its deployed commit SHA was unavailable.

V1 uses Vite and React for public reading, search, category browsing, and an admin publishing interface. Express and MongoDB support posts and moderated comments, with Quill, Gemini, and ImageKit for editing and media. V1's cross-origin client/API setup, browser-stored JWT, broad CORS, raw article HTML rendering, and inconsistent error status codes informed the V2 security boundaries. The two V1 Vercel configurations, existing local V1 environment files, and tracked media assets remain in place. V2 uses the root Node build and start commands for Render.

## Implementation

- One Node process starts a single HTTP listener. The Express app registers operational routes and `/api/v1` before handing the original request and response to Next.js. No global body parser runs before the framework or future signed webhooks.
- Next.js uses a standard build. The server entry is separately compiled. Next consumes an explicitly exported and guarded server-side query. Shared workspace contracts contain no configuration or database code.
- The server validates runtime config before listening. The native MongoDB driver validates ports and connection options without opening a connection. Development and tests can omit MongoDB. Production requires the configured database URI and canonical HTTPS origin. Failed or missing DB connectivity yields readiness 503. Readiness shares concurrent checks and cancels the native ping at the one-second probe deadline. An initial connection attempt is reused, and a probe can stop waiting for it independently.
- The listener stops accepting connections before it closes upgraded sockets and drains active HTTP responses. Signal handling stays registered so repeated signals share the same shutdown. Next.js and MongoDB cleanup follow the HTTP drain within the existing ten-second process deadline.
- Geist and Source Serif 4 are bundled from npm packages, so building the UI requires no font API access.
- Node 24 LTS is pinned for local verification, CI, and the future Render runtime. TypeScript 6 is within the ESLint TypeScript plugin's supported range. ESLint 10 uses the Next and React Hooks plugins directly to avoid the outdated ESLint peers of the aggregate Next lint preset.
- Feature directories and scripts are added when there is implementation to own. Render/Atlas plan and region, R2 publication gating, full CSP and hosting ingress settings remain open.

## References

- [Next.js custom server guidance](https://nextjs.org/docs/app/guides/custom-server)
- [Next.js security advisories](https://github.com/vercel/next.js/security/advisories)
- [Node.js supported releases](https://nodejs.org/en/about/previous-releases)

## M2A authentication defaults for review

- Use Node 24's built-in Argon2id with 32 MiB, three passes, one lane, a random 16-byte salt, and a 32-byte tag. A process admits two concurrent password computations and responds with a temporary throttle at capacity. Four pairs took 112–132 ms on the Windows development host with a 125.8 MiB process peak RSS. Benchmark the full application on the intended Render plan before release. Passphrases allow 12–128 Unicode characters and up to 512 UTF-8 bytes without trimming or composition rules.
- Initial fixed-window limits reserve both network and normalized-identifier capacity before credential work. Login permits 5 attempts per identifier and 30 per network per 15 minutes. Registration permits 3 per identifier and 5 per network per hour. Resend and recovery each permit 3 per identifier and 20 per network per hour. Verification permits 30 per network per 15 minutes, and reset permits 20 in the same window. Count successful attempts too so concurrent requests cannot start excess hashing work. Scoped HMAC keys protect identifier and network values in durable storage. Tune temporary throttles and ingress trust against staging traffic.
- Use SHA-256 for high-entropy token lookup and a separate AES-256-GCM key for email payloads. Bind encrypted payloads to the job key. Auth token account versions guard stale issuance during password reset. The verification and reset pages read token fragments and submit only on explicit user action.
- Auth mail claims have a 60-second lease, five attempts for known-safe retries, exponential backoff starting at 30 seconds and a five-second provider timeout. A two-second poll processes one job at a time. Reclaim expired unstarted jobs and mark uncertain sends for review without dispatching again. Retain sanitized terminal metadata for 30 days and purge encrypted payloads at terminal state. Keep Resend tracking disabled for these links.

[OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) · [Resend idempotency keys](https://resend.com/docs/dashboard/emails/idempotency-keys)

## M2A final security review decisions

- Verification requires the email token and the password chosen at registration. This adds password proof to the token-only SDD request shape without changing the endpoint or its success response. Verification also permits at most five password attempts per token per 15 minutes. A mailbox owner who cannot provide the registration password can use recovery to choose a new password and verify ownership in one transaction. This prevents activation of a credential chosen by someone else. Unconsumed links issued to the same account remain usable until completion or expiry. Successful verification consumes its verification links. Password reset consumes both verification and recovery links and increments the credential version.
- Session renewal compares expiry against MongoDB's current time at the conditional write. It also fences on the existing activity timestamp, the absolute deadline and the absence of revocation. A competing update causes a fresh authorization read. Default Express proxy trust ignores forwarded addresses. A nonzero hop count requires a fixed ingress path that prevents direct origin access and supplies the correct client address. Verify that topology on Render before enabling it.
- TRD MAIL-T01 names the Resend SDK. M2A uses Node's maintained `fetch` with a fixed HTTPS endpoint, bearer authorization, a five-second deadline, disabled redirects, a stable idempotency key and sanitized result classification. The smaller integration preserves the required behavior without another dependency. A valid provider message ID records acceptance. Timeout, uncertain HTTP outcomes or an invalid success response require reconciliation. Live inbox delivery and tracking settings still require provider verification. [Resend send email API](https://resend.com/docs/api-reference/emails/send-email)
- Node 24.20.0 is pinned locally and in CI. Node added `crypto.argon2` in 24.7.0. The chosen settings use up to about 64 MiB of Argon2 working memory for two concurrent hashes, in addition to normal process memory. The review reran four concurrent pairs in a standalone Windows harness while local checks were active. The pairs took 154–203 ms and peak process RSS was about 115 MiB. Verify the full application under load on the selected Render plan. [Node crypto documentation](https://nodejs.org/download/release/v24.20.0/docs/api/crypto.html#cryptoargon2algorithm-parameters-callback)

## M2B reader account management decisions

- Use one existing Blogsy session model for password and Google sign-in. Use the maintained OpenID Connect client with explicit ID-token signature verification, Google discovery, a five-second provider-request deadline and a ten-minute single-use authorization context. An authenticated operation additionally binds the context to the session and credential version.
- Password holders use current-password proof. Sensitive operations use a ten-minute single-use proof scoped to one account, session and operation. Google-only readers use the same linked subject plus a signed Google authentication time within five minutes. A missing or stale authentication time fails closed, and live provider behavior is a release gate.
- Revoke all sessions after successful password and email changes or Google linking. A verified email change checks uniqueness again in its transaction and leaves the provider-subject association intact. Manual linking requires a verified existing Blogsy account and recent password proof. A reader who has lost proof can use M2A recovery before linking.
- Reader deletion immediately revokes credentials and queues recovery-safe identity cleanup using the existing job lease. Short-lived HMAC guards deny Google attempts initiated before deletion. A later registration is a new reader account with a new ID. Backup restoration still requires an approved durable deletion ledger or operational procedure under SDD section 10.4.
- Keep avatar uploads and voice or device-specific verification with their assigned milestones. Expose profile and actual session timestamps without guessing device, location or activity.

## M2B final security review decisions

- Require Google-authoritative current mailbox ownership for first-time provisioning. A verified claim for a third-party mailbox can outlive ownership. Route those readers through Blogsy mailbox verification and explicit linking with recent password proof. [Google ID token guidance](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token)
- Google account selection provides continuity for the authorization attempt. The sensitive-action proof itself requires a signed auth_time inside the five-minute window and rejects a timestamp beyond token issuance or the current clock allowance. Google documents requesting auth_time through claims. Live support for forcing fresh authentication remains a release verification item. [Google OIDC reference](https://developers.google.com/identity/openid-connect/reference)
- Refresh the expiring Google deletion guard atomically with final removal. Exhausted account-cleanup jobs retain a recovery reference for review instead of disappearing through the job TTL. A cleanly completed job removes the reference. Long-term deletion retention remains an M8 policy decision.

## M2C Studio owner security decisions

- Bootstrap one ADMIN through an authenticated operations command. The partial unique ADMIN index and normalized email index enforce ownership and keep existing readers separate. Password recovery is an offline operation and preserves current MFA unless the operator explicitly resets it.
- Reuse the opaque session model. Studio uses 12-hour idle and 24-hour absolute limits, five-minute browser-bound challenges with five reserved attempts, and ten-minute single-use password-plus-TOTP proof. Use six-digit, 30-second TOTP with one neighboring step in either direction and atomically reject repeated or older steps. Recovery codes are generated as ten independently random 132-bit values and require the Studio password at sign-in.
- Use the maintained otplib library for authenticator interoperability and qrcode for server-local QR rendering. Keep MFA encryption separate from mail, CSRF and rate keys. A new key identifier is deployed with an authorized offline MFA reset until a managed key-rotation procedure is implemented. No credentials or tokens enter the security audit metadata.
- Challenge status provides sanitized phase and setup state for route reloads. Explicit challenge cancellation invalidates the prior setup without using a GET mutation. Administrator operations use separate authorization on the existing Express router and reuse owned-session list and revocation behavior.
- Regeneration revokes previous sessions and rotates to one new MFA session. Re-enrollment revokes all privileged state before setup and recovers from interruption by starting enrollment again with the owner password. Publishing routes remain closed until their feature authorization is implemented.
- Declare POST on Studio credential forms so the browser's native fallback keeps passwords and verification codes out of URLs before hydration or when scripts are unavailable. The same-origin CSRF-protected JSON API remains the authentication entry point.

## M3A private editorial decisions

- Use transactional draft slug reservations and one private working version per article. Reservation is separate from public visibility. Compare-and-set updates increment only for changed content. Explicit saves checkpoint canonical content, keeping 50 ordinary revisions plus protected references through bounded transactional pruning.
- M3A uses Tiptap's open-source editor extensions and an explicit server-side document allowlist and escaping renderer. Store schema version, deterministic HTML, extracted text and headings in the same draft write. M3B will extend the document with approved asset references, and M3C will update live taxonomy and series membership only on publication.
- Track an explicit checkpoint failure separately from the working draft save. Retrying a failed checkpoint repeats that operation with the confirmed draft version. Normalize slugs before comparing a lost save response against server state, and keep the leave warning active when persistence is uncertain.

## M3B private media decisions

- Process bounded multipart uploads on the existing server after authentication, origin, CSRF and rate checks. Use Sharp to validate decoded bytes, orient and re-encode a canonical private source and create private WebP derivatives.
- Persist asset ownership and cleanup intent before writing private R2 objects. Reference creators fence on the asset in the same transaction as the draft, snapshot, series or profile change. Durable jobs reconcile partial writes and delete exact asset-owned keys.
- Keep the media storage adapter explicitly configured and server-only. The isolated loopback test environment can opt into bounded memory storage. Saved-draft preview resolves validated assets through authenticated same-origin delivery. M3C owns public visibility and promotion.
- Normalize full-resolution private sources to high-quality JPEG for opaque images or PNG for transparency. Reuse the normalized source for derivatives to avoid expensive input decoding and AVIF or WebP re-encoding at full size. Render memory sizing stays open until Linux and staging measurements are available.
- Use create-only uploads and private zero-byte markers for uncertain writes. Exact-key cleanup overwrites any stored image data and fences later conditional commits. Successful assets with confirmed writes use exact-key deletion. Keep failed and deleted key records for reconciliation.

## M3C initial-release media delivery

- The owner approved one private R2 bucket per environment and application-controlled delivery at stable media URLs. Only committed live revision references authorize public derivative bytes. Verify private derivatives before publication, recheck references in the transaction, and use no-store on delivery. Unpublishing revokes the last live reference without deleting bytes that a draft, retained revision or another live article needs.
- Defer the separate public bucket, CDN promotion and CDN retraction until measured traffic, cost or performance justify them. Preserve the existing private upload admission, immutable keys, late-write fencing and exact-key reconciliation. Measure live R2 latency, delivery traffic, Render memory and outbound bandwidth in staging.
