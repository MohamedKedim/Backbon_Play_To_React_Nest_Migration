// The wire contract, reproduced from Play's models.Task.toJson().
// This file is where byte-for-byte parity is enforced. If Play's serializer
// changes, this changes with it (and the golden contract test catches drift).

export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'DONE';

export const STATUSES: readonly TaskStatus[] = ['TODO', 'IN_PROGRESS', 'DONE'];

export interface TaskJson {
  id: number;
  title: string;
  status: TaskStatus;
  createdAt: string; // ISO-8601, Java Instant.toString() format
  updatedAt: string;
}

// Mirror of models.Task.Status.parse() on the Play side: trim, uppercase,
// '-' → '_', return null on anything unknown.
export function parseStatus(raw: string | null | undefined): TaskStatus | null {
  if (raw == null) return null;
  const norm = raw.trim().toUpperCase().replace(/-/g, '_');
  return (STATUSES as readonly string[]).includes(norm) ? (norm as TaskStatus) : null;
}

// Reproduce Java's Instant.toString() rendering from Postgres microseconds.
//
// Java Instant.toString() emits RFC-3339 with a 'Z' suffix and fractional
// seconds in GROUPS OF 3 digits, trimming trailing all-zero groups:
//   .846296  -> "...57.846296Z"   (6 digits)
//   .846000  -> "...57.846Z"      (trailing 000 group dropped)
//   .000000  -> "...57Z"          (no fraction at all)
//
// Postgres TIMESTAMPTZ stores microseconds (6 digits). We read it via
// to_char(... 'US') which always gives exactly 6 fractional digits, then
// apply Java's group-of-3 trimming here.
//
// `base19` is "YYYY-MM-DDTHH:MM:SS"; `micros6` is the 6-digit microsecond part.
export function javaInstant(base19: string, micros6: string): string {
  let nanos = (micros6 + '000000000').slice(0, 9); // pad to 9 (nanoseconds)
  while (nanos.length > 0 && nanos.endsWith('000')) {
    nanos = nanos.slice(0, -3);
  }
  return nanos.length > 0 ? `${base19}.${nanos}Z` : `${base19}Z`;
}

// Build a TaskJson from a DB row whose created_at/updated_at columns were
// selected via to_char(... 'YYYY-MM-DD"T"HH24:MI:SS.US') → "…T…:…:….845296".
export function rowToTaskJson(row: {
  id: string | number;
  title: string;
  status: string;
  created_at: string;
  updated_at: string;
}): TaskJson {
  return {
    // pg returns bigint (int8) as a string to avoid precision loss; Play
    // emits it as a JSON number, so coerce.
    id: Number(row.id),
    title: row.title,
    status: row.status as TaskStatus,
    createdAt: fromToChar(row.created_at),
    updatedAt: fromToChar(row.updated_at),
  };
}

function fromToChar(value: string): string {
  const dot = value.indexOf('.');
  if (dot === -1) return `${value}Z`;
  const base19 = value.slice(0, dot);
  const micros6 = value.slice(dot + 1);
  return javaInstant(base19, micros6);
}
