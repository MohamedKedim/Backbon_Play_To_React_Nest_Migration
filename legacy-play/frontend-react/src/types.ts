// Wire format pinned in models.Task.toJson() on the Play side. Kept in one
// place so React components refer to a named type instead of index-accessing
// `any`, and so Part 3's NestJS service has a single reference for the
// contract it must reproduce byte-for-byte.

export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'DONE';

export interface TaskJson {
  id: number;
  title: string;
  status: TaskStatus;
  createdAt: string; // ISO-8601
  updatedAt: string; // ISO-8601
}

export const TASK_STATUSES: TaskStatus[] = ['TODO', 'IN_PROGRESS', 'DONE'];

export const STATUS_LABEL: Record<TaskStatus, string> = {
  TODO: 'To do',
  IN_PROGRESS: 'In progress',
  DONE: 'Done',
};
