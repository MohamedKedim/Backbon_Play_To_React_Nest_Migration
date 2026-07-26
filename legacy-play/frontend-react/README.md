# frontend-react

Part 2 of the modernization assessment. A single React component
(`TaskListReact`) that replaces the legacy Backbone `TaskListView` while
the rest of the Backbone app (Model, Collection, Router, TaskForm) keeps
running unchanged.

## Build

```bash
npm install
npm run build         # one-shot production build
npm run watch         # rebuild on change during development
```

Output goes to `../public/javascripts/react/dist/app-react.iife.js`, which
Play's Assets controller serves at
`/assets/javascripts/react/dist/app-react.iife.js`.

## How it plugs into Backbone

The IIFE bundle attaches `window.AppReact = { mount, unmount }`. The
Backbone wrapper view
[`task-list-react-view.js`](../public/javascripts/app/views/task-list-react-view.js)
extends `Backbone.View` and, in its `render()`, calls
`window.AppReact.mount(this.el, this.collection)`. From `main.js`'s
perspective it's just another Backbone view.

The React component reads and writes through the shared
`App.Collections.Tasks` — it never calls `fetch()` directly. See
`src/hooks/useBackboneCollection.ts`.
