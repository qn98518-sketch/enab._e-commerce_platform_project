import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module";

async function main() {
  if (process.env.NODE_ENV !== "development" || process.env.ENAB_DEMO_MODE !== "1") {
    throw new Error("The API currently supports development test identities only; it must not run in production.");
  }
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  app.useBodyParser("json", { limit: "8mb" });
  app.setGlobalPrefix("api");
  app.enableCors({ origin: ["http://localhost:3000", "http://127.0.0.1:3000"] });
  await app.listen(Number(process.env.PORT || 4000), "127.0.0.1");
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
