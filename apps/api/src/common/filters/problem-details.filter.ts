import { STATUS_CODES } from "node:http";
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { trace } from "@opentelemetry/api";
import type { Request, Response } from "express";

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  requestId?: string;
  traceId?: string;
  errors?: string[];
}

interface HttpExceptionBody {
  message?: string | string[];
  error?: string;
}

@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request & { id?: string | number }>();
    const response = http.getResponse<Response>();

    const isHttpException = exception instanceof HttpException;
    const status = isHttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    const isProduction = process.env.NODE_ENV === "production";
    const { detail, errors } = this.extractDetail(exception, status, isProduction);

    const requestId = request.id !== undefined ? String(request.id) : undefined;
    const traceId = trace.getActiveSpan()?.spanContext().traceId;

    const payload: ProblemDetails = {
      type: "about:blank",
      title: STATUS_CODES[status] ?? "Error",
      status,
      detail,
      instance: request.originalUrl || request.url,
      ...(requestId ? { requestId } : {}),
      ...(traceId ? { traceId } : {}),
      ...(errors && errors.length > 0 ? { errors } : {}),
    };

    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        { err: exception, status, requestId, traceId, instance: payload.instance },
        "Erro interno não tratado",
      );
    } else {
      this.logger.warn(
        { status, requestId, traceId, instance: payload.instance, detail },
        "Erro HTTP",
      );
    }

    response.status(status).type("application/problem+json").json(payload);
  }

  private extractDetail(
    exception: unknown,
    status: number,
    isProduction: boolean,
  ): { detail: string; errors?: string[] } {
    if (!(exception instanceof HttpException)) {
      if (!isProduction && exception instanceof Error) {
        return { detail: exception.message };
      }
      return { detail: "Ocorreu um erro interno inesperado." };
    }

    if (status >= HttpStatus.INTERNAL_SERVER_ERROR && isProduction) {
      return { detail: "Ocorreu um erro interno inesperado." };
    }

    const raw = exception.getResponse();
    if (typeof raw === "string") {
      return { detail: raw };
    }

    if (typeof raw === "object" && raw !== null) {
      const body = raw as HttpExceptionBody;
      if (Array.isArray(body.message)) {
        return {
          detail: "Dados de entrada inválidos.",
          errors: body.message.map(String),
        };
      }
      if (typeof body.message === "string") {
        return { detail: body.message };
      }
    }

    return { detail: exception.message };
  }
}
