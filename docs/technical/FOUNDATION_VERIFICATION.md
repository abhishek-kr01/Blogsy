# M0 foundation verification

Local verification used Windows, Node.js 24.20.0, npm 12.2.3, Chromium from Playwright 1.65.2, and an isolated MongoDB Community 8.0.4 process with a temporary data directory.

## Repository

- `git ls-remote --heads --tags origin` reported only `refs/heads/main` at `ff85d558d10787e59f28f1913db57536b411a470`. The ZIP matched all 86 file blobs in that commit.
- `git cat-file -t v1.0.0` returned `tag`. The tag points to the same V1 commit as local `main` and `origin/main`. The public V1 Vercel URL answered a read-only HEAD request with HTTP 200. The deployed commit SHA was unavailable.
- All six approved documents were copied and compared byte for byte with their attachments.

## Commands and results

| Command or check                                              | Result                                                                                                                            |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `npm ci`                                                      | Passed from the root lockfile                                                                                                     |
| `npm audit --audit-level=moderate`                            | Reported zero vulnerabilities                                                                                                     |
| `npm run lint`                                                | Passed                                                                                                                            |
| `npm run format:check`                                        | Verified with Prettier                                                                                                            |
| `npm run typecheck`                                           | Passed for all workspaces and test tooling                                                                                        |
| `npm run test:unit`                                           | 14 passed                                                                                                                         |
| `npm run test:integration` with a disposable loopback MongoDB | 8 passed                                                                                                                          |
| `npm run build`                                               | Passed using the standard Next.js build and compiled Express entry point                                                          |
| `npm run test:e2e`                                            | 4 passed in Chromium against the production server                                                                                |
| `npm run dev`                                                 | Started the Express listener and served Next.js on the same origin                                                                |
| Production entry and shutdown                                 | Served health and SSR HTML, handled Windows Ctrl+Break, logged shutdown completion, exited with code 0, and released its listener |

## Architecture checks

| Check                         | Observed behavior                                                                                                                                                                                                               |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Single origin, SSR and REST   | Production Chromium received SSR HTML, health endpoints, and structured `/api/v1` 404 JSON on one HTTP origin.                                                                                                                  |
| RSC and client navigation     | Clicking Studio fetched a `text/x-component` response. The browser retained the same document across Studio, My Library, and sign-in.                                                                                           |
| Assets and images             | The favicon, a hashed Next.js script, and the optimized local PNG returned successfully.                                                                                                                                        |
| Status and security headers   | The rendered page returned HTTP 200 and security/request ID headers. An unknown URL returned an HTML 404, and a trailing-slash URL returned HTTP 308 to its canonical path.                                                     |
| Theme                         | Chromium honored the OS dark preference and retained an explicit light selection after reload.                                                                                                                                  |
| Development Fast Refresh      | A temporary theme-option text edit appeared over the Next.js HMR connection with the original browser document and theme intact. Next.js allows loopback requests from `127.0.0.1` via its development-only origin setting.     |
| Streaming                     | The production home page used HTTP chunked transfer. A local development probe delayed a Suspense child by 650 ms. HTTP chunking delivered the fallback 643 ms before the final heading through Express. The probe was removed. |
| Server-only workspace imports | SSR used a guarded backend query. A temporary client import of the same query caused the expected Next.js compiler error. The probe was removed.                                                                                |
| Request stream ownership      | Supertest posted JSON-formatted bytes to an injected fallback and received the byte-identical payload. Body parsing remains route-specific for future signed webhook handlers.                                                  |
| Health behavior               | Liveness returned 200. Readiness returned 503 without MongoDB and against an unreachable test socket, and returned 200 after a ping to the disposable MongoDB. Closing that connection restored readiness to 503.               |

## Review remediation

