# Task Manager — legacy modernization reference

A small Task app used to demonstrate an **incremental** modernization of a
legacy stack, in four parts:

| Part | Theme | What's in the repo |
|------|-------|--------------------|
| 1 | Legacy baseline | Play Framework (Java) backend + Backbone.js frontend, one Postgres DB |
| 2 | Frontend migration | One Backbone view replaced by a **React + TypeScript** component (`frontend-react/`) |
| 3 | Backend migration | `POST /api/tasks` moved to a **NestJS** service (`backend-nest/`) behind a reverse proxy (`proxy/`) |
| 4 | Design doc | [`docs/migration-design.md`](docs/migration-design.html) + the two architecture docs below |

The whole point: at every step the app keeps working. Backbone and React run
side by side; Play and NestJS run side by side; the database never moves.

**Architecture docs**
- [`docs/frontend-architecture.md`](docs/frontend-architecture.md) — Backbone → React detail
- [`docs/backend-architecture.md`](docs/backend-architecture.md) — Play → NestJS detail
- [`docs/migration-design.html`](docs/migration-design.html) — the Part 4 design document

---

## Prerequisites

| Tool | Version | Notes |
|------|---------|-------|
| JDK | **17** (Temurin) | Play rejects newer JDKs. Pinned via `.sbtopts` → no action needed if JDK 17 is installed. |
| sbt | 1.9+ | Play's build tool |
| Node.js | 18+ (tested on 22) | for the React build and the NestJS service |
| PostgreSQL | 13+ | your own local instance, or any hosted Postgres (e.g. Aiven) |

You do **not** need Docker to run locally (a `docker-compose.yml` is provided
as the production-shaped alternative — see the end).

---

## 1. Database

You need one empty Postgres database. The schema is created **automatically**
on first request by Play Evolutions (`play.evolutions.db.default.autoApply = true`),
so you only need an empty DB and credentials — no manual table creation.

Create a database, e.g.:

```bash
createdb tasks
```

Both backends read their credentials from **gitignored** files. Create them
from the examples:

```bash
cp conf/local.conf.example conf/local.conf
cp backend-nest/.env.example backend-nest/.env
```

Then edit both to point at your database. They use different URL formats for
the **same** database:

- `conf/local.conf` (Play, JDBC form):
  ```
  db.default.url      = "jdbc:postgresql://localhost:5432/tasks"
  db.default.username = "YOUR_USER"
  db.default.password = "YOUR_PASSWORD"
  ```
- `backend-nest/.env` (NestJS, node-postgres form):
  ```
  DATABASE_URL=postgres://YOUR_USER:YOUR_PASSWORD@localhost:5432/tasks
  PORT=3000
  ```

> Using a hosted DB that requires TLS (e.g. Aiven)? Append `?sslmode=require`
> to both URLs. The NestJS service already handles the TLS handshake.

---

## 2. Build the two Node sub-projects (one-time)

React bundle (Part 2) — outputs to `public/javascripts/react/dist/`:

```bash
cd frontend-react
npm install
npm run build
cd ..
```

NestJS service (Part 3):

```bash
cd backend-nest
npm install
npm run build
cd ..
```

---

## 3. Run everything

Open **three terminals**, all from the project root.

**Terminal 1 — Play backend (:9000)**
```bash
sbt run
```
First start is slow: Play compiles lazily, so the DB connection and the
Evolutions schema creation happen on the *first HTTP request*. Give the first
page load ~20s.

**Terminal 2 — NestJS service (:3000)**
```bash
cd backend-nest && npm start
```

**Terminal 3 — reverse proxy (:8080)**
```bash
node proxy/dev-proxy.mjs
```

Now open the app **through the proxy**:

<http://localhost:8080>

> Use `:8080`, not `:9000`. The proxy is what routes `POST /api/tasks` to
> NestJS and everything else to Play. Hitting Play directly would send the
> create to Play instead.

---

## 4. What you should see (and how to verify)

- The Tasks page loads. The **task list is rendered by React**; the **add
  form is Backbone**. Both share one Backbone Collection.
- **Add a task.** The form's `POST /api/tasks` is served by **NestJS**, writes
  to the shared DB, and the React list updates instantly. Changing a status
  or deleting still goes to **Play** (`PUT`/`DELETE`).

Prove the routing (watch the `x-upstream` header):

```bash
curl -s -D - -o /dev/null -X POST -H "Content-Type: application/json" \
  -d '{"title":"routing-check"}' http://localhost:8080/api/tasks | grep -i "x-upstream"
# -> x-upstream: nest

curl -s -D - -o /dev/null http://localhost:8080/api/tasks | grep -i "x-upstream"
# -> x-upstream: play
```

Prove contract parity (Play vs NestJS produce byte-identical JSON — both
backends must be running):

```bash
cd backend-nest
PLAY=http://localhost:9000 NEST=http://localhost:3000 npm run contract-test
```

---

## Ports

| Service | Port | Notes |
|---------|------|-------|
| Play | 9000 | frontend shell, assets, most of the API |
| NestJS | 3000 | the one migrated endpoint, `POST /api/tasks` |
| Dev proxy | 8080 | **open the app here** |

---

## Repo layout

```
app/                     Play backend (Java): controllers, model, repository, Twirl views
conf/                    routes, application.conf, evolutions, local.conf (gitignored)
public/javascripts/      Backbone app + vendored jQuery/Underscore/Backbone
  react/dist/            built React bundle (gitignored, produced by frontend-react)
frontend-react/          Part 2 — React + TS source (Vite)
backend-nest/            Part 3 — NestJS service (owns POST /api/tasks)
proxy/                   reverse proxy: Caddyfile, nginx.conf, dev-proxy.mjs
docker-compose.yml       production-shaped topology (proxy + play + nest)
docs/                    architecture + migration design documents
```

---

## Production-shaped alternative (Docker)

Instead of the Node dev proxy, the real reverse-proxy configs
(`proxy/Caddyfile`, `proxy/nginx.conf`) are wired by `docker-compose.yml`,
which puts the proxy on `:80` with the same routing rule:

```bash
docker compose up --build
```

(You'll need the per-service env files in place, as in step 1.)
