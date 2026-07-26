# Backend architecture & the NestJS migration (Part 3)

Companion to [frontend-architecture.md](frontend-architecture.md). That
document covered introducing React into the Backbone frontend without
breaking the API. This one covers the mirror image on the backend:
introducing **NestJS** alongside the existing **Play Framework** backend,
one endpoint at a time, without a big-bang rewrite — the **strangler-fig
pattern** applied to the server.

> **Status:** design document. No NestJS code has been written yet. This is
> the reasoned plan a reviewer (or the team) approves before implementation.
> The "Implementation appendix" at the end sketches the code that would be
> written when the work is greenlit.

---

## 1. Where we are today

The Play backend (Java 17, Play 3.0.11) is a single process on port `9000`
that does three jobs:

1. Serves the frontend shell — `GET /` → [AppController.index()](../app/controllers/AppController.java)
2. Serves static assets — `GET /assets/*file` (JS bundle, CSS, images)
3. Answers the JSON API — the full CRUD for `/api/tasks` in
   [TaskController.java](../app/controllers/TaskController.java)

All of it runs against **Aiven Postgres** (external, hosted), with the
schema owned by **Play Evolutions** ([conf/evolutions/default/1.sql](../conf/evolutions/default/1.sql)).

```
        Browser
           │
      Play :9000
      ┌────┴─────────────────────────┐
      │  GET /            (shell)     │
      │  GET /assets/*    (static)    │
      │  GET/POST/PUT/DELETE          │
      │       /api/tasks  (JSON API)  │
      └────┬─────────────────────────┘
           │
     Aiven Postgres  (schema via Play Evolutions)
```

### The two facts from Parts 1–2 that make this migration possible

Everything below rests on two deliberate decisions made earlier:

- **The API contract is pinned, not accidental.**
  [Task.toJson()](../app/models/Task.java) hand-serializes each task instead
  of relying on Play's default Jackson output. The comment in that method
  says why: Play's `ObjectMapper` has no `JavaTimeModule`, so `Instant`
  fields would render as `{seconds, nanos}` — and *"the NestJS service in
  Part 3 must produce byte-identical output, so the contract is pinned here
  deliberately."* The React frontend already consumes that exact contract as
  a named type, [`TaskJson`](../frontend-react/src/types.ts). Two consumers,
  one contract — and now a second *producer* has to match it.

- **The database is shared and external.** Part 1 chose hosted Aiven
  Postgres over an in-memory DB *specifically* so a second service could
  share it. NestJS connects to the same instance, same `tasks` table. No
  data migration, no dual-write — the two backends are just two clients of
  one database.

The frontend calls a stable `/api/tasks` surface and does not care which
process answers. That is the same property that made Part 2 work — used here
in the other direction.

---

## 2. Target coexistence architecture

A **reverse proxy** (nginx or Caddy) becomes the single public entry point.
It routes each request to Play or NestJS by path + method. Neither backend
knows the proxy exists; the frontend's base URL never changes.

```
                        Browser
                           │
                 Reverse proxy (nginx/Caddy) :80     ← single public entry
                  ┌────────┴──────────┐
        all other routes          POST /api/tasks
                  │                    │
             Play :9000           NestJS :3000
                  └─────────┬──────────┘
                            │
                  Shared Aiven Postgres
                  (schema owned by Play Evolutions during transition)
```

The assessment brief drew Play itself as the front door
(`Browser → Play → {Play APIs, NestJS APIs}`). We deliberately put a
dedicated proxy there instead. Rationale:

- Keeping Play as the gateway couples the **incumbent** to the migration —
  every route you move requires editing and redeploying Play, the very thing
  you're trying to stop touching.
- With a proxy, moving a route from Play to NestJS is a **config change**,
  not a code change in either service. The proxy rule is the unit of
  migration — and, as we'll see, the unit of rollback.
