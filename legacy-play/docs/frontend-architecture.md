# Frontend architecture

This document describes the state of the frontend after Parts 1 and 2 of
the modernization assessment, and lays out the incremental path from
"Backbone with one React component" to "fully React". It is written for a
reviewer who did not build the code — every claim points at a concrete
file.

Repository root: `legacy-play/`.

---

## 1. What was there — the Backbone layer (Part 1)

### 1.1 Rendering entry point

The Play backend renders exactly one HTML page:
`GET /` → `controllers.AppController.index()` → `views.html.index.render()`
([AppController.java](../app/controllers/AppController.java),
[index.scala.html](../app/views/index.scala.html)).

This HTML shell contains three interactive slots and a stack of
`<script>` tags. From then on, no further HTML is served — the app is a
single-page application driven by JavaScript in the browser.

### 1.2 The libraries used

Loaded as **plain script tags** — no npm, no bundler, no ES modules:

| Library         | Version | Role |
|-----------------|--------:|------|
| jQuery          |   3.7.1 | DOM manipulation + AJAX (`Backbone.sync` uses `$.ajax` under the hood) |
| Underscore      |  1.13.6 | Utility functions + `_.template()` for the old row template |
| Backbone        |   1.6.0 | Model / Collection / View / Router / Events |

Files: [public/javascripts/vendor/](../public/javascripts/vendor).

### 1.3 The Backbone building blocks (originals)

Four modules, one file each, all hanging off a single global namespace
`window.App` ([namespace.js](../public/javascripts/app/namespace.js)):

| File | Type | Purpose |
|------|------|---------|
| [models/task.js](../public/javascripts/app/models/task.js) | `Backbone.Model` | One task record; `defaults`, client-side `validate()` mirroring the server rules |
| [collections/tasks.js](../public/javascripts/app/collections/tasks.js) | `Backbone.Collection` | `url: '/api/tasks'` — Backbone derives every REST call from this |
| [views/task-form-view.js](../public/javascripts/app/views/task-form-view.js) | `Backbone.View` | The "Add task" form; on submit calls `collection.create({title}, {wait:true})` |
| [views/task-list-view.js](../public/javascripts/app/views/task-list-view.js) | `Backbone.View` | The `<ul>`; listens to collection `reset`/`add`/`remove`, paints one `TaskItem` per model |
| [views/task-item-view.js](../public/javascripts/app/views/task-item-view.js) | `Backbone.View` | One `<li>` — status dropdown + delete button; writes through `model.save` / `model.destroy` |
| [router.js](../public/javascripts/app/router.js) | `Backbone.Router` | Default route `""` triggers `collection.fetch({reset:true})` |
| [main.js](../public/javascripts/app/main.js) | Bootstrap | On DOM ready, builds the collection, wires the two views to it, starts the router |

### 1.4 The single architectural rule (the seam)

**Every read and every write goes through the Collection.** No view calls
`$.ajax()` directly. Backbone's REST convention does all the URL
plumbing:

- `collection.fetch()` → `GET /api/tasks`
- `collection.create({...})` → `POST /api/tasks`
- `model.save()` → `PUT /api/tasks/:id`
- `model.destroy()` → `DELETE /api/tasks/:id`

Views own no data. They subscribe to collection events (`add`, `remove`,
`change`, `reset`) and repaint. This rule is what made Part 2 possible —
if a view had called `fetch()` directly, replacing that view with React
would have required moving the network layer too.

### 1.5 How the browser and server communicate

```
Browser                                  Play (JVM)                     Postgres
────────                                 ───────────                    ─────────
1. GET /                          →  AppController.index()
                                      Twirl render
                                  ←  HTML + <script> tags
2. GET /assets/javascripts/...    →  Assets.versioned(...)
                                  ←  static JS files
3. Backbone Router runs
   collection.fetch()
   GET /api/tasks                 →  TaskController.list()      →  SELECT ... FROM tasks
                                  ←  JSON array of tasks         ←
4. Backbone repaints the DOM
```

Steps 3–N repeat for every user interaction. The server only serves the
shell + assets + JSON.

---

## 2. What we introduced — the React layer (Part 2)

Assessment brief: *introduce React into the existing Backbone app; keep
Backbone running; demonstrate communication between the two.* The
strategy is the **strangler-fig pattern** — one Backbone view is replaced
by a React component while the Model, Collection, Router, Form view,
HTML shell, styles, and API contract all continue unchanged.

