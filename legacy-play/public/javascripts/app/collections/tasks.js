// THE single source of truth for task data. Every read and write in the app
// goes through this collection (or a model it owns) — never a raw fetch() in a
// view. In Part 2 a React component can replace a view while this collection
// stays the canonical store.
App.Collections.Tasks = Backbone.Collection.extend({

    model: App.Models.Task,

    // Backbone derives each model's URL (/api/tasks/:id) from this.
    url: '/api/tasks'

    // Server already returns tasks ordered by created_at DESC; we keep that
    // insertion order rather than re-sorting client-side.
});
