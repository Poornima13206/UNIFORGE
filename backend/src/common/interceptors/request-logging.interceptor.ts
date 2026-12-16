import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';

@Injectable()
export class RequestLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const httpCtx = context.switchToHttp();
    const request = httpCtx.getRequest<Request>();
    const response = httpCtx.getResponse<Response>();
    const startedAt = Date.now();

    return next.handle().pipe(
      tap({
        next: () => {
          const durationMs = Date.now() - startedAt;
          this.logger.log(
            `${request.method} ${request.url} ${response.statusCode} - ${durationMs}ms`,
          );
        },
        error: (err: unknown) => {
          const durationMs = Date.now() - startedAt;
          const status =
            typeof err === 'object' && err !== null && 'getStatus' in err
              ? (err as { getStatus: () => number }).getStatus()
              : 500;
          this.logger.warn(`${request.method} ${request.url} ${status} - ${durationMs}ms`);
        },
      }),
    );
  }
}
