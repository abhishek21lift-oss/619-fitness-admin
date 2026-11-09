import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { INestApplication } from "@nestjs/common";
import { addDays, todayISO } from "../src/common/dates.js";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("enquiries", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchA: { id: number };
  let branchB: { id: number };
  let trainerA: { id: number };
  let deskAgent: Agent;
  let deskCsrf: string;
  let ownerBAgent: Agent;
  let ownerBCsrf: string;
  let plan: { id: number };

  const today = todayISO();

  beforeAll(async () => {
    ctx = await createTestApp();
    app = ctx.app;
  });

  afterAll(async () => ctx.close());

  beforeEach(async () => {
    await resetDb(ctx.prisma);
    branchA = await ctx.prisma.branch.create({ data: { name: "Branch A", code: "BRANCH-A" } });
    branchB = await ctx.prisma.branch.create({ data: { name: "Branch B", code: "BRANCH-B" } });
    await createUser(ctx.prisma, { branchId: branchA.id, role: "owner", email: "owner@example.com" });
    await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "front_desk",
      email: "desk@example.com",
      name: "Desk Staff"
    });
    await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "manager",
      email: "manager@example.com",
      name: "Manager"
    });
    trainerA = await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "trainer",
      email: "trainer@example.com",
      name: "Trainer A"
    });
    await createUser(ctx.prisma, {
      branchId: branchB.id,
      role: "owner",
      email: "owner-b@example.com",
      name: "Owner B"
    });
    await ctx.prisma.service.create({
      data: { branchId: branchA.id, name: "Personal Training" }
    });
    await ctx.prisma.service.create({
      data: { branchId: null, name: "Global Service" }
    });
    plan = await ctx.prisma.membershipPlan.create({
      data: {
        branchId: branchA.id,
        name: "Gold",
        tenureValue: 1,
        tenureUnit: "months",
        pricePaise: 200000,
        discountPricePaise: 200000,
        totalPricePaise: 200000
      }
    });

    ({ agent: deskAgent, csrfToken: deskCsrf } = await loginAgent(app, "desk@example.com"));
    ({ agent: ownerBAgent, csrfToken: ownerBCsrf } = await loginAgent(app, "owner-b@example.com"));
  });

  function createEnquiry(body: Record<string, unknown> = {}) {
    return deskAgent
      .post("/api/v1/enquiries")
      .set("x-csrf-token", deskCsrf)
      .send({ firstName: "Asha", phone: "9000000001", ...body });
  }

  function sell(body: Record<string, unknown> = {}) {
    return deskAgent
      .post("/api/v1/subscriptions")
      .set("x-csrf-token", deskCsrf)
      .send({
        planId: plan.id,
        startDate: today,
        sellingPricePaise: 200000,
        paymentMode: "Cash",
        ...body
      });
  }

  async function enquiryWithFollowup(body: Record<string, unknown> = {}) {
    const res = await createEnquiry(body).expect(201);
    return res.body as {
      client: { id: number; code: string; first_name: string };
      enquiry: { id: number; code: string; client_id: number };
      followup: { id: number; status: string; due_date: string };
    };
  }

  it("creates an enquiry, reuses a client by phone, and marks the follow-up tapped", async () => {
    const first = await createEnquiry({
      sourcePromo: "Walk In",
      interestedServiceIds: [(await ctx.prisma.service.findFirstOrThrow()).id],
      expectedValuePaise: 250000,
      notes: "Initial notes",
      followUp: { response: "Follow up Again", convertibility: "Warm", dueDate: today }
    }).expect(201);

    expect(first.body.enquiry.code).toMatch(/^ENQ-\d{9}$/);
    expect(first.body.client.code).toMatch(/^YDL-\d{9}$/);
    expect(first.body.client.status).toBe("enquiry");
    expect(first.body.enquiry.stage).toBe("tapped");
    expect(first.body.enquiry.status).toBe("open");
    expect(first.body.enquiry.date).toBe(today);
    expect(first.body.enquiry.interested_services).toEqual([expect.any(Number)]);
    expect(first.body.enquiry.expected_value_paise).toBe(250000);
    expect(first.body.enquiry.client_code).toBe(first.body.client.code);
    expect(first.body.enquiry.first_name).toBe("Asha");
    expect(first.body.enquiry.phone).toBe("9000000001");
    expect(first.body.enquiry.handled_by_name).toBe("Desk Staff");
    expect(first.body.enquiry.next_followup).toBe(today);
    expect(first.body.enquiry.next_assignee).toBe("Desk Staff");
    expect(first.body.followup.status).toBe("open");
    expect(first.body.followup.type).toBe("Enquiry");
    expect(first.body.followup.response).toBe("Follow up Again");
    expect(first.body.followup.convertibility).toBe("Warm");
    expect(first.body.followup.contact_type).toBe("Phone");
    expect(first.body.followup.assigned_name).toBe("Desk Staff");
    expect(first.body.followup.client_code).toBe(first.body.client.code);

    const second = await createEnquiry({
      firstName: "Different",
      phone: "90000 00001",
      followUp: { dueDate: addDays(today, 1) }
    }).expect(201);
    expect(second.body.enquiry.client_id).toBe(first.body.enquiry.client_id);
    expect(second.body.client.first_name).toBe("Asha");
    expect(await ctx.prisma.client.count({ where: { branchId: branchA.id } })).toBe(1);

    const audit = await ctx.prisma.auditLog.findFirst({
      where: { action: "enquiry.create", entityId: first.body.enquiry.id }
    });
    expect(audit?.detailsJson).toMatchObject({ code: first.body.enquiry.code });
  });

  it("returns lookups and rejects invalid staff ids and unknown fields", async () => {
    const lookups = await deskAgent.get("/api/v1/enquiries/lookups").expect(200);
    expect(lookups.body.sources).toContain("Walk In");
    expect(lookups.body.employment).toContain("Unknown");
    expect(lookups.body.trainers).toEqual([
      expect.objectContaining({ id: trainerA.id, name: "Trainer A" })
    ]);
    expect(lookups.body.staff.map((row: { id: number }) => row.id)).toContain(trainerA.id);
    expect(lookups.body.services.length).toBe(2);

    const invalid = await createEnquiry({ handledBy: 999999 }).expect(400);
    expect(invalid.body.error.code).toBe("VALIDATION_FAILED");
    expect(invalid.body.error.fields.handledBy).toBeTruthy();

    const inactiveTrainer = await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "trainer",
      email: "inactive@example.com"
    });
    await ctx.prisma.user.update({
      where: { id: inactiveTrainer.id },
      data: { isActive: false }
    });
    const inactive = await createEnquiry({ assignedTrainerId: inactiveTrainer.id }).expect(400);
    expect(inactive.body.error.fields.assignedTrainerId).toBeTruthy();

    const unknown = await createEnquiry({ branchId: branchB.id }).expect(400);
    expect(unknown.body.error.code).toBe("VALIDATION_FAILED");

    const trainerLogin = await loginAgent(app, "trainer@example.com");
    const denied = await trainerLogin.agent
      .post("/api/v1/enquiries")
      .set("x-csrf-token", trainerLogin.csrfToken)
      .send({ firstName: "No", phone: "9000000002" })
      .expect(403);
    expect(denied.body.error.code).toBe("PERMISSION_DENIED");
  });

  it("lists enquiries with status, search and pagination", async () => {
    await createEnquiry({ firstName: "Asha", phone: "9000000001" }).expect(201);
    const bob = await createEnquiry({ firstName: "Bob", phone: "9000000002" }).expect(201);
    await createEnquiry({ firstName: "Cara", phone: "9000000003" }).expect(201);
    await deskAgent
      .post(`/api/v1/enquiries/${bob.body.enquiry.id}/lost`)
      .set("x-csrf-token", deskCsrf)
      .send({})
      .expect(201);

    const all = await deskAgent.get("/api/v1/enquiries?limit=2").expect(200);
    expect(all.body.total).toBe(3);
    expect(all.body.page).toBe(1);
    expect(all.body.rows).toHaveLength(2);
    expect(all.body.rows[0].first_name).toBe("Cara");

    const page2 = await deskAgent.get("/api/v1/enquiries?limit=2&page=2").expect(200);
    expect(page2.body.rows).toHaveLength(1);

    const lost = await deskAgent.get("/api/v1/enquiries?status=lost").expect(200);
    expect(lost.body.rows.map((row: { first_name: string }) => row.first_name)).toEqual(["Bob"]);

    const search = await deskAgent.get("/api/v1/enquiries?q=9000000003").expect(200);
    expect(search.body.rows.map((row: { first_name: string }) => row.first_name)).toEqual([
      "Cara"
    ]);

    const byCode = await deskAgent
      .get(`/api/v1/enquiries?q=${bob.body.enquiry.code}`)
      .expect(200);
    expect(byCode.body.rows).toHaveLength(1);
  });

  it("filters follow-up tabs, counts them branch-wide, and keeps due ordering", async () => {
    const { client, enquiry } = await enquiryWithFollowup({ followUp: { dueDate: today } });
    const other = await ctx.prisma.client.create({
      data: { branchId: branchA.id, code: "YDL-100000099", firstName: "Other", phone: "9111111111" }
    });
    const base = { branchId: branchA.id, clientId: client.id, type: "Enquiry" };
    await ctx.prisma.followup.create({
      data: { ...base, dueDate: new Date(`${addDays(today, -1)}T00:00:00.000Z`), assignedTo: trainerA.id }
    });
    await ctx.prisma.followup.create({
      data: {
        ...base,
        clientId: other.id,
        dueDate: new Date(`${addDays(today, 1)}T00:00:00.000Z`),
        expectedDate: new Date(`${addDays(today, 1)}T00:00:00.000Z`)
      }
    });
    await ctx.prisma.followup.create({
      data: {
        ...base,
        dueDate: new Date(`${addDays(today, -2)}T00:00:00.000Z`),
        status: "done"
      }
    });
    await ctx.prisma.followup.create({
      data: {
        ...base,
        dueDate: new Date(`${addDays(today, -3)}T00:00:00.000Z`),
        status: "closed"
      }
    });

    const open = await deskAgent.get("/api/v1/followups?tab=open").expect(200);
    expect(open.body.tab).toBe("open");
    expect(open.body.rows).toHaveLength(3);
    expect(open.body.rows[0].due_date).toBe(addDays(today, -1));
    expect(open.body.counts).toMatchObject({
      open: 3,
      due: 2,
      missed: 1,
      done: 1,
      closed: 1,
      expected: 1
    });

    const due = await deskAgent.get("/api/v1/followups?tab=due").expect(200);
    expect(due.body.rows.map((row: { due_date: string }) => row.due_date)).toEqual([
      addDays(today, -1),
      today
    ]);

    const missed = await deskAgent.get("/api/v1/followups?tab=missed").expect(200);
    expect(missed.body.rows).toHaveLength(1);

    const expected = await deskAgent.get("/api/v1/followups?tab=expected").expect(200);
    expect(expected.body.rows).toHaveLength(1);
    expect(expected.body.rows[0].client_id).toBe(other.id);

    const done = await deskAgent.get("/api/v1/followups?tab=done").expect(200);
    expect(done.body.rows).toHaveLength(1);
    const closed = await deskAgent.get("/api/v1/followups?tab=closed").expect(200);
    expect(closed.body.rows).toHaveLength(1);

    const staff = await deskAgent
      .get(`/api/v1/followups?tab=open&staffId=${trainerA.id}`)
      .expect(200);
    expect(staff.body.rows).toHaveLength(1);
    expect(staff.body.counts.open).toBe(3);

    const range = await deskAgent
      .get(`/api/v1/followups?tab=open&from=${addDays(today, -1)}&to=${today}`)
      .expect(200);
    expect(range.body.rows).toHaveLength(2);

    const search = await deskAgent.get("/api/v1/followups?tab=open&q=Other").expect(200);
    expect(search.body.rows).toHaveLength(1);

    const first = await ctx.prisma.followup.findFirstOrThrow({
      where: { enquiryId: enquiry.id }
    });
    expect(first.response).toBe("Follow up Again");
  });

  it("completes a follow-up as done or closed and reschedules it back to open", async () => {
    const { followup } = await enquiryWithFollowup();
    expect(followup.status).toBe("open");

    const done = await deskAgent
      .post(`/api/v1/followups/${followup.id}/complete`)
      .set("x-csrf-token", deskCsrf)
      .send({ outcome: "done", response: "Busy", notes: "Call later" })
      .expect(201);
    expect(done.body.followup.status).toBe("done");
    expect(done.body.followup.response).toBe("Busy");
    expect(done.body.followup.notes).toBe("Call later");
    expect(done.body.followup.completed_at).toBeTruthy();

    const closed = await deskAgent
      .post(`/api/v1/followups/${followup.id}/complete`)
      .set("x-csrf-token", deskCsrf)
      .send({ outcome: "closed" })
      .expect(201);
    expect(closed.body.followup.status).toBe("closed");
    expect(closed.body.followup.response).toBe("Busy");

    const reschedule = await deskAgent
      .post(`/api/v1/followups/${followup.id}/reschedule`)
      .set("x-csrf-token", deskCsrf)
      .send({ dueDate: addDays(today, 2) })
      .expect(201);
    expect(reschedule.body.followup.status).toBe("open");
    expect(reschedule.body.followup.due_date).toBe(addDays(today, 2));
    expect(reschedule.body.followup.completed_at).toBeNull();

    const defaultDate = await deskAgent
      .post(`/api/v1/followups/${followup.id}/reschedule`)
      .set("x-csrf-token", deskCsrf)
      .send({})
      .expect(201);
    expect(defaultDate.body.followup.due_date).toBe(addDays(today, 1));

    expect(
      await ctx.prisma.auditLog.count({
        where: { action: { in: ["followup.complete", "followup.reschedule"] } }
      })
    ).toBe(4);

    const second = await enquiryWithFollowup({ phone: "9000000002" });
    await deskAgent
      .post(`/api/v1/followups/${second.followup.id}/complete`)
      .set("x-csrf-token", deskCsrf)
      .send({ outcome: "closed", response: "Joined", notes: "Signed up" })
      .expect(201);
    const source = await ctx.prisma.followup.findUniqueOrThrow({
      where: { id: second.followup.id }
    });
    expect(source.status).toBe("closed");
    const linked = await ctx.prisma.enquiry.findUniqueOrThrow({
      where: { id: second.enquiry.id }
    });
    expect(linked.status).toBe("open");
  });

  it("moves only open follow-ups to an active assignee", async () => {
    const first = await enquiryWithFollowup({ phone: "9000000001" });
    const second = await enquiryWithFollowup({ phone: "9000000002" });
    await deskAgent
      .post(`/api/v1/followups/${second.followup.id}/complete`)
      .set("x-csrf-token", deskCsrf)
      .send({ outcome: "done" })
      .expect(201);

    const moved = await deskAgent
      .post("/api/v1/followups/transfer")
      .set("x-csrf-token", deskCsrf)
      .send({ ids: [first.followup.id, second.followup.id], assignedTo: trainerA.id })
      .expect(201);
    expect(moved.body.moved).toBe(1);
    expect(
      (await ctx.prisma.followup.findUniqueOrThrow({ where: { id: first.followup.id } }))
        .assignedTo
    ).toBe(trainerA.id);
    expect(
      (await ctx.prisma.followup.findUniqueOrThrow({ where: { id: second.followup.id } }))
        .assignedTo
    ).not.toBe(trainerA.id);

    const empty = await deskAgent
      .post("/api/v1/followups/transfer")
      .set("x-csrf-token", deskCsrf)
      .send({ ids: [], assignedTo: trainerA.id })
      .expect(400);
    expect(empty.body.error.code).toBe("VALIDATION_FAILED");

    const invalid = await deskAgent
      .post("/api/v1/followups/transfer")
      .set("x-csrf-token", deskCsrf)
      .send({ ids: [first.followup.id], assignedTo: 999999 })
      .expect(400);
    expect(invalid.body.error.fields.assignedTo).toBeTruthy();

    const audit = await ctx.prisma.auditLog.findFirstOrThrow({
      where: { action: "followup.transfer" }
    });
    expect(audit.detailsJson).toMatchObject({ to: trainerA.id, moved: 1 });
  });

  it("adds and taps follow-ups, including standalone client lookups", async () => {
    const { client, enquiry } = await enquiryWithFollowup();

    const linked = await deskAgent
      .post(`/api/v1/enquiries/${enquiry.id}/followups`)
      .set("x-csrf-token", deskCsrf)
      .send({ dueDate: addDays(today, 1), assignedTo: trainerA.id })
      .expect(201);
    expect(linked.body.followup.enquiry_id).toBe(enquiry.id);
    expect(linked.body.followup.assigned_name).toBe("Trainer A");

    const byId = await deskAgent
      .post("/api/v1/followups")
      .set("x-csrf-token", deskCsrf)
      .send({ clientId: client.id, dueDate: today, type: "Courtesy Call" })
      .expect(201);
    expect(byId.body.followup.client_id).toBe(client.id);
    expect(byId.body.followup.client_code).toBe(client.code);

    const byCode = await deskAgent
      .post("/api/v1/followups")
      .set("x-csrf-token", deskCsrf)
      .send({ clientCode: ` ${client.code} `, dueDate: today })
      .expect(201);
    expect(byCode.body.followup.client_id).toBe(client.id);

    const missing = await deskAgent
      .post("/api/v1/followups")
      .set("x-csrf-token", deskCsrf)
      .send({ clientCode: "YDL-999999999", dueDate: today })
      .expect(404);
    expect(missing.body.error.code).toBe("NOT_FOUND");

    const tap = await deskAgent
      .post(`/api/v1/followups/${linked.body.followup.id}/tap`)
      .set("x-csrf-token", deskCsrf)
      .expect(201);
    expect(tap.body.followup.id).toBe(linked.body.followup.id);
    expect(
      (await ctx.prisma.enquiry.findUniqueOrThrow({ where: { id: enquiry.id } })).stage
    ).toBe("tapped");

    expect(
      await ctx.prisma.auditLog.count({
        where: { action: { in: ["followup.create", "followup.tap"] } }
      })
    ).toBe(3);
  });

  it("closes open follow-ups when an enquiry is lost or deleted", async () => {
    const lost = await enquiryWithFollowup({ phone: "9000000001", notes: "Keep this" });
    const deleted = await enquiryWithFollowup({
      firstName: "Bob",
      phone: "9000000002",
      notes: "Delete me"
    });

    const lostRes = await deskAgent
      .post(`/api/v1/enquiries/${lost.enquiry.id}/lost`)
      .set("x-csrf-token", deskCsrf)
      .send({})
      .expect(201);
    expect(lostRes.body.enquiry.status).toBe("lost");
    expect(lostRes.body.enquiry.notes).toBe("Keep this");
    expect(
      await ctx.prisma.followup.count({
        where: { enquiryId: lost.enquiry.id, status: "open" }
      })
    ).toBe(0);

    const withReason = await enquiryWithFollowup({ firstName: "Cara", phone: "9000000003" });
    const reasonRes = await deskAgent
      .post(`/api/v1/enquiries/${withReason.enquiry.id}/lost`)
      .set("x-csrf-token", deskCsrf)
      .send({ reason: "Chose another gym" })
      .expect(201);
    expect(reasonRes.body.enquiry.notes).toBe("Chose another gym");

    const deleteRes = await deskAgent
      .post(`/api/v1/enquiries/${deleted.enquiry.id}/delete`)
      .set("x-csrf-token", deskCsrf)
      .send({})
      .expect(201);
    expect(deleteRes.body.enquiry.status).toBe("deleted");
    expect(
      await ctx.prisma.followup.count({
        where: { enquiryId: deleted.enquiry.id, status: "open" }
      })
    ).toBe(0);

    expect(
      await ctx.prisma.auditLog.count({
        where: { action: { in: ["enquiry.lost", "enquiry.delete"] } }
      })
    ).toBe(3);

    const cross = await ownerBAgent
      .post(`/api/v1/enquiries/${lost.enquiry.id}/lost`)
      .set("x-csrf-token", ownerBCsrf)
      .send({})
      .expect(404);
    expect(cross.body.error.code).toBe("NOT_FOUND");

    const { followup } = await enquiryWithFollowup({ firstName: "Dan", phone: "9000000004" });
    await ownerBAgent
      .post(`/api/v1/followups/${followup.id}/complete`)
      .set("x-csrf-token", ownerBCsrf)
      .send({})
      .expect(404);
  });

  it("converts the enquiry in the sale transaction and keeps it open on failure", async () => {
    const { client, enquiry } = await enquiryWithFollowup();

    const sale = await sell({ clientId: client.id, enquiryId: enquiry.id }).expect(201);
    expect(sale.body.subscription.id).toBeTruthy();
    const converted = await ctx.prisma.enquiry.findUniqueOrThrow({
      where: { id: enquiry.id }
    });
    expect(converted).toMatchObject({ status: "converted", stage: "successful" });
    const audit = await ctx.prisma.auditLog.findFirstOrThrow({
      where: { action: "enquiry.convert", entityId: enquiry.id }
    });
    expect(audit.detailsJson).toMatchObject({
      subscriptionId: sale.body.subscription.id
    });

    const again = await enquiryWithFollowup({ phone: "9000000002" });
    const failed = await sell({
      clientId: again.client.id,
      enquiryId: again.enquiry.id,
      batchId: 999999
    }).expect(404);
    expect(failed.body.error.code).toBe("NOT_FOUND");
    expect(
      (await ctx.prisma.enquiry.findUniqueOrThrow({ where: { id: again.enquiry.id } })).status
    ).toBe("open");

    const closedEnquiry = await enquiryWithFollowup({ phone: "9000000003" });
    await deskAgent
      .post(`/api/v1/enquiries/${closedEnquiry.enquiry.id}/lost`)
      .set("x-csrf-token", deskCsrf)
      .send({})
      .expect(201);
    const closed = await sell({
      clientId: closedEnquiry.client.id,
      enquiryId: closedEnquiry.enquiry.id
    }).expect(400);
    expect(closed.body.error.code).toBe("ENQUIRY_CLOSED");

    const missing = await sell({ clientId: client.id, enquiryId: 999999 }).expect(404);
    expect(missing.body.error.code).toBe("NOT_FOUND");

    const otherClient = await ctx.prisma.client.create({
      data: {
        branchId: branchA.id,
        code: "YDL-100000077",
        firstName: "Mismatch",
        phone: "9222222222"
      }
    });
    const mismatch = await sell({
      clientId: otherClient.id,
      enquiryId: converted.id
    }).expect(404);
    expect(mismatch.body.error.code).toBe("NOT_FOUND");
  });
});
