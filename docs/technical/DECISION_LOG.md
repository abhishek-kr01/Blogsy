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
