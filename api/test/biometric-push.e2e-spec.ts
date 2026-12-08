import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { INestApplication } from "@nestjs/common";
import { addDays, dateOnly, todayISO } from "../src/common/dates.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

describe("biometric push", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchId: number;
  let clientId: number;
  let subscriptionId: number;

  beforeAll(async () => {
    ctx = await createTestApp();
    app = ctx.app;
  });

  afterAll(async () => ctx.close());

  beforeEach(async () => {
    await resetDb(ctx.prisma);
    const branch = await ctx.prisma.branch.create({
      data: { name: "Branch A", code: "BRANCH-A" }
    });
    branchId = branch.id;
    const plan = await ctx.prisma.membershipPlan.create({
      data: {
        branchId,
        name: "Gold",
        tenureValue: 1,
        tenureUnit: "months",
        pricePaise: 200000,
        discountPricePaise: 200000,
        totalPricePaise: 200000
      }
    });
    const client = await ctx.prisma.client.create({
      data: {
        branchId,
        code: "BIO-1",
        firstName: "Bio",
        lastName: "Member",
        phone: "9876500001"
      }
    });
    clientId = client.id;
    const today = todayISO();
    const subscription = await ctx.prisma.subscription.create({
      data: {
        branchId,
        code: "SUB-BIO-1",
        clientId,
        planId: plan.id,
        startDate: dateOnly(addDays(today, -1)),
        endDate: dateOnly(addDays(today, 30)),
        status: "active"
      }
    });
    subscriptionId = subscription.id;
    await ctx.prisma.biometricDevice.create({
      data: { branchId, name: "Gate", serialNumber: "TEST-SN", active: true }
    });
  });

  function post(body: string, serial = "TEST-SN") {
    return request(app.getHttpServer())
      .post(`/api/v1/iclock/cdata?SN=${serial}&table=ATTLOG`)
      .set("Content-Type", "text/plain")
      .send(body);
  }

  it("opens attendance for a check-in punch", async () => {
    const today = todayISO();
    const response = await post(`BIO-1\t${today} 09:00:00\t0\t1\t0`).expect(200);
    expect(response.text).toBe("OK");

    const rows = await ctx.prisma.attendance.findMany({ where: { clientId } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      branchId,
      subscriptionId,
      source: "biometric",
      createdBy: null,
      checkoutAt: null
    });
  });

  it("closes the open row for a check-out punch", async () => {
    const today = todayISO();
    await post(`BIO-1\t${today} 09:00:00\t0\t1\t0`).expect(200);
    await post(`BIO-1\t${today} 10:30:00\t1\t1\t0`).expect(200);

    const row = await ctx.prisma.attendance.findFirstOrThrow({ where: { clientId } });
    expect(row.checkoutAt).not.toBeNull();
  });

  it("does not create a second open row for a duplicate check-in", async () => {
    const today = todayISO();
    await post(`BIO-1\t${today} 09:00:00\t0\t1\t0`).expect(200);
    await post(`BIO-1\t${today} 09:05:00\t0\t1\t0`).expect(200);

    expect(
      await ctx.prisma.attendance.count({ where: { clientId, checkoutAt: null } })
    ).toBe(1);
  });

  it("ignores unknown serials and members without a subscription", async () => {
    const today = todayISO();
    await post(`BIO-1\t${today} 09:00:00\t0\t1\t0`, "UNKNOWN").expect(200);

    await ctx.prisma.subscription.updateMany({
      where: { clientId },
      data: { status: "expired" }
    });
    await post(`BIO-1\t${today} 09:00:00\t0\t1\t0`).expect(200);

    expect(await ctx.prisma.attendance.count()).toBe(0);
  });
});
