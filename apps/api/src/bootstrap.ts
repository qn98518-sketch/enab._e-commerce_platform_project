import { Database } from "./database/database";
import "reflect-metadata";
import { INestApplication, ConsoleLogger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
import { Request, Response, NextFunction } from "express";
import helmet from "helmet";
import { randomUUID } from "node:crypto";
import { map } from "rxjs";
import { AppModule } from "./app.module";
import { Live } from "./after/live";
import { settings } from "./config";
import { ErrorFilter } from "./common/error.filter";

export async function createApp(): Promise<INestApplication> {
  const config = settings();
  if (
    config.NODE_ENV !== "test" &&
    process.env.ENAB_LEGACY_DEMO_ENABLED !== "1"
  )
    throw new Error(
      "Legacy demo is disabled. Use the Supabase API entrypoint.",
    );
  const logger = new ConsoleLogger({ json: true });
  const app = await NestFactory.create(AppModule, {
    logger: config.NODE_ENV === "test" ? false : logger,
    abortOnError: false,
  });
  app.setGlobalPrefix("api");
  app.get(Live).attach(app);
  app.use(helmet());
  app.use((req: Request, res: Response, next: NextFunction) => {
    const requestId = randomUUID();
    Object.assign(req, { requestId });
    res.setHeader("X-Request-Id", requestId);
    res.setHeader("Cache-Control", "no-store");
    res.on("finish", () => {
      if (config.NODE_ENV !== "test")
        logger.log({ requestId, method: req.method, status: res.statusCode });
    });
    next();
  });
  app.enableCors({
    origin: config.WEB_ORIGIN,
    allowedHeaders: [
      "Authorization",
      "Content-Type",
      "Idempotency-Key",
      "X-Store-Id",
    ],
    exposedHeaders: ["X-Request-Id"],
  });
  app.useGlobalFilters(new ErrorFilter(app.get(Database)));
  app.useGlobalInterceptors({
    intercept: (_context, next) =>
      next.handle().pipe(
        map((data: unknown) => ({
          success: true,
          data,
          message: "Operation completed",
        })),
      ),
  });
  const options = new DocumentBuilder()
    .setTitle("enab. local API")
    .setDescription(
      "Use a local:session token. Successful responses include success, data and message. Errors include success=false and error with code, message and fields.",
    )
    .setVersion("0.1")
    .addBearerAuth()
    .build();
  SwaggerModule.setup("docs", app, SwaggerModule.createDocument(app, options));
  return app;
}
