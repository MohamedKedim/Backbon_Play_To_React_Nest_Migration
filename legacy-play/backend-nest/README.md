# backend-nest

Part 3 of the modernization assessment. A **NestJS** service that owns the
single migrated endpoint — `POST /api/tasks` — while the Play backend keeps
serving everything else. Both share the one Aiven Postgres database. See the
full reasoning in [../docs/backend-architecture.md](../docs/backend-architecture.md).

## What this service does

- Implements exactly one route: `POST /api/tasks`.
- Reproduces Play's JSON contract **byte-for-byte** (field names, status enum,
  `201` on create, `{"error": "..."}` on validation failure, and Java
  `Instant.toString()` timestamp formatting). Enforced by a golden contract
  test.
- Talks to the same `tasks` table as Play via `pg`. It never runs migrations —
  Play Evolutions still owns the schema.

## Layout

```
src/
  main.ts                     bootstrap, :3000, registers PlayErrorFilter
  app.module.ts
  db/db.module.ts             shared pg Pool (PG_POOL), TLS to Aiven
  tasks/
    tasks.controller.ts       @Post('api/tasks'), 201
    tasks.service.ts          validation — line-for-line port of Play's
    tasks.repository.ts        INSERT ... RETURNING (mirrors Play's SQL)
    task-contract.ts          status parse + Java Instant timestamp formatter
  common/play-error.filter.ts reshapes 400s into Play's {"error": "..."} body
test/contract.mjs             golden parity test: Play vs Nest
```

## Run locally

```bash
cp .env.example .env         # fill in the same Aiven creds Play uses
npm install
npm run build
npm start                    # listens on :3000
```

Smoke test (direct, bypassing the proxy):

```bash
curl -s -XPOST localhost:3000/api/tasks \
  -H 'content-type: application/json' -d '{"title":"hello"}'
```

## Prove contract parity (both backends must be up)

```bash
PLAY=http://localhost:9000 NEST=http://localhost:3000 npm run contract-test
```

## How it plugs into the running app

A reverse proxy sits in front of both services and routes
`POST /api/tasks` here, everything else to Play. For production that's
[../proxy/Caddyfile](../proxy/Caddyfile) / [../proxy/nginx.conf](../proxy/nginx.conf)
(wired by [../docker-compose.yml](../docker-compose.yml)). For local
verification without installing nginx/Caddy, the zero-dependency
[../proxy/dev-proxy.mjs](../proxy/dev-proxy.mjs) implements the identical rule:

```bash
node ../proxy/dev-proxy.mjs        # :8080 → POST /api/tasks=nest, else=play
```

Then load the whole app at `http://localhost:8080` — the Backbone form's
create is served by NestJS, the list by Play, and the user can't tell.
