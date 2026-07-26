import { useEffect, useReducer } from 'react';
import type { Collection, Model } from 'backbone';

// Bridge from Backbone's event system into React's render cycle.
//
// The Collection is the SOURCE OF TRUTH — this hook does not copy its
// contents into React state. Instead it subscribes to the events that
// signal "the collection or one of its models changed", then bumps a
// version counter to force a re-render. The component reads the current
// data through `collection.models` on every render, so React and Backbone
// can never disagree.
//
// Events covered:
//   add / remove — model added or removed from the collection
//   reset        — the whole collection was replaced (initial fetch uses this)
//   change       — any model's attributes changed (status flip, server echo)
//   sync         — a save/fetch completed (used for post-write refresh)
//
// The subscription is set up once per collection instance; changing the
// `collection` reference re-runs the effect (unsubscribe old, subscribe
// new). Handler ref stability matters — we pass the same function to `off`
// that we passed to `on`, otherwise Backbone won't remove it.
export function useBackboneCollection<M extends Model>(
  collection: Collection<M>,
): M[] {
  const [, bump] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    const rerender = () => bump();
    collection.on('add remove reset change sync', rerender);
    return () => {
      collection.off('add remove reset change sync', rerender);
    };
  }, [collection]);

  return collection.models;
}