### 2.1 New pieces

| File | Purpose |
|------|---------|
| [frontend-react/](../frontend-react/) | Sibling directory. Vite + TypeScript + React 18. Builds to `../public/javascripts/react/dist/app-react.iife.js`. |
| [frontend-react/vite.config.ts](../frontend-react/vite.config.ts) | Configured for `formats: ['iife'], name: 'AppReact'` — the bundle attaches `window.AppReact = { mount, unmount }`. |
| [frontend-react/src/hooks/useBackboneCollection.ts](../frontend-react/src/hooks/useBackboneCollection.ts) | Bridge: subscribes to Backbone `add`/`remove`/`change`/`reset`/`sync`; force-rerenders on any change. |
| [frontend-react/src/TaskListReact.tsx](../frontend-react/src/TaskListReact.tsx) | The React replacement for `TaskList` + `TaskItem`. Renders `<li>` children of `#task-list`; writes through `model.save` / `model.destroy`. |
| [frontend-react/src/main.tsx](../frontend-react/src/main.tsx) | IIFE entry — exposes `mount(el, collection)` / `unmount(el)`. WeakMap-tracks React roots per DOM node to avoid leaks. |
| [public/javascripts/app/views/task-list-react-view.js](../public/javascripts/app/views/task-list-react-view.js) | **The bridge.** A `Backbone.View` whose `render()` calls `window.AppReact.mount(this.el, this.collection)` and `remove()` calls `unmount`. |

### 2.2 What changed in the existing files (minimal diff)

| File | Change |
|------|--------|
| [main.js](../public/javascripts/app/main.js) | One-line swap: `new App.Views.TaskList(...)` → `new App.Views.TaskListReact(...).render()`. Form/router lines untouched. |
| [index.scala.html](../app/views/index.scala.html) | Old `<script>` tags for `task-list-view.js` and `task-item-view.js` wrapped in `@* LEGACY *@` comments. Two new tags added: the React bundle and the wrapper view. |
| [.gitignore](../.gitignore) | Added `frontend-react/node_modules` and `public/javascripts/react/dist`. |

### 2.3 What was NOT changed (proves the pattern)

- `AppController`, `TaskController`, `TaskRepository`, `Task` (all Java)
- `conf/routes`, `conf/application.conf`, `conf/evolutions/**`
- `main.scala.html` (page layout)
- `public/stylesheets/main.css` — React renders identical DOM classes
- `namespace.js`, `router.js`, `models/task.js`, `collections/tasks.js`, `views/task-form-view.js`
- All vendored jQuery / Underscore / Backbone
- The legacy view files themselves — kept on disk with `LEGACY` header
  comments so a reviewer can compare Backbone- and React-style side by
  side. The old `#task-item-template` in the Twirl shell is also kept,
  wrapped in `@* LEGACY *@` markers.

### 2.4 How the two frameworks talk to each other

**The Collection is the single source of truth.** React does not own the
task data — it reads through the same `App.Collections.Tasks` instance
that Backbone views read, and writes through the same models.

```
                   ┌──────────────────────────────────────┐
                   │   window.App.tasks                   │
                   │   Backbone.Collection<Task>          │
                   │   url: '/api/tasks'                  │
                   └───┬──────────────────────────────────┘
                       │                          ▲
      subscribes to    │                          │ collection.create()
      add/remove/      │                          │ model.save()
      change/reset     │                          │ model.destroy()
                       ▼                          │
     ┌─────────────────────────────────┐  ┌────────────────────────┐
     │  TaskListReact (React)          │  │  TaskForm (Backbone)   │
     │  reads collection.models        │  │  reads form input      │
     │  writes via model methods       │  │  writes via collection │
     └─────────────────────────────────┘  └────────────────────────┘
```

Concrete data flow proven during verification:

1. User types "buy milk" into the (Backbone) form → `TaskForm.create()` →
   `collection.create({title:'buy milk'}, {wait:true})` →
   `POST /api/tasks` → 201 → Backbone fires `'add'` on the collection.
2. The React hook's `'add'` listener runs → `setVersion(v+1)` → React
   re-renders → the new `<li>` appears **without any code in React
   knowing the form exists**.

And in reverse:

3. User picks a new status in the (React) dropdown → `model.save({status:...})` →
   `PUT /api/tasks/:id` → 200 → Backbone fires `'change'` on the model.
4. The React hook's `'change'` listener runs → React re-renders. Any
   other Backbone view listening to `'change'` on the same collection
   would also react.

