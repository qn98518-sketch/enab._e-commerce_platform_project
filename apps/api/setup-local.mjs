import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
const config = readFileSync(".env.example", "utf8").replace(
  /PASSWORD=$/gm,
  () => "PASSWORD=" + randomBytes(32).toString("hex"),
);
writeFileSync(".env", config, { flag: "wx", mode: 0o600 });
writeFileSync(".env.runtime", config.replace(/^PG_PASSWORD=.*$/gm, ""), {
  flag: "wx",
  mode: 0o600,
});
