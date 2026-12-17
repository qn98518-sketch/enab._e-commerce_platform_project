import { createApp } from "./bootstrap";
import { settings } from "./config";
async function main(): Promise<void> {
  const app = await createApp();
  app.enableShutdownHooks();
  await app.listen(settings().PORT, "127.0.0.1");
}
void main().catch(() => {
  console.error("API startup failed. Check local configuration and database.");
  process.exitCode = 1;
});