### 2.5 Ownership boundary

Exactly **one file** knows about both frameworks:
[task-list-react-view.js](../public/javascripts/app/views/task-list-react-view.js).
Everything else is either purely Backbone or purely React. This is the
seam that will move as the migration progresses (Section 4).

---

## 3. Development steps we followed (and important considerations)

This section is written like a runbook. The order matters — each step
left the app runnable.

### Step 1 — Scaffold the React sub-project

Created `frontend-react/` as a sibling of `app/`, `conf/`, `public/`,
with its own `package.json`, `tsconfig.json`, and `vite.config.ts`.

**Consideration — build output location.** Vite writes to
`../public/javascripts/react/dist/app-react.iife.js` so Play's `Assets`
controller serves it via the existing routes rule (no `conf/routes`
edit needed):

```
GET /assets/*file  controllers.Assets.versioned(path="/public", file: Asset)
```

**Consideration — IIFE format.** We deliberately use
`build.lib: { formats: ['iife'], name: 'AppReact' }`, not ESM or
`type: 'module'`. The Backbone side is plain `<script>` tags with no
module system, so we need a bundle that attaches to a global. Vite's
IIFE wraps everything into `var AppReact = (function(){...})()` — as a
top-level `var`, this becomes `window.AppReact` for a classic script.

### Step 2 — Write the bridge hook

[`useBackboneCollection`](../frontend-react/src/hooks/useBackboneCollection.ts)
in ~20 lines: subscribe on mount, unsubscribe on unmount, force a
re-render on any change event. Returns `collection.models` — React reads
the live array through the collection, never a copy.

**Consideration — handler identity.** We pass the SAME function
reference to `collection.on(...)` and `collection.off(...)`. Backbone
identifies subscribers by function identity — pass different lambdas and
`off` silently does nothing, leaking a listener on every mount. This is
the #1 bug that makes strangler-fig migrations rot over time.

**Consideration — no data in React state.** We do NOT copy models into
React state. If we did, we'd have two stores (Backbone's + React's) and
would have to invent a sync protocol — the exact problem the assessment
warned about. Instead the hook just tracks a version counter; React
reads through the collection on every render.

### Step 3 — Write the React component

[`TaskListReact.tsx`](../frontend-react/src/TaskListReact.tsx) receives
`{collection}` as a prop, calls the hook, and renders `<li>` children.
Interactions call `model.save` and `model.destroy` — same methods a
Backbone view would use.

**Consideration — DOM shape matches Part 1 exactly.** Same
`task-item`, `task-item__title`, `task-item__status`, `task-item__delete`
classes; same `data-status` attribute. Result: [main.css](../public/stylesheets/main.css)
applies without a single edit. Proves the migration is behavioural, not
visual.

**Consideration — render children, not a container.** The mount target
`#task-list` is itself a `<ul>`. If React renders another `<ul>`, you
get `<ul><ul><li>` — broken semantics and CSS. So `TaskListReact`
returns a Fragment of `<li>` elements (or a single empty-state `<li>`).

### Step 4 — Write the entry point

[`main.tsx`](../frontend-react/src/main.tsx) exports `mount(el, collection)`
and `unmount(el)`. A `WeakMap<Element, Root>` tracks which DOM node owns
which React root, so `unmount()` finds the right one. Without the map,
each remount would leak a Root and its subscriptions.

### Step 5 — Write the Backbone wrapper

[`task-list-react-view.js`](../public/javascripts/app/views/task-list-react-view.js)
extends `Backbone.View`. Its `render()` calls `window.AppReact.mount`;
its `remove()` calls `window.AppReact.unmount` then
`Backbone.View.prototype.remove.call(this)`. From `main.js`'s
perspective it's just another Backbone view.

**Consideration — cleanup order.** React unmount FIRST (so component
effects run their cleanup and unsubscribe from the collection), THEN
Backbone's `remove` (detaches its own delegated DOM events and removes
the element). Reverse order would orphan React roots on detached DOM
nodes.

### Step 6 — Update the HTML shell

Load order in [index.scala.html](../app/views/index.scala.html) matters
because there are no imports — everything is globals:

```
jQuery → Underscore → Backbone   (vendor)
namespace → Model → Collection
React bundle                     ← must load BEFORE the wrapper
task-list-react-view             ← uses window.AppReact
task-form-view (Backbone)        ← untouched
router → main
```

