# README Fork Update — Design Spec

**Date:** 2026-07-12
**Goal:** Update README.md to document this fork's features and Docker self-hosting, while preserving the upstream README below a separator.

## Approach

**Prepended Hero Block** — add a self-contained section at the top of README.md covering fork identity, feature diff, and Docker quick start. The original upstream README content stays intact below a separator line. This avoids merge conflicts with upstream and keeps maintenance minimal.

## Structure

### Section 1: Fork Banner

A blockquote identifying this as a self-hosted fork of RSSNext/Folo, with a link back to upstream. No additional badges (the fork has no app store listings or independent status page).

### Section 2: What's Different in This Fork

Bullet list of 5 key features unique to this fork:

1. **Self-hosted backend (Forage)** — Hono API server with Postgres + Redis, replacing the upstream cloud service; auto DB migrations on startup.
2. **One-click Docker deployment** — `docker compose up -d` with prebuilt images (`jhangyu/forage`, `jhangyu/folo` on Docker Hub).
3. **Card View & List View** — two additional feed view modes (FeedViewType 7 and 6) with lightbox reader and inline expand.
4. **Adaptive feed crawl** — per-subscription refresh interval settings with manual/auto scheduling split.
5. **No OPML import quota** — unlimited feed import (upstream enforces a quota).

### Section 3: Self-Hosted Quick Start

Numbered steps:

1. Clone the repo
2. Copy `apps/forage/.env.example` to `.env` at repo root, fill in required values
3. `docker compose up -d`
4. Open `http://localhost:2234`

Followed by two tables:

**Required `.env` variables:**

| Variable            | Description                                          |
| ------------------- | ---------------------------------------------------- |
| `POSTGRES_PASSWORD` | PostgreSQL password                                  |
| `REDIS_PASSWORD`    | Redis password                                       |
| `BETTER_AUTH_URL`   | Public URL of the Forage server (for auth callbacks) |
| `AUTH_SECRET`       | Random secret, min 32 chars                          |
| `CORS_ORIGIN`       | Allowed origins, comma-separated                     |

**Optional variables:**

| Variable       | Default                 | Description          |
| -------------- | ----------------------- | -------------------- |
| `WEB_PORT`     | 2234                    | Folo web UI port     |
| `SERVER_PORT`  | 3000                    | Forage API port      |
| `VITE_WEB_URL` | `http://localhost:2234` | Public URL of web UI |

### Section 4: Separator + Original README

A horizontal rule and one-line note: _"Below is the original upstream README from RSSNext/Folo."_ Then the full original README content follows unchanged.

## Language

English throughout.

## Docker Image Registry

Docker Hub: `jhangyu/forage` and `jhangyu/folo`. Current latest version: 0.10.2.

## Non-goals

- No screenshots of new view modes (can be added later if desired).
- No developer setup guide changes (CLAUDE.md and CONTRIBUTING.md already cover that).
- No i18n of the README itself.

## Acceptance Criteria

1. README.md starts with the fork banner blockquote.
2. "What's Different" section lists all 5 features.
3. "Self-Hosted Quick Start" section has the 4-step guide + env var tables.
4. Separator line exists between fork content and upstream content.
5. Original upstream README content is fully preserved below the separator.
6. All links are valid (no broken URLs to check — only upstream GitHub link and localhost references).
7. No emoji in the fork sections (upstream sections keep their existing emoji).