- It's the production-realistic shape: same-origin, no CORS, and the place
  you'd already terminate TLS, do rate-limiting, and eventually auth.

This is the exact symmetry with Part 2. There, a stable **API contract** was
the seam that let the frontend change underneath it. Here, a stable
**URL surface** (held by the proxy) is the seam that lets the backend change
underneath it.

---

## 3. How requests are routed

The proxy matches on path and HTTP method. Only `POST /api/tasks` goes to
NestJS; everything else — the shell, assets, and the other four `/api/tasks`
verbs — stays on Play.

### Caddy (clean method matching)

```caddyfile
:80 {
    # Migrated endpoint: POST /api/tasks → NestJS
    @createTask {
        method POST
        path /api/tasks
    }
    reverse_proxy @createTask nest:3000

    # Everything else → Play
    reverse_proxy play:9000
}
```

### nginx (method routing inside an exact-match location)

nginx can't put `method` in a `location`, so we branch on
`$request_method` within an exact-match location and fall through to Play
otherwise:

```nginx
upstream play { server play:9000; }
upstream nest { server nest:3000; }

server {
    listen 80;

    # Exact match for the collection endpoint.
    location = /api/tasks {
        if ($request_method = POST) {
            proxy_pass http://nest;   # migrated write
        }
        proxy_pass http://play;       # GET list stays on Play
    }

    # Everything else — item routes, shell, assets — stays on Play.
    location / {
        proxy_pass http://play;
    }
}
```

Key properties:

- The frontend still calls `/api/tasks`. It has no idea two processes are
  behind it. **Same origin → no CORS, no frontend change.**
- `GET /api/tasks` (list) still hits Play; only the create verb moved. The
  item routes (`/api/tasks/:id`) are matched by `location /` and stay on
  Play until their turn.
- **The proxy rule is the cutover switch.** Flip `@createTask` back to
  `play:9000` and the migration is instantly reverted — no redeploy.

---

## 4. How Play and NestJS coexist (the hard parts)

Coexistence is easy to draw and easy to get subtly wrong. Four things must
be true.

### 4.1 One schema owner

Both services read and write the **same** `tasks` table. During the
transition, **Play Evolutions remains the sole owner of DDL.** NestJS maps
onto the existing table and must **not** run migrations against it:

- No TypeORM `synchronize: true`.
- No `prisma migrate` / `db push` against the shared table.

Enforce this structurally, not by discipline: give NestJS a database role
with **DML only** (`SELECT/INSERT/UPDATE/DELETE`) and **not DDL**. Then even
a misconfigured ORM physically cannot alter the schema. Schema ownership
transfers to NestJS only *after* Play is retired (§8), as a one-time baseline
handoff.

### 4.2 Contract parity — byte-identical JSON

NestJS's `POST /api/tasks` must produce output indistinguishable from
Play's. That means matching [Task.toJson()](../app/models/Task.java) and
[TaskController.create()](../app/controllers/TaskController.java) exactly:

- **Field names & order:** `id, title, status, createdAt, updatedAt`.
- **Status enum:** `TODO | IN_PROGRESS | DONE`, uppercase.
- **HTTP semantics:** `201 Created` with the created row as the body;
  validation failures return `400` with body `{"error": "..."}`.

Two concrete traps that make "just serialize it" wrong:

**Trap 1 — NestJS's default validation error shape is different.**
NestJS's `ValidationPipe` returns
`{ "statusCode": 400, "message": [...], "error": "Bad Request" }`. Play
returns `{ "error": "'title' is required" }`. To match, register a small
**exception filter** that reshapes validation failures into Play's
single-`error`-string body. (Sketched in the appendix.) Without it, the
frontend's error handling — which reads `JSON.parse(resp.responseText).error`
in [task-form-view.js](../public/javascripts/app/views/task-form-view.js) —
would silently show "Could not save task" instead of the real message.

