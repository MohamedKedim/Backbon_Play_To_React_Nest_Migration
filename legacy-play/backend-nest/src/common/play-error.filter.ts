import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  ExceptionFilter,
} from '@nestjs/common';
import { Response } from 'express';

// NestJS's default error body is { statusCode, message, error }. Play returns
// { "error": "..." }. The frontend reads `JSON.parse(resp.responseText).error`
// (see public/javascripts/app/views/task-form-view.js), so to keep the
// migration invisible we reshape 400s into Play's exact body shape.
@Catch(BadRequestException)
export class PlayErrorFilter implements ExceptionFilter {
  catch(exception: BadRequestException, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const payload = exception.getResponse();

    let message: string;
    if (typeof payload === 'string') {
      message = payload;
    } else {
      const m = (payload as { message?: string | string[] }).message;
      message = Array.isArray(m) ? m[0] : (m ?? 'Bad request');
    }

    res.status(400).json({ error: message });
  }
}