The two legacy `<script>` tags for `task-list-view.js` and
`task-item-view.js` were wrapped in `@* LEGACY *@` markers, not deleted.
The reviewer sees both worlds in one file.

### Step 7 — Wire it in (`main.js`)

One line changed:

```diff
- new App.Views.TaskList({ el: '#task-list', collection: tasks });
+ new App.Views.TaskListReact({ el: '#task-list', collection: tasks }).render();
```

Everything else stays. That's the whole "swap" — the entire migration
surface for this view.

### Step 8 — Build and verify

`npm run build` in `frontend-react/`, `sbt run` in `legacy-play/`, then
open `http://localhost:9000/`. Verification was headless-browser driven:
inject a submit event on the Backbone form → assert the React list grew
by one; call `.click()` on a React delete button → assert the API 204'd
and the collection shrank.

**Consideration hit during verification (bug + fix).** First build
threw `ReferenceError: process is not defined` at runtime — React reads
`process.env.NODE_ENV` to switch between the dev and production build,
and Vite's *lib* mode does NOT inline this (unlike its *app* mode).
The IIFE aborted before assigning `AppReact`, leaving
`window.AppReact === undefined` (the hoisted `var`). Fix in
[vite.config.ts](../frontend-react/vite.config.ts):

```ts
define: {
  'process.env.NODE_ENV': JSON.stringify('production'),
},
```

Bundle size dropped from 473KB → 143KB (dev-only React code
tree-shook away).

---

## 4. Migration strategy — from here to "fully React"

The pattern established in Part 2 scales. Every step below leaves the
app runnable and reviewable in isolation — no long-lived branch, no
big-bang cutover.

### Where we are today (end of Part 2)

```
   ┌──── Backbone ──────┐   ┌──── React ────┐
   │  Router            │   │  TaskListReact│
   │  Model             │   │  useBackbone- │
   │  Collection ◄──────┼───┤  Collection   │
   │  TaskForm view     │   │  hook         │
   │  (bridge wrapper)  │   │               │
   └────────────────────┘   └───────────────┘
```

Fraction of UI in React: ~60% of the visible interaction surface (the
list, which is where users spend the most time). Zero Backbone code
knows about React; one Backbone-side file
(`task-list-react-view.js`) knows about both.

### Step A — Convert `TaskForm` to React (1 PR)

Same pattern, second time:

1. Add `TaskFormReact.tsx` inside `frontend-react/src/` — a small
   controlled component that calls `collection.create` on submit and
   listens for `'invalid'`/`'error'` events on the collection for
   validation display.
2. Extend `main.tsx` — `window.AppReact.mountForm(el, collection)` and
   `unmountForm(el)`.
3. Add a `TaskFormReactView` Backbone wrapper alongside the existing
   `TaskListReactView`.
4. In `main.js`, swap `new App.Views.TaskForm(...)` for
   `new App.Views.TaskFormReact(...).render()`.
5. Mark `task-form-view.js` as LEGACY (keep on disk).

After this step: **all views are React, the Collection is still Backbone.**
The bridge widens from one file to two — still small.

### Step B — Introduce a React root for the whole page (1 PR)

Instead of two mount points (`#task-list`, `#task-form`) that live
inside Twirl HTML, render the whole panel from React:

1. Change the Twirl shell to `<div id="root"></div>` inside `<main class="app">`.
2. Add `App.tsx` — top-level component that renders header, form, and
   list; passes `collection` down as a prop or via React Context.
3. `main.tsx` exports a single `mount(el, collection)` for the root; the
   per-view mount functions can be deleted.
4. `main.js` shrinks to: build the collection, mount the React root,
   start the router (which still triggers the initial `fetch`).

After this step: **one bridge point remains** — main.js hands the
collection to React once.

### Step C — Replace `Backbone.Router` with `react-router` (1 PR)

1. Add `react-router-dom` to `frontend-react/`.
2. Replace the root component with `<BrowserRouter>` (or `HashRouter`
   for parity) and route the initial fetch through a React effect
   instead of a Backbone route.
3. Delete `router.js` (or LEGACY-mark it) and remove
   `Backbone.history.start()` from `main.js`.

After this step: **routing is React; only the Model + Collection are
still Backbone.**

### Step D — Introduce a real data layer (1 PR)

