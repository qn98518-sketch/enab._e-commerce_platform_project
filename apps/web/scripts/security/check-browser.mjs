import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../.next/static/", import.meta.url));
const sensitive =
  /(?:PRIVATE_KEY|SECRET|PASSWORD|SERVICE_ROLE_KEY|DATABASE_URL|ACCESS_TOKEN|OIDC_TOKEN)$/;
const secrets = Object.entries(process.env)
  .filter(([name, value]) => sensitive.test(name) && value.length >= 12)
  .map(([, value]) => value);
const marker =
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|sb_secret_[\w-]{16,}|postgres(?:ql)?:\/\/[^\s/:]+:[^\s/]+@|x-vercel-trusted-oidc-idp-token|VERCEL_AUTOMATION_BYPASS_SECRET/;
let count = 0;
for (const name of readdirSync(root, { recursive: true })) {
  if (!/\.(?:js|json|map|css)$/.test(name)) continue;
  const source = readFileSync(join(root, name), "utf8");
  if (marker.test(source) || secrets.some((value) => source.includes(value))) {
    throw new Error(
      "Possible private credential in browser assets. Build blocked.",
    );
  }
  count++;
}
if (!count) throw new Error("No browser assets found");
console.log("Checked", count, "browser assets for credential markers.");
