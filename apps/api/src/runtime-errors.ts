import {
  ArgumentsHost,
  Catch,
  HttpException,
  type ExceptionFilter,
} from "@nestjs/common";
import type { Response } from "express";

export function requestFailure(error: unknown): {
  status: number;
  body: object;
} {
  if (error instanceof HttpException) {
    const status = error.getStatus(),
      body = error.getResponse();
    return {
      status,
      body:
        typeof body === "string" ? { statusCode: status, message: body } : body,
    };
  }
  let cause = error;
  for (
    let depth = 0;
    depth < 4 && cause && typeof cause === "object";
    depth++
  ) {
    const value = cause as { code?: string; message?: string; cause?: unknown };
    if (
      [
        "EAI_AGAIN",
        "ENOTFOUND",
        "ECONNRESET",
        "ECONNREFUSED",
        "ETIMEDOUT",
        "EPIPE",
        "53300",
        "57P01",
        "57P02",
        "57P03",
      ].includes(value.code ?? "") ||
      /^08[A-Z0-9]{3}$/.test(value.code ?? "") ||
      /connection (terminated|timeout)|timeout exceeded when trying to connect|MaxClientsInSessionMode|max clients reached|remaining connection slots/i.test(
        value.message ?? "",
      )
    )
      return {
        status: 503,
        body: {
          statusCode: 503,
          message: "Dịch vụ dữ liệu đang gián đoạn. Vui lòng thử lại sau.",
        },
      };
    cause = value.cause;
  }
  return {
    status: 500,
    body: {
      statusCode: 500,
      message: "Không thể xử lý yêu cầu. Vui lòng thử lại.",
    },
  };
}

@Catch()
export class RuntimeExceptionFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const failure = requestFailure(error);
    // Never log SQL/parameters, raw provider errors or request credentials.
    if (!(error instanceof HttpException))
      console.error(
        failure.status === 503
          ? "API dependency unavailable"
          : "API request failed",
      );
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(failure.status)
      .json(failure.body);
  }
}
