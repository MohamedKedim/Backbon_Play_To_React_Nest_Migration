// The React-Backbone bridge — the ONE file in the app that knows about
// both frameworks. Everything else stays purely one or the other.
//
// Why a Backbone.View wrapper (rather than mounting React directly in
// main.js): keeps the composition style of the app uniform — main.js still
// says `new App.Views.Something({el, collection})`. When (in a later step
// of the migration) the router or a parent view wants to swap panels via
// `view.remove()`, this wrapper cleans up the React tree first, avoiding
// leaked roots and detached DOM subscriptions.
//
// The React side lives in ../../react/dist/app-react.iife.js and exposes
// window.AppReact.{mount, unmount}. See frontend-react/src/main.tsx.
App.Views.TaskListReact = Backbone.View.extend({

    render: function () {
        // From this call on, React owns the DOM inside this.el and repaints
        // itself whenever the collection fires add/remove/change/reset/sync.
        // Backbone does not subscribe here — React does, via the
        // useBackboneCollection hook.
        window.AppReact.mount(this.el, this.collection);
        return this;
    },

    remove: function () {
        // Tear down React first so effects (event subscriptions on the
        // collection) run their cleanup and don't leak. Then let Backbone
        // do its own remove (detaches events on this.el, removes the
        // element from the DOM).
        window.AppReact.unmount(this.el);
        return Backbone.View.prototype.remove.call(this);
    }
});
