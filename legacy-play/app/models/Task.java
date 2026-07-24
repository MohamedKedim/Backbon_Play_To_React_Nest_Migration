package models;

import com.fasterxml.jackson.databind.node.ObjectNode;
import play.libs.Json;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;

public class Task {

    public enum Status {
        TODO, IN_PROGRESS, DONE;

        /** Lenient parse for API input. Returns null on unknown values. */
        public static Status parse(String raw) {
            if (raw == null) return null;
            try {
                return Status.valueOf(raw.trim().toUpperCase().replace('-', '_'));
            } catch (IllegalArgumentException e) {
                return null;
            }
        }
    }

    public final long id;
    public final String title;
    public final Status status;
    public final Instant createdAt;
    public final Instant updatedAt;

    public Task(long id, String title, Status status, Instant createdAt, Instant updatedAt) {
        this.id = id;
        this.title = title;
        this.status = status;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
    }

    public static Task from(ResultSet rs) throws SQLException {
        return new Task(
                rs.getLong("id"),
                rs.getString("title"),
                Status.valueOf(rs.getString("status")),
                rs.getTimestamp("created_at").toInstant(),
                rs.getTimestamp("updated_at").toInstant()
        );
    }

    /**
     * Explicit serialization rather than Json.toJson(this): Play's default
     * ObjectMapper has no JavaTimeModule registered, so Instant fields would
     * render as nested {seconds, nanos} objects instead of ISO-8601 strings.
     * The NestJS service in Part 3 must produce byte-identical output, so the
     * contract is pinned here deliberately.
     */
    public ObjectNode toJson() {
        ObjectNode node = Json.newObject();
        node.put("id", id);
        node.put("title", title);
        node.put("status", status.name());
        node.put("createdAt", createdAt.toString());
        node.put("updatedAt", updatedAt.toString());
        return node;
    }
}