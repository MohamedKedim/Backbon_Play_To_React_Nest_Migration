// Bootstrap: build the single collection, wire the views to it, then start the
// router (which triggers the initial fetch). Nothing here touches the DOM or
// the network directly — it just composes the pieces.
$(function () {

    var tasks = new App.Collections.Tasks();

    // Exposed so it can be inspected in the console and, in Part 2, handed to
    // a React component as the shared source of truth.
    App.tasks = tasks;

    // Part 2: the list view is now React (App.Views.TaskListReact), mounted
    // via the Backbone.View wrapper in task-list-react-view.js.
    // The legacy pure-Backbone view (App.Views.TaskList) still exists on
    // disk for reference — see task-list-view.js — but is no longer loaded.
    new App.Views.TaskListReact({ el: '#task-list', collection: tasks }).render();
    new App.Views.TaskForm({ el: '#task-form', collection: tasks });

    App.router = new App.Router({ collection: tasks });
    Backbone.history.start();
});
