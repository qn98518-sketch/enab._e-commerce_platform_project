import { z } from "zod";
import { configSchema } from "../src/config";
import { ZodPipe } from "../src/common/zod.pipe";
import { hashToken } from "../src/auth/session.service";
const config = {
  NODE_ENV: "development",
  WEB_ORIGIN: "http://localhost:3000",
  API_PASSWORD: "x".repeat(32),
};
it("requires explicit local mode", () => {
  expect(configSchema.safeParse(config).success).toBe(true);
  for (const NODE_ENV of ["production", undefined])
    expect(configSchema.safeParse({ ...config, NODE_ENV }).success).toBe(false);
});
it("rejects arbitrary origins", () => {
  expect(configSchema.safeParse({ ...config, WEB_ORIGIN: "*" }).success).toBe(
    false,
  );
});
it("rejects unexpected fields", () => {
  const pipe = new ZodPipe(z.strictObject({ name: z.string() }));
  expect(() => pipe.transform({ name: "demo", role: "owner" })).toThrow();
});
it("uses a stable SHA256 digest", () => {
  expect(hashToken("abc")).toBe(
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  );
});
