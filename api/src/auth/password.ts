import crypto from "node:crypto";
import argon2 from "argon2";

const KEYLEN = 64;

export function hashScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, KEYLEN).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyScrypt(password: string, stored: string): boolean {
  if (!stored.startsWith("scrypt$")) return false;
  const [, salt, hash] = stored.split("$");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = crypto.scryptSync(password, salt, expected.length);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

export function hashArgon2(password: string): Promise<string> {
  return argon2.hash(password, { type: argon2.argon2id });
}

export function verifyArgon2(hash: string, password: string): Promise<boolean> {
  return argon2.verify(hash, password).catch(() => false);
}
