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
    const message = STATUS_CODES[status] ?? "Request failed";
    response.status(status).json({
      success: false,
      error: {
        code: message.toUpperCase().replace(/\W+/g, "_"),
        message,
        fields,
      },
    });
  }
}
