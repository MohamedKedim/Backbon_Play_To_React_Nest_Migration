import type { Collection, Model } from 'backbone';
import { useBackboneCollection } from './hooks/useBackboneCollection';
import { STATUS_LABEL, TASK_STATUSES, type TaskJson, type TaskStatus } from './types';

// React equivalent of the legacy App.Views.TaskList + App.Views.TaskItem
// pair (see public/javascripts/app/views/task-list-view.js and
// task-item-view.js — both kept on disk as Part 1 reference).
//
// Contract:
//   - The Collection is the single source of truth. This component never
//     calls fetch() or hits /api/tasks directly.
//   - Reads: `useBackboneCollection(collection)` subscribes to Backbone
//     events and returns the live model array. Whenever the collection
//     changes (from anywhere in the app), React re-renders.
//   - Writes: go through the Backbone Model (`model.save`, `model.destroy`).
//     Backbone handles the HTTP round-trip and fires `change`/`remove` on
//     success — which flows back through the hook to update this UI and
//     any other view listening to the same collection.
//
// The DOM structure mirrors the classes in public/stylesheets/main.css so
// styling is inherited unchanged — proof that the migration is behavioural,
// not visual.

interface Props {
  collection: Collection<Model>;
}

// The mount target (#task-list in index.scala.html) is itself a <ul class="task-list">,
// so we render <li> children directly rather than a nested <ul>. This keeps the
// DOM shape identical to the pure-Backbone Part 1 output, so main.css doesn't
// need a single change.
export function TaskListReact({ collection }: Props) {
  const models = useBackboneCollection(collection);

  if (models.length === 0) {
    return <li className="task-list__empty">No tasks yet.</li>;
  }

  return (
    <>
      {models.map((model) => {
        const task = model.toJSON() as TaskJson;
        return <TaskItem key={task.id} model={model} task={task} />;
      })}
    </>
  );
}

interface ItemProps {
  model: Model;
  task: TaskJson;
}

function TaskItem({ model, task }: ItemProps) {
  // {wait: true} — the Backbone save/destroy waits for the server's 200/204
  // before firing 'change'/'remove'. Matches the legacy TaskItem view's
  // behaviour and keeps the UI in lockstep with persisted state.
  const onStatusChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    model.save({ status: e.target.value as TaskStatus }, { wait: true });
  };

  const onDelete = () => {
    model.destroy({ wait: true });
  };

  return (
    <li className="task-item" data-status={task.status}>
      <span
        className={
          task.status === 'DONE'
            ? 'task-item__title is-done'
            : 'task-item__title'
        }
      >
        {task.title}
      </span>
      <select
        className="task-item__status"
        value={task.status}
        onChange={onStatusChange}
      >
        {TASK_STATUSES.map((s) => (
          <option key={s} value={s}>
            {STATUS_LABEL[s]}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="task-item__delete"
        title="Delete"
        onClick={onDelete}
      >
        ×
      </button>
    </li>
  );
}
