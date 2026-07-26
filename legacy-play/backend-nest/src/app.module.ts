import { Module } from '@nestjs/common';
import { DbModule } from './db/db.module';
import { TasksModule } from './tasks/tasks.module';

@Module({
  imports: [DbModule, TasksModule],
})
export class AppModule {}
