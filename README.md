# Blogsy V2

Blogsy is an independent personal publication about software engineering, web development, AI, careers, and projects. Readers can browse and search published writing, save articles to My Library, and join moderated discussions. The author manages the publication through Blogsy Studio.

[Live website](https://blogsy.poddarji.com) · [Articles](https://blogsy.poddarji.com/articles) · [Release notes](docs/RELEASE_NOTES.md) · [Project status](docs/PROJECT_STATUS.md)

## Production screenshots

Captured from the live website on December 8, 2026.

![Blogsy homepage with its editorial introduction, topic links, and featured article](docs/screenshots/homepage.webp)

![Published Blogsy architecture article with its headline, reading controls, and cover image](docs/screenshots/article.webp)

## Features

- **Publication** — search, categories, tags, series, featured and recent articles, responsive reading, SEO metadata, sitemap, and RSS.
- **Reader accounts** — email verification and recovery, Google sign-in, account settings, bookmarks, likes, opt-in history, discussions, feedback, and notifications.
- **Studio** — administrator MFA, a Tiptap editor with autosave, revision history, private previews, scheduled publishing, moderation, subscriber management, analytics, and publication settings.
- **Media and communication** — private Cloudflare R2 storage with access-controlled delivery, Resend email, newsletter consent and unsubscribe, and manually dispatched campaigns.
- **Writing tools** — a private ideas workspace and optional Gemini assistance with review before insertion.

## Architecture

The Next.js 16 and React 19 frontend, Express 5 API, and MongoDB-backed job processor share one Node.js 24 process and origin. Express handles `/api/v1` and health endpoints and delegates page requests to Next.js. Atlas and private R2 hold durable data. Render Free may suspend the process while idle, delaying scheduled and background work until the service wakes.

| Path                 | Role                                                           |
| -------------------- | -------------------------------------------------------------- |
| `client/`            | App Router pages, reading UI, Studio, Tailwind CSS, and Tiptap |
| `server/`            | Express, MongoDB/Mongoose, publishing, jobs, and providers     |
| `shared/`            | Shared TypeScript types, Zod schemas, and API contracts        |
| `server/tests/`      | Vitest unit and integration tests                              |
| `tests/e2e/`         | Playwright browser tests and automated accessibility checks    |
| `docs/`              | Specifications, milestones, release notes, and operations      |
| `.github/workflows/` | Foundation CI                                                  |

## Local development

Use Node.js **24.20.0** and npm **12.2.3** from the repository root.

```sh
npm ci
cp .env.example .env
npm run dev
```

In PowerShell, use `Copy-Item .env.example .env` for a fresh setup. Open [localhost:3000](http://localhost:3000).

- For database-backed development, set `APP_ENV=dev`, `MONGODB_DB=blogsy_v2_dev`, and supply a transaction-capable MongoDB replica-set URI whose database path matches. Development can render without MongoDB, but readiness returns 503 and database-backed features are unavailable.
- Follow [.env.example](.env.example) to set separate authentication keys and optional Google, Resend, R2, and Gemini values. The default mail sink discards mail. `AUTH_MAIL_TRANSPORT=local` uses a locally running Mailpit instance. Keep `.env` and `.env.prod` out of Git.
- Use isolated resources for development. Pointing another runtime at the same production Atlas cluster and `blogsy` database gives it access to the same records and job queue.

To build and run the compiled application, run `npm run build` followed by `npm start`. For checks, run `npm run format:check`, `npm run lint`, `npm run typecheck`, and `npm run test:unit`. Integration and browser tests use a disposable loopback replica set with `BLOGSY_TEST_MONGODB_URI` set to the test database. Install Chromium using `npm exec -- playwright install chromium`. The [Foundation CI workflow](.github/workflows/ci.yml) shows the full suite and fixture setup.

## Production deployment

Blogsy runs at [blogsy.poddarji.com](https://blogsy.poddarji.com) on one Render Free Web Service. Use the repository root, Node.js 24.20.0, and the `main` branch.

| Render field | Value                                                                     |
| ------------ | ------------------------------------------------------------------------- |
| Build        | `npx --yes npm@12.2.3 ci --include=dev && npx --yes npm@12.2.3 run build` |
| Start        | `npm start`                                                               |
| Health       | `/health/ready` for readiness and `/health/live` for process liveness     |
| Origin       | `APP_ORIGIN=https://blogsy.poddarji.com`                                  |
| Database     | `MONGODB_DB=blogsy`                                                       |

Set `APP_ENV=prod` and configure secrets in Render. Follow the [operating and rollback instructions](docs/technical/M8_RELEASE_READINESS.md#render-free-configuration) for provider callbacks, scoped credentials, health checks, manual deployment, and recovery.

The original release remains available at [`v1.0.0`](https://github.com/abhishek-kr01/Blogsy/tree/v1.0.0).
