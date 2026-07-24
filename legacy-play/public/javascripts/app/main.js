// Bootstrap: build the single collection, wire the views to it, then start the
// router (which triggers the initial fetch). Nothing here touches the DOM or
// the network directly — it just composes the pieces.
$(function () {

    var tasks = new App.Collections.Tasks();

    // Exposed so it can be inspected in the console and, in Part 2, handed to
    // a React component as the shared source of truth.
    App.tasks = tasks;

    new App.Views.TaskList({ el: '#task-list', collection: tasks });
    new App.Views.TaskForm({ el: '#task-form', collection: tasks });

    App.router = new App.Router({ collection: tasks });
    Backbone.history.start();
});
