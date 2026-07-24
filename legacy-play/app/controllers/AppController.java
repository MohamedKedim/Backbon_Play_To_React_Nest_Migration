package controllers;

import play.mvc.Controller;
import play.mvc.Result;

/**
 * Serves the legacy single-page shell. The page itself is static — all data
 * flows through the JSON API under /api/tasks, driven by the Backbone layer
 * in public/javascripts.
 */
public class AppController extends Controller {

    public Result index() {
        return ok(views.html.index.render());
    }
}
