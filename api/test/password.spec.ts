import { describe, expect, it } from "vitest";
import { hashArgon2, hashScrypt, verifyArgon2, verifyScrypt } from "../src/auth/password.js";

describe("password compatibility", () => {
  it("verifies the legacy scrypt format", () => {
    const stored = hashScrypt("admin123");
    expect(stored.startsWith("scrypt$")).toBe(true);
    expect(verifyScrypt("admin123", stored)).toBe(true);
    expect(verifyScrypt("wrong", stored)).toBe(false);
  });

  it("round-trips argon2id", async () => {
    const stored = await hashArgon2("admin123");
    expect(stored.startsWith("$argon2id$")).toBe(true);
    expect(await verifyArgon2(stored, "admin123")).toBe(true);
    expect(await verifyArgon2(stored, "wrong")).toBe(false);
  });
});
