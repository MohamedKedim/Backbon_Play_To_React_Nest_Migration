package controllers;

import com.fasterxml.jackson.databind.JsonNode;
import models.Task;
import play.libs.Json;
import play.mvc.Controller;
import play.mvc.Http;
import play.mvc.Result;
import repositories.TaskRepository;

import javax.inject.Inject;
import java.util.Optional;
import java.util.stream.Collectors;

public class TaskController extends Controller {

    private static final int MAX_TITLE = 255;

    private final TaskRepository repo;

    @Inject
    public TaskController(TaskRepository repo) {
        this.repo = repo;
    }

    public Result list() {
        return ok(Json.toJson(
                repo.list().stream().map(Task::toJson).collect(Collectors.toList())
        ));
    }

    public Result get(Long id) {
        return repo.findById(id)
                .map(t -> ok(t.toJson()))
                .orElseGet(() -> notFound(error("No task with id " + id)));
    }

    public Result create(Http.Request request) {
        JsonNode body = request.body().asJson();
        if (body == null) return badRequest(error("Expected a JSON body"));

        String title = text(body, "title");
        if (title == null || title.isBlank()) return badRequest(error("'title' is required"));
        title = title.trim();
        if (title.length() > MAX_TITLE) {
            return badRequest(error("'title' must be " + MAX_TITLE + " characters or fewer"));
        }

        Task.Status status = Task.Status.TODO;
        if (body.hasNonNull("status")) {
            status = Task.Status.parse(body.get("status").asText());
            if (status == null) return badRequest(error("'status' must be TODO, IN_PROGRESS or DONE"));
        }

        return created(repo.create(title, status).toJson());
    }

    public Result update(Long id, Http.Request request) {
        JsonNode body = request.body().asJson();
        if (body == null) return badRequest(error("Expected a JSON body"));

        String title = null;
        if (body.hasNonNull("title")) {
            title = body.get("title").asText().trim();
            if (title.isBlank()) return badRequest(error("'title' cannot be empty"));
            if (title.length() > MAX_TITLE) {
                return badRequest(error("'title' must be " + MAX_TITLE + " characters or fewer"));
            }
        }

        Task.Status status = null;
        if (body.hasNonNull("status")) {
            status = Task.Status.parse(body.get("status").asText());
            if (status == null) return badRequest(error("'status' must be TODO, IN_PROGRESS or DONE"));
        }

        if (title == null && status == null) {
            return badRequest(error("Provide 'title' and/or 'status'"));
        }

        Optional<Task> updated = repo.update(id, title, status);
        return updated.map(t -> ok(t.toJson()))
                .orElseGet(() -> notFound(error("No task with id " + id)));
    }

    public Result delete(Long id) {
        return repo.delete(id)
                ? noContent()
                : notFound(error("No task with id " + id));
    }

    private static String text(JsonNode body, String field) {
        return body.hasNonNull(field) ? body.get(field).asText() : null;
    }

    private static JsonNode error(String message) {
        return Json.newObject().put("error", message);
    }
}