// Minimal router. The default route loads the task list by fetching the
// collection once — the one read in the app, kept out of the views so they
// stay presentation-only.
App.Router = Backbone.Router.extend({

    routes: {
        '': 'index'
    },

    initialize: function (options) {
        this.collection = options.collection;
    },

    index: function () {
        // {reset:true} → a single 'reset' event → TaskList repaints wholesale.
        this.collection.fetch({ reset: true });
    }
});
