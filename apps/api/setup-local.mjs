import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
const config = readFileSync(".env.example", "utf8").replace(
  /PASSWORD=$/gm,
  () => "PASSWORD=" + randomBytes(32).toString("hex"),
);
writeFileSync(".env", config, { flag: "wx", mode: 0o600 });
writeFileSync(
  ".env.runtime",
  config
    .replace(/^PG_PASSWORD=.*$/gm, "")
    .replace(
      "ENAB_PARTNER_KEY=",
      "ENAB_PARTNER_KEY=" + randomBytes(32).toString("hex"),
    )
    .replace(
      "ENAB_PRIVATE_KEY=",
      "ENAB_PRIVATE_KEY=" + randomBytes(32).toString("hex"),
    ),
  {
    flag: "wx",
    mode: 0o600,
  },
);
