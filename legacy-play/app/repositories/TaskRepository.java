package repositories;

import models.Task;
import play.db.Database;

import javax.inject.Inject;
import javax.inject.Singleton;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@Singleton
public class TaskRepository {

    private static final String COLUMNS = "id, title, status, created_at, updated_at";

    private final Database db;

    @Inject
    public TaskRepository(Database db) {
        this.db = db;
    }

    public List<Task> list() {
        return db.withConnection(conn -> {
            List<Task> out = new ArrayList<>();
            try (PreparedStatement ps = conn.prepareStatement(
                    "SELECT " + COLUMNS + " FROM tasks ORDER BY created_at DESC");
                 ResultSet rs = ps.executeQuery()) {
                while (rs.next()) out.add(Task.from(rs));
            }
            return out;
        });
    }

    public Optional<Task> findById(long id) {
        return db.withConnection(conn -> {
            try (PreparedStatement ps = conn.prepareStatement(
                    "SELECT " + COLUMNS + " FROM tasks WHERE id = ?")) {
                ps.setLong(1, id);
                try (ResultSet rs = ps.executeQuery()) {
                    return rs.next() ? Optional.of(Task.from(rs)) : Optional.<Task>empty();
                }
            }
        });
    }

    public Task create(String title, Task.Status status) {
        return db.withConnection(conn -> {
            try (PreparedStatement ps = conn.prepareStatement(
                    "INSERT INTO tasks (title, status) VALUES (?, ?) " +
                            "RETURNING " + COLUMNS)) {
                ps.setString(1, title);
                ps.setString(2, status.name());
                try (ResultSet rs = ps.executeQuery()) {
                    rs.next();
                    return Task.from(rs);
                }
            }
        });
    }

    /** Partial update: null arguments leave the existing column untouched. */
    public Optional<Task> update(long id, String title, Task.Status status) {
        return db.withConnection(conn -> {
            try (PreparedStatement ps = conn.prepareStatement(
                    "UPDATE tasks SET " +
                            "  title      = COALESCE(?, title), " +
                            "  status     = COALESCE(?, status), " +
                            "  updated_at = now() " +
                            "WHERE id = ? " +
                            "RETURNING " + COLUMNS)) {
                ps.setString(1, title);
                ps.setString(2, status == null ? null : status.name());
                ps.setLong(3, id);
                try (ResultSet rs = ps.executeQuery()) {
                    return rs.next() ? Optional.of(Task.from(rs)) : Optional.<Task>empty();
                }
            }
        });
    }

    public boolean delete(long id) {
        return db.withConnection(conn -> {
            try (PreparedStatement ps = conn.prepareStatement("DELETE FROM tasks WHERE id = ?")) {
                ps.setLong(1, id);
                return ps.executeUpdate() > 0;
            }
        });
    }
}