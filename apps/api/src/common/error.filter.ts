import {
  Catch,
  ExceptionFilter,
  ArgumentsHost,
  HttpException,
} from "@nestjs/common";
import { Response } from "express";
import { STATUS_CODES } from "node:http";

@Catch()
export class ErrorFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const status = error instanceof HttpException ? error.getStatus() : 500;
    const body = error instanceof HttpException ? error.getResponse() : null;
    const fields =
      body && typeof body === "object" && "fields" in body ? body.fields : {};
    const label = STATUS_CODES[status] ?? "Request failed";
    const guidance: Record<number, string> = {
      400: "Check the request fields and try again.",
      401: "Sign in again with a valid session.",
      403: "This account cannot access the requested resource.",
      409: "This action conflicts with the current record. Refresh and review before retrying.",
      429: "Too many requests. Wait before trying again.",
      503: "Service unavailable. Check the current record before retrying.",
    };
    response.status(status).json({
      success: false,
      error: {
        code: label.toUpperCase().replace(/\W+/g, "_"),
        message: guidance[status] ?? label,
        fields,
      },
    });
  }
}
