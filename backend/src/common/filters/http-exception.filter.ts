import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

interface ErrorBody {
  statusCode: number;
  error: string;
  message: string | string[];
  path: string;
  timestamp: string;
  requestId?: string;
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Vidinė serverio klaida';
    let error = 'Internal Server Error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === 'string') {
        message = res;
      } else if (typeof res === 'object' && res !== null) {
        const obj = res as { message?: string | string[]; error?: string };
        message = obj.message ?? exception.message;
        error = obj.error ?? exception.name;
      }
    } else if (exception instanceof Error) {
      // Express body-parser PayloadTooLargeError — pateikia statusą per .status / .statusCode
      const err = exception as Error & { status?: number; statusCode?: number; type?: string };
      const errStatus = err.status ?? err.statusCode;
      if (errStatus && typeof errStatus === 'number' && errStatus >= 400 && errStatus < 600) {
        status = errStatus;
        if (err.type === 'entity.too.large' || errStatus === 413) {
          message = 'Užklausos kūnas per didelis';
          error = 'Payload Too Large';
        } else {
          message = exception.message;
          error = exception.name;
        }
      } else {
        message = process.env.NODE_ENV === 'production' ? 'Vidinė serverio klaida' : exception.message;
        this.logger.error(exception.stack ?? exception.message);
      }
    }

    const body: ErrorBody = {
      statusCode: status,
      error,
      message,
      path: request.originalUrl,
      timestamp: new Date().toISOString(),
      requestId: (request.headers['x-request-id'] as string) ?? undefined,
    };

    response.status(status).json(body);
  }
}