The Backbone Collection is doing the job of a client-side cache with
network sync. That's exactly what
[TanStack Query](https://tanstack.com/query) does natively, and much
better (built-in refetching, stale-while-revalidate, mutation queues,
optimistic updates, devtools).

1. Add `@tanstack/react-query` to `frontend-react/`.
2. Introduce a thin `api/tasks.ts` module — plain `fetch()` calls
   against `/api/tasks`, one function per REST verb.
3. Rewrite `TaskListReact` to use `useQuery` + `useMutation` instead of
   `useBackboneCollection`.
4. Do the same for `TaskFormReact`.
5. Delete the Backbone Model, Collection, and the
   `useBackboneCollection` hook.

After this step: **no Backbone code remains except in the loaded vendor
scripts.**

### Step E — Remove the vendor scripts (1 PR)

1. Delete `<script>` tags for jQuery, Underscore, Backbone from
   [index.scala.html](../app/views/index.scala.html).
2. Delete `public/javascripts/vendor/` and
   `public/javascripts/app/` (keeping only the React entry HTML file).
3. Move LEGACY-marked files to `docs/legacy-backbone-reference/` or
   delete them (subjective — for a real codebase, delete; for the
   assessment, keep as a museum).

After this step: **the frontend is fully React + TypeScript.** The Play
backend and API contract are unchanged. Twirl is now serving one JS
bundle and one `<div id="root">`.

### Step F (optional, later) — Replace the Twirl shell entirely

Once the frontend is fully React, the Twirl template is doing very
little (a `<title>`, a stylesheet link, one `<script>`). If Part 3's
NestJS service will own frontend delivery, the Play app can drop
`AppController.index()` and become a pure JSON API. Vite deploys the
built React bundle to a CDN or a separate static host.

### Timeline summary

| Step | Fraction React | Bridges | Notes |
|------|---------------:|--------:|-------|
| Part 1 end | 0%   | 0 | Pure Backbone |
| Part 2 end (now) | ~60% | 1 | React list + hook |
| Step A | 100% views | 2 | React form + list; Backbone data layer |
| Step B | 100% views  | 1 | Single React root |
| Step C | + routing | 1 | react-router owns URLs |
| Step D | + data | 0 | React Query owns cache; Backbone deleted |
| Step E | cleanup | 0 | Vendor scripts removed |
| Step F | (optional) | 0 | Frontend deploys independently |

Each row is one deployable PR. At no point does the app stop working.
That is what the strangler-fig pattern buys you.

---

## 5. Important cross-cutting considerations

### Session and authentication

Not touched by any of the above. Both Backbone (via `$.ajax` inside
`Backbone.sync`) and React (via `fetch` in a future step) send the
browser's cookies with same-origin requests. As long as the Play backend
issues cookies and reads them, neither framework cares. If Part 3
introduces JWTs or a different auth model, the change happens in ONE
place — the `api/tasks.ts` module in Step D — not scattered across
views.

### CSS

`main.css` was written once in Part 1. React renders the same DOM
classes, so nothing changed. The migration is behavioural. If we ever
adopt CSS Modules or Tailwind, it's a separate concern, isolated from
the framework migration.

### Build coupling

Today: `sbt run` for the backend, `npm run build` (or `-- --watch`) for
React. Two commands. Acceptable for the assessment; in production one
would either:
- Add an sbt task `frontendBuild` that shells out to `npm ci && npm run build` and hook it into `Compile / compile`; or
- Move the built bundle out of `public/` and serve it from a separate
  static host / CDN, decoupling deploys entirely (needed anyway for
  Step F).

### Bundle size and code splitting

Current bundle: 143KB gzipped (React + our code). Fine for a demo.
Before Step D, we should split the vendor chunk out of the app chunk so
new deploys don't invalidate the browser's React cache. Vite handles
this natively when we move off `lib` mode (Step B is the natural
inflection point).

### Testing

Not in scope for the assessment. When it becomes in scope:
- Backbone code (whatever remains at each step) tested with the
  existing Play test harness or plain Jasmine on the model/collection.
- React code tested with Vitest + React Testing Library inside
  `frontend-react/`.
- The bridge (Backbone wrapper views + the hook) is the highest-risk
  code — it should get integration tests that mount a real collection
  and assert React re-renders on events. These tests catch listener
  leaks (Section 3, Step 2) which unit tests miss.

### Reviewability

For the assessment, LEGACY-marked files stay on disk with a header
comment explaining their history. This gives the reviewer a diffable
"before and after" without needing to check out an earlier commit. In a
production codebase past the assessment window, they'd be removed at
Step E.
