import {
  Catch,
  HttpException,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter
} from "@nestjs/common";
import type { Response } from "express";
import { ZodError } from "zod";
import { ApiError } from "./api-error.js";
import { issuesToFields } from "./zod-validation.pipe.js";

type Normalized = {
  status: number;
  code: string;
  message: string;
  fields?: Record<string, string>;
};

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const { status, code, message, fields } = this.normalize(exception);
    if (status >= 500) {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    }
    res.status(status).json({ error: { code, message, ...(fields ? { fields } : {}) } });
  }

  private normalize(exception: unknown): Normalized {
    if (exception instanceof ApiError) {
      return {
        status: exception.status,
        code: exception.code,
        message: exception.message,
        fields: exception.fields
      };
    }
    if (exception instanceof ZodError) {
      return {
        status: 400,
        code: "VALIDATION_FAILED",
        message: "Validation failed",
        fields: issuesToFields(exception)
      };
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      if (status === 404) return { status, code: "NOT_FOUND", message: "Not found" };
      const body = exception.getResponse();
      if (typeof body === "object" && body !== null) {
        const { code, message } = body as { code?: string; message?: string | string[] };
        return {
          status,
          code: code ?? `HTTP_${status}`,
          message: Array.isArray(message) ? message.join("; ") : (message ?? exception.message)
        };
      }
      return { status, code: `HTTP_${status}`, message: exception.message };
    }
    return { status: 500, code: "INTERNAL_ERROR", message: "Internal server error" };
  }
}
