// Renders the whole collection as a <ul>. It owns no data of its own — it
// only listens to the collection and paints TaskItem views. Swapping this out
// for a React component in Part 2 means re-subscribing to the same events.
App.Views.TaskList = Backbone.View.extend({

    initialize: function () {
        this.listenTo(this.collection, 'reset', this.render);
        this.listenTo(this.collection, 'add', this.addOne);
        this.listenTo(this.collection, 'remove', this.toggleEmpty);
    },

    // Full repaint — used after the initial fetch (a reset).
    render: function () {
        this.$el.empty();
        this.collection.each(this.addOne, this);
        this.toggleEmpty();
        return this;
    },

    addOne: function (task) {
        var view = new App.Views.TaskItem({ model: task });
        this.$el.append(view.render().el);
        this.toggleEmpty();
    },

    // Show a placeholder row when there are no tasks.
    toggleEmpty: function () {
        this.$('.task-list__empty').remove();
        if (this.collection.length === 0) {
            this.$el.append('<li class="task-list__empty">No tasks yet.</li>');
        }
    }
});
