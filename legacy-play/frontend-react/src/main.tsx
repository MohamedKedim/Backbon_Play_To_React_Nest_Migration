import { createRoot, type Root } from 'react-dom/client';
import type { Collection, Model } from 'backbone';
import { TaskListReact } from './TaskListReact';

// This file is the IIFE bundle's entry point. Vite exposes whatever it
// exports on `window.AppReact` (see vite.config.ts -> build.lib.name).
//
// The Backbone side calls two globals:
//   window.AppReact.mount(el, collection)  — from TaskListReactView.render
//   window.AppReact.unmount(el)            — from TaskListReactView.remove
//
// A single WeakMap<Element, Root> tracks which DOM node owns which React
// root so unmount() can find and tear down the correct one. Without this
// we'd leak roots on every re-mount (e.g. when the router re-navigates).

const roots = new WeakMap<Element, Root>();

function mount(el: Element, collection: Collection<Model>): void {
  let root = roots.get(el);
  if (!root) {
    root = createRoot(el);
    roots.set(el, root);
  }
  root.render(<TaskListReact collection={collection} />);
}

function unmount(el: Element): void {
  const root = roots.get(el);
  if (root) {
    root.unmount();
    roots.delete(el);
  }
}

// The IIFE wrapper produced by Vite assigns exports to window.AppReact.
// Named exports only, so Backbone code calls window.AppReact.mount(...) and
// window.AppReact.unmount(...) directly (no `.default` indirection).
export { mount, unmount };
