import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

function privateKey() {
  const value = process.env.ENAB_PRIVATE_KEY;
  if (!value || !/^[0-9a-f]{64}$/i.test(value))
    throw new Error("A 32-byte ENAB_PRIVATE_KEY is required");
  return Buffer.from(value, "hex");
}

// v1 | 96-bit nonce | 128-bit authentication tag | ciphertext
export function sealPrivate(bytes: Buffer, context: string): Buffer {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", privateKey(), nonce);
  cipher.setAAD(Buffer.from(context));
  const body = Buffer.concat([cipher.update(bytes), cipher.final()]);
  return Buffer.concat([Buffer.from([1]), nonce, cipher.getAuthTag(), body]);
}

export function openPrivate(bytes: Buffer, context: string): Buffer {
  if (bytes.length < 29 || bytes[0] !== 1) throw new Error("Invalid envelope");
  const cipher = createDecipheriv(
    "aes-256-gcm",
    privateKey(),
    bytes.subarray(1, 13),
  );
  cipher.setAAD(Buffer.from(context));
  cipher.setAuthTag(bytes.subarray(13, 29));
  return Buffer.concat([cipher.update(bytes.subarray(29)), cipher.final()]);
}
