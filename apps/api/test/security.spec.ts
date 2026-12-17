import { randomBytes } from "node:crypto";
import { openPrivate, sealPrivate } from "../src/security/seal";

it("fails closed on missing keys, changed context, tampering and wrong keys", () => {
  const original = process.env.ENAB_PRIVATE_KEY;
  try {
    delete process.env.ENAB_PRIVATE_KEY;
    const data = Buffer.from("private text");
    expect(() => sealPrivate(data, "a")).toThrow();
    process.env.ENAB_PRIVATE_KEY = randomBytes(32).toString("hex");
    const sealed = sealPrivate(data, "a");
    expect(sealed).not.toEqual(sealPrivate(data, "a"));
    expect(openPrivate(sealed, "a")).toEqual(data);
    expect(() => openPrivate(sealed, "b")).toThrow();
    const changed = Buffer.from(sealed);
    changed[29] = 1 ^ changed[29]!;
    expect(() => openPrivate(changed, "a")).toThrow();
    process.env.ENAB_PRIVATE_KEY = randomBytes(32).toString("hex");
    expect(() => openPrivate(sealed, "a")).toThrow();
  } finally {
    if (original === undefined) delete process.env.ENAB_PRIVATE_KEY;
    else process.env.ENAB_PRIVATE_KEY = original;
  }
});