**Trap 2 — timestamp format drift.** This is the subtle one.
- Java `Instant.toString()` emits RFC-3339 with a `Z` suffix and *variable*
  fractional-second precision (it omits trailing zero groups): e.g.
  `2026-07-24T15:26:57.846296Z`.
- `node-postgres` returns `TIMESTAMPTZ` columns as a JavaScript `Date`,
  which has **millisecond** precision — it silently truncates the
  microseconds Postgres stored.
- Postgres's own `to_json(ts)` renders `2026-07-24T15:26:57.846296+00:00` —
  note `+00:00`, not `Z`.

So three different renderings of the same instant. Byte-identical output
requires a **deliberate choice**: select the timestamp in a way that
preserves microseconds (e.g. cast to text in SQL, or configure a custom `pg`
type parser for OID 1184 that returns the raw string) and then format it to
match Java's `...Z` convention. This is guarded by a **golden contract
test**: create a row through Play, create one through NestJS, and assert the
serialized JSON is indistinguishable field-for-field. That test is the real
definition of "done" for a migrated endpoint.

### 4.3 Data access — mirror Play's JDBC, don't reach for a heavy ORM

Recommendation: use **`pg` (node-postgres)** with a thin `TasksRepository`
whose SQL mirrors Play's [TaskRepository](../app/repositories/TaskRepository.java)
— the same `INSERT ... RETURNING id, title, status, created_at, updated_at`.

Why not TypeORM/Prisma from day one:
- It keeps NestJS from trying to own the schema (§4.1).
- It makes contract parity (§4.2) obvious — the SQL is right there,
  identical to Play's.
- It honors Part 1's "plain JDBC, no ORM" spirit, so the two backends read
  as siblings.

TypeORM or Prisma become attractive *after* Play is gone and NestJS owns the
schema — introduce them then, with a proper `prisma db pull` baseline.

### 4.4 The shared connection ceiling

Two backends against one Postgres share **one connection budget**. Play's
Hikari pool is capped at `maximumPoolSize = 5`
([application.conf](../conf/application.conf)); NestJS's `pg` Pool defaults
to 10. Their sum must stay under Aiven's `max_connections` for the plan tier.

This isn't hypothetical — it already bit us. During Part 1 verification the
Play app threw:

```
SQLTransientConnectionException: HikariPool-default - Connection is not
available, request timed out after 10006ms.
```

...because Aiven had closed an idle connection and the pool couldn't
replace it in time. Adding a second service's pool to the same instance
makes the ceiling tighter, so size both pools deliberately and monitor
`SELECT count(*) FROM pg_stat_activity` during the transition.

---

## 5. How authentication would work

There is no real auth in the assessment app today, but the interesting
question is the **coexistence model**: how would a logged-in request be
authorized identically whether Play or NestJS answers it?

Both services sit behind one proxy, so they share an origin and a cookie
domain — a session cookie physically *reaches* both. The problem is
**validation**: Play signs its session cookie with `application.secret` using
Play's own scheme. NestJS can't verify that cookie without reimplementing
Play's crypto. Three viable models, in order of how I'd adopt them:

### Recommended for the transition: stateless JWT with a shared secret

Whichever service handles login issues a signed **JWT** (HS256) using a
secret held in shared config (env var / secret manager). Both validate it
with the *same* secret:

- Play validates with a JWT library in an action filter.
- NestJS validates with `@nestjs/passport` + `passport-jwt`, secret from
  config.

Auth becomes framework-agnostic: the migrated `POST /api/tasks` authorizes a
request with the exact same token the rest of the app uses. Stateless, no
shared infrastructure, both ecosystems have mature libraries.

### End-state: authenticate at the edge

The proxy (or a dedicated auth service it calls via nginx `auth_request`)
validates the session **once** and injects a trusted header — e.g.
`X-User-Id` — into the upstream request. Play and NestJS trust that header
because the upstreams are only reachable *through* the proxy (never exposed
directly). This scales to N services and means individual services do zero
crypto. It's where you'd land once more than two services exist.

