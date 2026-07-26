// =============================================================================
// LEGACY — Part 1 (Backbone).
// Companion to task-list-view.js (also legacy). Both were replaced in
// Part 2 by the single React component TaskListReact.tsx
// (frontend-react/src/TaskListReact.tsx), which renders the whole list
// including individual rows. Kept on disk as a Part 1 reference; no
// <script> tag in index.scala.html loads this file anymore.
// =============================================================================

// Renders one task as an <li>: title, status dropdown, delete button.
// Writes go through the model (which the collection owns) — save() and
// destroy() hit /api/tasks/:id. The view never fetches; it reacts to model
// events and re-renders.
App.Views.TaskItem = Backbone.View.extend({

    tagName: 'li',
    className: 'task-item',

    template: _.template($('#task-item-template').html()),

    events: {
        'change .task-item__status': 'changeStatus',
        'click .task-item__delete': 'destroy'
    },

    initialize: function () {
        // Re-render when the model changes (e.g. server echoes updated_at),
        // and tear the row down when it leaves the collection.
        this.listenTo(this.model, 'change', this.render);
        this.listenTo(this.model, 'remove', this.remove);
        this.listenTo(this.model, 'invalid error', this.flash);
    },

    render: function () {
        this.$el.html(this.template(this.model.toJSON()));
        this.$el.attr('data-status', this.model.get('status'));
        return this;
    },

    changeStatus: function (e) {
        // Persist through the model; {wait:true} keeps the UI in sync with the
        // server and rolls back the <select> if the PUT fails.
        this.model.save({ status: e.target.value }, { wait: true });
    },

    destroy: function () {
        this.model.destroy({ wait: true });
    },

    // On a failed save, revert the dropdown to the model's real value.
    flash: function () {
        this.render();
    }
});
