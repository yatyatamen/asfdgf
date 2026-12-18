import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";

export function normalizeV7Password(value: unknown) {
  return typeof value === "string"
    ? value.trim().toUpperCase()
    : "";
}

export function verifyV7Password(submitted: string) {
  const hash = process.env.V7_FINAL_PASSWORD_HASH;
  if (!/^[a-f0-9]{64}$/i.test(hash ?? "")) return false;

  const submittedHash = createHash("sha256")
    .update(normalizeV7Password(submitted))
    .digest();
  const expectedHash = Buffer.from(hash!, "hex");

  return submittedHash.length === expectedHash.length &&
    timingSafeEqual(submittedHash, expectedHash);
}
