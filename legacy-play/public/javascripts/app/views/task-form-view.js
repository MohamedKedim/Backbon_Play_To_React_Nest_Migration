// The "add task" form. Creates through the collection so the new model lands
// in the single source of truth and the list view picks it up via 'add'.
App.Views.TaskForm = Backbone.View.extend({

    events: {
        'submit': 'create'
    },

    initialize: function () {
        this.$input = this.$('.task-form__input');
        this.$error = $('#task-error');
        this.listenTo(this.collection, 'invalid', this.showInvalid);
    },

    create: function (e) {
        e.preventDefault();
        this.clearError();

        var title = $.trim(this.$input.val());
        if (title === '') {
            return this.showError("Title can't be empty");
        }

        // collection.create() builds the model, validates it, and POSTs.
        // {wait:true} defers adding it to the collection until the server
        // confirms (201), so we render a row with a real id.
        var self = this;
        this.collection.create({ title: title }, {
            wait: true,
            success: function () { self.$input.val('').focus(); },
            error: function (model, resp) { self.showError(self.serverError(resp)); }
        });
    },

    showInvalid: function (model, error) {
        this.showError(error);
    },

    serverError: function (resp) {
        try {
            return JSON.parse(resp.responseText).error;
        } catch (e) {
            return 'Could not save task';
        }
    },

    showError: function (message) {
        this.$error.text(message).prop('hidden', false);
    },

    clearError: function () {
        this.$error.text('').prop('hidden', true);
    }
});