### Alternative: shared session store

Keep opaque session IDs in the cookie; both services look the session up in
a shared **Redis**. Stateful, but decouples session validation from either
framework's native mechanism. Reasonable if the app is already
session-heavy and you don't want tokens.

---

## 6. How deployments would work

The moment NestJS exists, there are **two independently deployable units**
(a Play/JVM image and a NestJS/Node image) plus the proxy config. That's the
point — each ships on its own cadence, its own pipeline.

### The proxy rule is the feature flag

Rolling out a migrated endpoint is a sequence of independently reversible
steps:

1. **Deploy NestJS with the handler present but unrouted.** The proxy still
   sends `POST /api/tasks` to Play. Zero user impact.
2. **Smoke-test NestJS directly** (hit `nest:3000` from inside the network),
   run the golden contract test against the deployed instance.
3. **Flip the proxy rule** so `POST /api/tasks → NestJS`. Reload the proxy
   (nginx `-s reload` / Caddy hot reload) — no backend redeploy.
4. **Monitor.** If anything's wrong, **flip the rule back** — instant
   rollback, no redeploy, because Play never stopped being able to serve it.

### Canary

Because both backends write the same DB with the same contract, you can
split traffic — e.g. 5% of `POST /api/tasks` to NestJS, 95% to Play — using
nginx `split_clients` or Caddy's load-balancing. A canary is safe precisely
because there's no data divergence: both paths land the same rows.

### Environments

- **Local / CI:** a `docker-compose.yml` wiring `proxy + play + nest`, all
  pointing at the shared database (a local Postgres for dev, the Aiven
  instance for staging). One `docker compose up` reproduces the whole
  topology.
- **Production:** each service is its own deployment/task; the proxy is an
  ingress or load-balancer rule. Moving a route is a change to that one rule.
- **Migrations in CI:** only the **Play** pipeline runs Evolutions during the
  transition. NestJS deploys must carry **no** migration step for the shared
  table (§4.1).

---

## 7. Which feature to migrate first, and why POST

The brief picks `POST /api/tasks`, and it's a good first move:

- A **write** exercises the highest-signal parts of the contract at once:
  `201` status, the `{"error"}` validation body on `400`, and the
  `INSERT ... RETURNING` round-trip that surfaces the timestamp-format trap
  (§4.2).
- **Small blast radius:** reads stay on Play, so a bug in the new NestJS
  handler can't take down the list view — and the proxy flip reverts it in
  seconds.

Caveat worth stating: many teams migrate a **read** (`GET`) first, because
it's idempotent and even lower-risk, to prove the proxy + DB plumbing before
touching a write. Either order is defensible; we follow the brief's POST
choice and get the contract-proving benefits earlier.

---

## 8. Migration sequence (backend strangler)

Each step is one PR / one deploy, and each leaves the app fully working.

1. **Stand up NestJS beside Play**, connected to the same DB, **not routed**.
   Implement `POST /api/tasks` with full contract parity + the golden test.
2. **Introduce the reverse proxy** in front of both, initially routing
   **everything to Play**. This is a no-op for users and proves the proxy is
   transparent.
3. **Flip `POST /api/tasks` → NestJS.** Verify end-to-end. Rollback = flip
   back.
4. **Migrate the remaining endpoints one at a time** — `GET` list,
   `GET /:id`, `PUT /:id`, `DELETE /:id` — each its own PR and its own proxy
   flip.
