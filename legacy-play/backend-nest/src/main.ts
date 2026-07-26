import 'reflect-metadata';
import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { PlayErrorFilter } from './common/play-error.filter';

// Entry point. NestJS listens on PORT (default 3000). The reverse proxy in
// ../proxy forwards POST /api/tasks here; every other route stays on Play.
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // Reshape errors into Play's {"error": "..."} body so the frontend can't
  // tell which backend answered.
  app.useGlobalFilters(new PlayErrorFilter());
  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  // eslint-disable-next-line no-console
  console.log(`[backend-nest] tasks service listening on :${port} (owns POST /api/tasks)`);
}

bootstrap();
