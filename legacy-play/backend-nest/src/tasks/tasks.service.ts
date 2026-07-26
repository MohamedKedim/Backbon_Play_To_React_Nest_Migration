import { BadRequestException, Injectable } from '@nestjs/common';
import { TasksRepository } from './tasks.repository';
import { parseStatus, TaskJson, TaskStatus } from './task-contract';

const MAX_TITLE = 255;

// Validation is a line-for-line port of Play's TaskController.create()
// (app/controllers/TaskController.java) so the 400 messages are byte-identical.
// We validate manually rather than with class-validator precisely because the
// exact wording of each message is part of the contract the frontend reads.
@Injectable()
export class TasksService {
  constructor(private readonly repo: TasksRepository) {}

  async create(body: unknown): Promise<TaskJson> {
    if (body === null || typeof body !== 'object' || Array.isArray(body)) {
      throw new BadRequestException('Expected a JSON body');
    }
    const obj = body as Record<string, unknown>;

    let title = hasNonNull(obj, 'title') ? String(obj.title) : null;
    if (title === null || title.trim().length === 0) {
      throw new BadRequestException("'title' is required");
    }
    title = title.trim();
    if (title.length > MAX_TITLE) {
      throw new BadRequestException(`'title' must be ${MAX_TITLE} characters or fewer`);
    }

    let status: TaskStatus = 'TODO';
    if (hasNonNull(obj, 'status')) {
      const parsed = parseStatus(String(obj.status));
      if (parsed === null) {
        throw new BadRequestException("'status' must be TODO, IN_PROGRESS or DONE");
      }
      status = parsed;
    }

    return this.repo.create(title, status);
  }
}

// Equivalent of Jackson's body.hasNonNull(field): present and not null.
function hasNonNull(obj: Record<string, unknown>, key: string): boolean {
  return obj[key] !== undefined && obj[key] !== null;
}
