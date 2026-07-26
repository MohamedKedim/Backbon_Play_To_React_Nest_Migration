import { Inject, Injectable } from '@nestjs/common';
import { Pool } from 'pg';
import { PG_POOL } from '../db/db.module';
import { rowToTaskJson, TaskJson, TaskStatus } from './task-contract';

// Mirrors the SQL in Play's app/repositories/TaskRepository.java (create()):
//   INSERT INTO tasks (title, status) VALUES (?, ?) RETURNING <COLUMNS>
//
// The one difference is how timestamps are selected. Play reads them as JDBC
// Timestamps and lets Instant.toString() format them. node-postgres would
// hand back a millisecond-precision JS Date, losing Postgres's microseconds.
// So we render the timestamps in SQL with to_char(... 'US') (6 microsecond
// digits, UTC) and re-apply Java's group-of-3 trimming in task-contract.ts.
const TS = (col: string) =>
  `to_char(${col} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US')`;

const RETURNING =
  `id, title, status, ${TS('created_at')} AS created_at, ${TS('updated_at')} AS updated_at`;

@Injectable()
export class TasksRepository {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async create(title: string, status: TaskStatus): Promise<TaskJson> {
    const sql =
      `INSERT INTO tasks (title, status) VALUES ($1, $2) RETURNING ${RETURNING}`;
    const { rows } = await this.pool.query(sql, [title, status]);
    return rowToTaskJson(rows[0]);
  }
}