5. **New features go straight to NestJS** (the brief's "New Features" box).
   Nothing new is ever added to Play again.
6. When **all** `/api/tasks` routes are on NestJS, Play only serves the
   frontend shell + assets. Move static serving to the proxy/CDN (or the
   fully-React frontend's own host, per the frontend roadmap) and **retire
   Play**.
7. **Play gone → NestJS takes schema ownership.** Baseline the existing
   schema into Prisma/TypeORM migrations (a one-time `db pull` + initial
   migration marked as already-applied), replacing Play Evolutions as the
   DDL owner.

| Step | `/api/tasks` served by | Proxy rules | App works? |
|------|------------------------|------------:|:----------:|
| 0 (today) | Play (all) | 0 | ✅ |
| 1 | Play (all); NestJS deployed, unrouted | 0 | ✅ |
| 2 | Play (all), behind proxy | passthrough | ✅ |
| 3 | POST→Nest, rest→Play | 1 | ✅ |
| 4 | verbs move one by one | grows | ✅ each step |
| 6 | NestJS (all) | consolidated | ✅ |
| 7 | NestJS (all), owns schema | — | ✅ |

---

## 9. Full end-state architecture (frontend + backend)

Combining this document with the [frontend roadmap](frontend-architecture.md#4-migration-strategy--from-here-to-fully-react):

```
        Browser
           │
   Reverse proxy / CDN :80
      ┌────┴─────────────┐
 static React app     /api/*  →  NestJS :3000
 (Vite build, TS)                    │
                            Aiven Postgres
                            (schema owned by NestJS)
```

- **Frontend:** fully React + TypeScript (end of the Part 2 roadmap), served
  as static assets from a CDN or the proxy.
- **Backend:** NestJS owns all `/api/tasks` and every new feature, and owns
  the schema.
- **Database:** Aiven Postgres — **the one constant across all three parts.**
  The shared, external, contract-stable database is what made every increment
  possible.
- **Play, Backbone, jQuery:** all retired.

The reflection worth making explicit: **Parts 2 and 3 are the same pattern
applied to opposite ends of the stack.** Part 2 held the API contract stable
and swapped the frontend framework underneath it. Part 3 holds the URL
surface stable (at the proxy) and swaps the backend framework underneath it.
In both, a stable seam + a database that never moves turns a terrifying
rewrite into a sequence of boring, reversible, one-PR steps.

---

## Implementation appendix (sketch — not yet built)

When implementation is greenlit, the shape would be:

```
backend-nest/
  src/
    main.ts                     # bootstrap, listen on :3000
    app.module.ts
    tasks/
      tasks.module.ts
      tasks.controller.ts       # @Post('api/tasks')
      tasks.service.ts
      tasks.repository.ts       # pg Pool, INSERT ... RETURNING (mirrors Play)
      dto/create-task.dto.ts    # class-validator: title required, status enum
      task.contract.ts          # the byte-identical serializer + tests
    common/
      play-error.filter.ts      # reshapes 400s to {"error": "..."}
proxy/
  Caddyfile
  nginx.conf
docker-compose.yml              # proxy + play + nest, shared DB
```

Controller (illustrative):

```ts
@Controller()
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  @Post('api/tasks')
  @HttpCode(201)
  async create(@Body() dto: CreateTaskDto): Promise<TaskJson> {
    return this.tasks.create(dto.title, dto.status ?? 'TODO');
  }
}
```

Exception filter (illustrative — matches Play's error body):

```ts
@Catch(BadRequestException)
export class PlayErrorFilter implements ExceptionFilter {
  catch(ex: BadRequestException, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse();
    const r = ex.getResponse() as any;
    const message = Array.isArray(r?.message) ? r.message[0] : r?.message ?? 'Bad request';
    res.status(400).json({ error: message });   // Play shape: {"error": "..."}
  }
}
```

Verification when built: run the golden contract test (Play row vs NestJS
row, serialized shapes identical), bring up `docker-compose`, then re-run the
Part 2 end-to-end checks — but through the proxy on `:80` instead of Play on
`:9000`. The frontend, unchanged, should behave identically: creating a task
now flows Browser → proxy → **NestJS** → Postgres, while the list that
refreshes still flows through Play. If the user can't tell which process
served the write, the migration step succeeded.
