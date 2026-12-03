# Blogsy V2

Blogsy is a personal publication with a reader space called My Library and an administrator workspace called Blogsy Studio. This checkout contains the M0 foundation. The pages at `/`, `/sign-in`, `/my-library`, and `/studio` are temporary routing checks and are marked `noindex`.

## Local setup

Use Node.js 24.20.0 and npm 12.2.3 from the repository root.

```sh
npm ci
npm run dev
```

Open [Blogsy locally](http://localhost:3000/). One HTTP listener serves both pages and operational endpoints. Frontend edits use Next.js Fast Refresh. The Node watcher restarts the development process for backend source changes. Restart `npm run dev` after modifying shared contracts or a compiled server query used by the frontend.

To check the production build locally:

```sh
npm run build
npm start
```

## Environment

Copy `.env.example` to `.env` in the repository root to override defaults. Stop the running server before changing ports. Set `APP_ORIGIN` to the corresponding scheme, host, and port without a trailing slash.

| Environment                               | `APP_ENV`                 | Database             |
| ----------------------------------------- | ------------------------- | -------------------- |
| V1 production                             | Existing V1 configuration | Existing V1 database |
| V2 development and local production build | `dev`                     | `blogsy_v2_dev`      |
| V2 automated tests                        | `test`                    | `blogsy_v2_test`     |
| V2 production                             | `prod`                    | `blogsy_v2_prod`     |

Development and test can render without MongoDB. `GET /health/live` returns 200 while the process serves traffic. `GET /health/ready` returns 503 until an enabled, environment-matched MongoDB connection answers a ping. To enable MongoDB, set `MONGODB_URI` with the environment database in its path. For example, a local development server can use `mongodb://127.0.0.1:27017/blogsy_v2_dev`. When using Atlas, create a separate least-privilege database user for each environment. Keep provider credentials in local environment configuration or the hosting secret store.

A future Render service uses `npm ci && npm run build` and `npm start`, binds the injected `PORT`, and uses `/health/ready` for deploy health checks. Set `APP_ENV=prod`, `MONGODB_URI`, `MONGODB_DB=blogsy_v2_prod`, and the canonical HTTPS `APP_ORIGIN`. Configure `TRUST_PROXY_HOPS` after verifying the ingress topology.

## Commands

| Command                    | Purpose                                                                |
| -------------------------- | ---------------------------------------------------------------------- |
| `npm ci`                   | Install the three workspaces from the root lockfile                    |
| `npm run dev`              | Start the development server                                           |
| `npm run build`            | Compile shared contracts and the backend, then build Next.js           |
| `npm start`                | Start the compiled custom server after building                        |
| `npm run lint`             | Run ESLint                                                             |
| `npm run format`           | Format foundation files with Prettier                                  |
| `npm run format:check`     | Verify formatting                                                      |
| `npm run typecheck`        | Generate Next.js route types and check all workspaces and test tooling |
| `npm run test:unit`        | Check runtime configuration and database isolation                     |
| `npm run test:integration` | Exercise Express via Supertest and check MongoDB-unavailable behavior  |
| `npm run test:e2e`         | Exercise the production server in Chromium after a build               |

Install the browser once with `npm exec -- playwright install chromium`. E2E uses port 4173 and provider-free test settings. To include the real-database integration test locally, start MongoDB with a fresh data directory and set `BLOGSY_TEST_MONGODB_URI` to its loopback URI ending in `/blogsy_v2_test`. The GitHub Actions job supplies an isolated MongoDB service automatically.

## Architecture

- `client/` contains the Next.js App Router, route groups, theme tokens, and a shadcn-compatible component foundation.
- `server/` contains the Express application and Node.js entry point. Express owns `/api/v1` and health endpoints, then delegates to Next.js on the same listener.
- `shared/` publishes environment-independent response types, Zod schemas, and constants.
- `server/tests/` and `tests/e2e/` cover runtime configuration, HTTP behavior, and the frontend integration.
- `docs/` contains the six supplied specifications and the status, decisions, and verification records.

The [project status](docs/PROJECT_STATUS.md), [decision log](docs/technical/DECISION_LOG.md), and [verification record](docs/technical/FOUNDATION_VERIFICATION.md) track the foundation. The annotated local tag `v1.0.0` points to the V1 `main` baseline.
