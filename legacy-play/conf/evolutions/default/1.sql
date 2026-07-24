# --- !Ups
CREATE TABLE tasks (
                       id         BIGSERIAL PRIMARY KEY,
                       title      VARCHAR(255) NOT NULL,
                       status     VARCHAR(32)  NOT NULL DEFAULT 'TODO',
                       created_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
                       updated_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX idx_tasks_created_at ON tasks (created_at DESC);

# --- !Downs
DROP TABLE tasks;