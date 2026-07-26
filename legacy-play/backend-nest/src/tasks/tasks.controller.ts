import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { TasksService } from './tasks.service';
import { TaskJson } from './task-contract';

// The single migrated endpoint. Route path matches Play's conf/routes entry:
//   POST /api/tasks  ->  controllers.TaskController.create
//
// Everything else under /api/tasks (GET list, GET/:id, PUT/:id, DELETE/:id)
// is deliberately NOT implemented here — the reverse proxy keeps those on
// Play. This service owns exactly one route, by design.
@Controller()
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  @Post('api/tasks')
  @HttpCode(201)
  create(@Body() body: unknown): Promise<TaskJson> {
    return this.tasks.create(body);
  }
}