- **MongoDB readiness deadline.** Before the fix, the installed driver left a stalled ping pending past 1.5 seconds because its `Db.command` ignored `timeoutMS`. The one-second probe deadline now cancels the driver operation. Concurrent HTTP probes shared one ping, returned 503 within the tested tolerance, and left no blocked ping socket. A later probe returned 200. A separate integration test cancelled an in-flight ping on shutdown. If the database is still opening, readiness stops waiting at its deadline and reuses the connection attempt on later probes.
- **Development shutdown.** Before the fix, an open Playwright Chromium Fast Refresh socket held the HTTP listener open until the ten-second cutoff and the process exited 1. The fix closes upgraded sockets, drains ordinary responses, awaits Next.js and MongoDB cleanup, and flushes logs. The final local probe held a real browser connection and an active chunked SSR response while sending Ctrl+Break twice. The stream completed, cleanup ran once, the listener closed, and the process exited 0 after 2.24 seconds. Development and production also released their listeners and exited 0 with no browser connection. The temporary stream delay was removed.
- **Startup configuration.** Before the fix, the app accepted an invalid MongoDB port that the driver rejected. The native driver now validates ports and options before listening without connecting. Unit tests cover regular and SRV URIs, malformed strings, invalid ports, unsupported options, optional development configuration, and sanitized errors. The startup regression test observed exit 1 before listening and confirmed that neither credentials nor the URI appeared in the output.

The remediation used only loopback test infrastructure. Local `main`, `origin/main`, and the commit referenced by the annotated `v1.0.0` tag still resolve to `ff85d558d10787e59f28f1913db57536b411a470`. The tag object is still `6a6177e5a275d26070285109c234716e78276521`.

## Dependency versions

The manifests and [root lockfile](../../package-lock.json) record exact direct and transitive versions.

| Area                  | Direct versions                                                                                                                                                                                              |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Frontend runtime      | Next.js 16.5.0, React and React DOM 19.3.1, Tailwind CSS and its PostCSS plugin 4.3.5, PostCSS 8.5.34                                                                                                        |
| Theme and components  | Geist 1.9.2, Source Serif 4 5.3.1, next-themes 0.4.6, Lucide React 1.87.0, class-variance-authority 0.7.1, clsx 2.1.1, tailwind-merge 3.7.3                                                                  |
| Backend and contracts | Express 5.3.0, Mongoose 9.13.2, Pino 10.4.0, Zod 4.6.7, mongodb-connection-string-url 7.0.3, server-only 0.0.1                                                                                               |
| Quality and tests     | TypeScript 6.0.3, ESLint 10.16.0, @eslint/js 10.0.1, Next ESLint plugin 16.5.0, React Hooks ESLint plugin 7.1.1, typescript-eslint 8.74.0, Prettier 3.10.2, Vitest 5.1.2, Supertest 7.3.2, Playwright 1.65.2 |

## Git and hosted CI closure

- The [foundation commit](https://github.com/abhishek-kr01/Blogsy/commit/ac5ad340cbb11682aaa8663a286aaedf81a82bf8) contains the approved M0 implementation and all three review remediations. The pre-commit scope review included untracked files. Gitleaks found no leaks, and the six staged specifications matched the original attachments byte for byte.
- The [first hosted run](https://github.com/abhishek-kr01/Blogsy/actions/runs/47193477609) stopped at formatting because the Gitleaks action produced a root-level `results.sarif` report. The [CI correction](https://github.com/abhishek-kr01/Blogsy/commit/5a5715c2d46eb6aa4eceae78e5a77ddbe074a879) excludes that generated file from Git and Prettier. Gitleaks and Prettier both ran in the successful workflow.
- The [successful hosted run](https://github.com/abhishek-kr01/Blogsy/actions/runs/47193823803) passed dependency installation, dependency audit, formatting, ESLint, strict type checking, 14 unit tests, 8 integration tests, the production build, and 4 Playwright tests. The hosted audit reported zero vulnerabilities.
- The remote `dev` branch tracks the M0 work. Local `main`, GitHub `main`, and GitHub's published `v1.0.0` all resolve to `ff85d558d10787e59f28f1913db57536b411a470`. The annotated tag object is `6a6177e5a275d26070285109c234716e78276521` on both local and remote.
- GitHub recorded Vercel previews for the dev pushes. Its latest production deployment records for both V1 projects, `4520574643` and `4520574637`, still pointed to the V1 baseline after the branch and tag pushes.

## Outstanding verification

- **Render, M8 release readiness.** Verify staging ingress, bind port, deploy health checks, and graceful shutdown.
- **MongoDB Atlas, M2 identity and M8 release readiness.** Verify network access, least-privilege credentials, and database isolation in staging, then verify the production configuration before rollout.
- **Cloudflare R2, M3 publishing and M8 release readiness.** Verify bucket permissions, private and public asset behavior, and the live-publication visibility gate.
