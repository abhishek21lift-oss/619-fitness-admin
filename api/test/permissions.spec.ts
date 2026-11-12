import { describe, expect, it } from "vitest";
import type { SessionUser } from "../src/auth/auth.types.js";
import { can, effectivePermissions } from "../src/auth/permissions.js";

describe("permission defaults", () => {
  it("lets front desk sell and adjust but not manage money or settings", () => {
    const desk = { role: "front_desk", permissionsJson: {} } as SessionUser;
    expect(can(desk, "billing:sell")).toBe(true);
    expect(can(desk, "billing:adjust")).toBe(true);
    expect(can(desk, "settings:write")).toBe(false);
    expect(can(desk, "payments:edit")).toBe(false);
    expect(can(desk, "payments:discount")).toBe(false);
    expect(can(desk, "payments:refund")).toBe(false);
    expect(can(desk, "payments:write-off")).toBe(false);
  });

  it("lets a manager refund and write off but not edit a recorded payment", () => {
    const manager = { role: "manager", permissionsJson: {} } as SessionUser;
    expect(can(manager, "settings:write")).toBe(true);
    expect(can(manager, "payments:refund")).toBe(true);
    expect(can(manager, "payments:write-off")).toBe(true);
    expect(can(manager, "payments:edit")).toBe(false);
  });

  it("lets a manager manage staff records but not access control", () => {
    const manager = { role: "manager", permissionsJson: {} } as SessionUser;
    expect(can(manager, "staff:read")).toBe(true);
    expect(can(manager, "staff:write")).toBe(true);
    expect(can(manager, "staff:access")).toBe(false);
  });

  it("gives managers feedback access and keeps front desk out", () => {
    const manager = { role: "manager", permissionsJson: {} } as SessionUser;
    const trainer = { role: "trainer", permissionsJson: {} } as SessionUser;
    const desk = { role: "front_desk", permissionsJson: {} } as SessionUser;
    expect(can(manager, "feedback:read")).toBe(true);
    expect(can(manager, "feedback:write")).toBe(true);
    expect(can(trainer, "feedback:read")).toBe(true);
    expect(can(desk, "feedback:read")).toBe(false);
    expect(can(desk, "feedback:write")).toBe(false);
  });

  it("scopes trainers to member reads", () => {
    const trainer = { role: "trainer", permissionsJson: {} } as SessionUser;
    expect(can(trainer, "members:read")).toBe(true);
    expect(can(trainer, "billing:read")).toBe(false);
  });

  it("returns role defaults plus additive overrides", () => {
    const desk = {
      role: "front_desk",
      permissionsJson: { "attendance:write": true, "staff:access": true }
    } as SessionUser;
    expect(effectivePermissions(desk)).toContain("members:*");
    expect(effectivePermissions(desk)).toContain("attendance:write");
  });

  it("maps the all override to the wildcard", () => {
    const manager = { role: "manager", permissionsJson: { all: true } } as SessionUser;
    expect(effectivePermissions(manager)).toContain("*");
    expect(can(manager, "staff:access")).toBe(true);
  });

  it("lets managers read branches but not write them", () => {
    const manager = { role: "manager", permissionsJson: {} } as SessionUser;
    const desk = { role: "front_desk", permissionsJson: {} } as SessionUser;
    expect(can(manager, "branches:read")).toBe(true);
    expect(can(manager, "branches:write")).toBe(false);
    expect(can(desk, "branches:read")).toBe(false);
  });

  it("gives managers store, biometrics and sms access and keeps front desk out", () => {
    const manager = { role: "manager", permissionsJson: {} } as SessionUser;
    const desk = { role: "front_desk", permissionsJson: {} } as SessionUser;
    expect(can(manager, "store:read")).toBe(true);
    expect(can(manager, "store:write")).toBe(true);
    expect(can(manager, "biometrics:read")).toBe(true);
    expect(can(manager, "biometrics:write")).toBe(true);
    expect(can(manager, "sms:read")).toBe(true);
    expect(can(manager, "sms:write")).toBe(true);
    expect(can(desk, "store:read")).toBe(false);
    expect(can(desk, "biometrics:read")).toBe(false);
    expect(can(desk, "sms:read")).toBe(false);
  });
});
