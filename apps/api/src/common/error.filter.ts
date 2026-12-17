import { reportFailure } from "../operations/alerts";
import {
  Catch,
  ExceptionFilter,
  ArgumentsHost,
  HttpException,
} from "@nestjs/common";
import { Response } from "express";
import { STATUS_CODES } from "node:http";

import { Database } from "../database/database";
import { audits } from "../database/schema";
import { AuthRequest } from "../auth/auth.guard";
import { z } from "zod";

@Catch()
export class ErrorFilter implements ExceptionFilter {
  constructor(private readonly database: Database) {}
  async catch(error: unknown, host: ArgumentsHost): Promise<void> {
    const req = host.switchToHttp().getRequest<AuthRequest>();
    const response = host.switchToHttp().getResponse<Response>();
    const status = error instanceof HttpException ? error.getStatus() : 500;
    // Use only the registered route template. Raw paths and input may contain secrets.
    const route: unknown = req.route?.path;
    if (typeof route === "string" && req.requestId)
      reportFailure(route, status, req.requestId, error);
    if (
      req.actor &&
      typeof route === "string" &&
      ["POST", "PATCH", "PUT", "DELETE"].includes(req.method)
    ) {
      const id = z.uuid().safeParse(req.params.id);
      try {
        await this.database.db.insert(audits).values({
          actorId: req.actor.userId,
          requestId: req.requestId,
          targetId: id.success ? id.data : null,
          targetType: "request",
          action: req.method + " " + route,
          result: status === 403 ? "denied" : "failed",
          reason: "HTTP_" + status,
        });
      } catch {
        console.error("Audit write failed", req.requestId);
      }
    }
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
