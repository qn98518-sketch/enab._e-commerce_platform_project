import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export function saveCredentials(data: unknown): void {
  const path = join(mkdtempSync(join(tmpdir(), "enab-")), "credentials.json");
  writeFileSync(path, JSON.stringify(data, null, 2), {
    mode: 0o600,
    flag: "wx",
  });
  console.log("Temporary local credentials saved to", path);
}
