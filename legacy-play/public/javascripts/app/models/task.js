// A single task. `id` (Backbone's default idAttribute) maps to the DB row,
// so model.save()/model.destroy() resolve to /api/tasks/:id automatically.
App.Models.Task = Backbone.Model.extend({

    defaults: {
        title: '',
        status: 'TODO'
    },

    statuses: ['TODO', 'IN_PROGRESS', 'DONE'],

    // Client-side guard mirroring the server's validation, so obviously bad
    // writes never leave the browser. Returning a string marks the model
    // invalid and fires an "invalid" event instead of syncing.
    validate: function (attrs) {
        if (attrs.title !== undefined && String(attrs.title).trim() === '') {
            return "Title can't be empty";
        }
        if (attrs.status !== undefined && this.statuses.indexOf(attrs.status) === -1) {
            return 'Unknown status: ' + attrs.status;
        }
    }
});
