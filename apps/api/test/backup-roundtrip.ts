// Disposable local verification only. No plaintext dump is written to disk.
import { randomBytes } from "node:crypto";
import { openPrivate, sealPrivate } from "../src/security/seal";
import { strict as assert } from "node:assert";

async function check() {
  const parts: Buffer[] = [];
  for await (const chunk of process.stdin) parts.push(chunk as Buffer);
  const dump = Buffer.concat(parts);
  assert.equal(dump.subarray(0, 5).toString(), "PGDMP");
  process.env.ENAB_PRIVATE_KEY = randomBytes(32).toString("hex");
  const sealed = sealPrivate(dump, "test-backup");
  assert.ok(!sealed.includes(Buffer.from("privacy_consents")));
  const recovered = openPrivate(sealed, "test-backup");
  assert.deepEqual(recovered, dump);
  process.stdout.write(recovered);
}
void check();
