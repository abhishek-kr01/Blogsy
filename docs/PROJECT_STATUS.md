# Blogsy V2 status

## M0 foundation

**M0 is complete on `dev`.** The approved foundation and its three review remediations are in [`ac5ad34`](https://github.com/abhishek-kr01/Blogsy/commit/ac5ad340cbb11682aaa8663a286aaedf81a82bf8). Hosted Foundation CI passed on [`5a5715c`](https://github.com/abhishek-kr01/Blogsy/commit/5a5715c2d46eb6aa4eceae78e5a77ddbe074a879), including 14 unit, 8 integration, and 4 Playwright tests. [Hosted run](https://github.com/abhishek-kr01/Blogsy/actions/runs/47193823803)

Local `dev` tracks `origin/dev`. Local `main`, GitHub `main`, and the published annotated `v1.0.0` tag resolve to the V1 commit `ff85d55`. GitHub recorded Vercel previews for the dev pushes and retained the existing V1 production deployment records.

- Three npm workspaces, one root lockfile, strict TypeScript, lint, formatting, and GitHub Actions checks.
- Express custom server and Next.js route groups on the same origin.
- Environment isolation, structured errors and request logging, live and ready health probes, and a shared API contract.
- Minimal theme and component primitives for the design handoff.
- All six supplied specifications copied with their original bytes.

## M0 review remediation

- Readiness now cancels stalled MongoDB pings at the one-second probe deadline or on shutdown. Concurrent callers share a probe, and later probes can recover.
- The server closes development WebSockets during shutdown and lets active HTTP responses finish before cleaning up Next.js and MongoDB.
- Startup validates MongoDB ports and options with the native driver before listening. Invalid settings produce a sanitized error.

## Outstanding provider verification

- **Render, M8 release readiness.** Verify live staging startup, ingress, health checks, and graceful shutdown before production rollout.
- **MongoDB Atlas, M2 identity and M8 release readiness.** Verify staging connectivity, scoped credentials, and environment isolation before validating production configuration.
- **Cloudflare R2, M3 publishing and M8 release readiness.** Verify bucket permissions, private and public asset access, and the publication visibility gate.

See the [verification record](technical/FOUNDATION_VERIFICATION.md) for the M0 Git and CI evidence.

## M1A design system

The design-system foundation passed local review and is approved for commit. The review resolved tooltip dismissal and narrow-screen fit, navigation-overlay dismissal, and password field styling. The local regression suite passed 42 unit, 8 integration, and 12 Chromium tests, including four axe scans. Milestone closure is pending hosted Foundation CI on `dev`. The [M1A implementation record](design/M1A_IMPLEMENTATION.md) tracks the Stitch references, component inventory, and verification limits. M1B and later milestones remain unstarted.
