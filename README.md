# Blogsy V2

Blogsy is a personal publication with a reader space called My Library and an administrator workspace called Blogsy Studio. This checkout includes the M1 experience foundation and M2A reader accounts. Verified readers can access My Library. Studio access is reserved for the administrator authentication milestone.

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

Development and test can render without MongoDB. `GET /health/live` returns 200 while the process serves traffic. `GET /health/ready` returns 503 until the environment-matched database answers a ping and the identity indexes initialize. To enable reader authentication, use a replica set and include the environment database in `MONGODB_URI`. For example, a local development server can use `mongodb://127.0.0.1:27017/blogsy_v2_dev?replicaSet=blogsy_local`. Use a least-privilege database user per environment when configuring Atlas. Store provider credentials in local environment configuration or the hosting secret store.

Generate separate authentication keys and choose the email transport using the [M2A setup instructions](docs/technical/M2A_IMPLEMENTATION.md#email-and-runtime-configuration). The default sink discards email. The local Mailpit option provides a browser inbox for verification and recovery links.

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
| `npm run test:integration` | Exercise Express, identity transactions, and MongoDB failure handling  |
| `npm run test:e2e`         | Exercise the production server in Chromium after a build               |

Install the browser once with `npm exec -- playwright install chromium`. Use a fresh loopback MongoDB replica set and set `BLOGSY_TEST_MONGODB_URI` to a URI such as `mongodb://127.0.0.1:27017/blogsy_v2_test?replicaSet=blogsy_local` for integration tests and the full browser suite. The browser tests use ports 4173–4175 and a fake local inbox on port 8025. GitHub Actions starts a disposable replica set.

## Architecture

- `client/` contains the Next.js App Router, route groups, theme tokens, and a shadcn-compatible component foundation.
- `server/` contains the Express application and Node.js entry point. Express owns `/api/v1` and health endpoints, then delegates to Next.js on the same listener.
- `shared/` publishes environment-independent response types, Zod schemas, and constants.
- `server/tests/` and `tests/e2e/` cover runtime configuration, HTTP behavior, and the frontend integration.
- `docs/` contains the six supplied specifications and the status, decisions, and verification records.

The [project status](docs/PROJECT_STATUS.md), [decision log](docs/technical/DECISION_LOG.md), and [verification record](docs/technical/FOUNDATION_VERIFICATION.md) track the foundation. The annotated local tag `v1.0.0` points to the V1 `main` baseline.
