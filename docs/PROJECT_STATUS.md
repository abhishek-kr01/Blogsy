# Blogsy V2 status

## M0 foundation

The V2 foundation is on local `dev` for review. Local `main` and the annotated V1 tag resolve to `ff85d55`. The branch contains uncommitted changes and has no remote deployment configured.

- Three npm workspaces, one root lockfile, strict TypeScript, lint, formatting, and GitHub Actions checks.
- Express custom server and Next.js route groups on the same origin.
- Environment isolation, structured errors and request logging, live and ready health probes, and a shared API contract.
- Minimal theme and component primitives for the design handoff.
- All six supplied specifications copied with their original bytes.

## M0 review remediation

- Readiness now cancels stalled MongoDB pings at the one-second probe deadline or on shutdown. Concurrent callers share a probe, and later probes can recover.
- The server closes development WebSockets during shutdown and lets active HTTP responses finish before cleaning up Next.js and MongoDB.
- Startup validates MongoDB ports and options with the native driver before listening. Invalid settings produce a sanitized error.

See the [verification record](technical/FOUNDATION_VERIFICATION.md) for executed checks and remaining gates. M1 is the experience foundation using the approved Stitch designs. It remains pending owner review of M0.
