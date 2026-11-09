import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("member records", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let uploadDir: string;
  let branchId: number;
  let trainerA: { id: number };
  let owner: Agent;
  let csrf: string;

  beforeAll(async () => {
    uploadDir = mkdtempSync(join(tmpdir(), "ydl-uploads-"));
    process.env.UPLOAD_DIR = uploadDir;
    ctx = await createTestApp();
    app = ctx.app;
  });

  afterAll(async () => {
    await ctx.close();
    rmSync(uploadDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await resetDb(ctx.prisma);
    const branch = await ctx.prisma.branch.create({ data: { name: "Branch A", code: "BRANCH-A" } });
    branchId = branch.id;
    await createUser(ctx.prisma, {
      branchId: branch.id,
      role: "owner",
      email: "owner@example.com"
    });
    trainerA = await createUser(ctx.prisma, {
      branchId: branch.id,
      role: "trainer",
      email: "trainer-a@example.com",
      name: "Trainer A"
    });
    ({ agent: owner, csrfToken: csrf } = await loginAgent(app, "owner@example.com"));
  });

  async function createMember(body: Record<string, unknown> = {}) {
    const res = await owner
      .post("/api/v1/members")
      .set("x-csrf-token", csrf)
      .send({ firstName: "Asha", phone: "9876543210", ...body })
      .expect(201);
    return res.body.member.id as number;
  }

  it("saves the fixed medical questions and clears omitted answers", async () => {
    const id = await createMember();

    const saved = await owner
      .put(`/api/v1/members/${id}/medical`)
      .set("x-csrf-token", csrf)
      .send({ answers: { heart: true, none: false }, notes: "Check BP weekly" })
      .expect(200);
    expect(saved.body.questions).toHaveLength(12);
    expect(saved.body.questions[0]).toEqual({ key: "heart", label: "Heart condition" });
    expect(saved.body.answers).toEqual({ heart: true, none: false });
    expect(saved.body.notes).toBe("Check BP weekly");

    const replaced = await owner
      .put(`/api/v1/members/${id}/medical`)
      .set("x-csrf-token", csrf)
      .send({ answers: { diabetes: true } })
      .expect(200);
    expect(replaced.body.answers).toEqual({ diabetes: true });
    expect(replaced.body.notes).toBeNull();

    const fetched = await owner.get(`/api/v1/members/${id}/medical`).expect(200);
    expect(fetched.body.answers).toEqual({ diabetes: true });
  });

  it("rejects unknown medical keys", async () => {
    const id = await createMember();
    const res = await owner
      .put(`/api/v1/members/${id}/medical`)
      .set("x-csrf-token", csrf)
      .send({ answers: { heart: true, bogus: true } })
      .expect(400);
    expect(res.body.error.code).toBe("VALIDATION_FAILED");
  });

  it("uploads a PDF and downloads it with the original name", async () => {
    const id = await createMember();
    const uploaded = await owner
      .post(`/api/v1/members/${id}/documents`)
      .set("x-csrf-token", csrf)
      .attach("file", Buffer.from("%PDF-1.4 test"), {
        filename: "scan.pdf",
        contentType: "application/pdf"
      })
      .expect(201);

    expect(uploaded.body.document.name).toBe("scan.pdf");
    expect(uploaded.body.document.storage_key).toMatch(/^members\/\d+\/[0-9a-f-]+\.pdf$/);
    expect(existsSync(join(uploadDir, uploaded.body.document.storage_key))).toBe(true);

    const download = await owner
      .get(`/api/v1/members/${id}/documents/${uploaded.body.document.id}/download`)
      .expect(200);
    expect(download.headers["content-disposition"]).toContain("scan.pdf");
    expect(download.body.toString()).toContain("%PDF-1.4 test");
  });

  it("rejects an unsupported upload type and an oversize file", async () => {
    const id = await createMember();

    const badType = await owner
      .post(`/api/v1/members/${id}/documents`)
      .set("x-csrf-token", csrf)
      .attach("file", Buffer.from("hello"), { filename: "note.txt", contentType: "text/plain" })
      .expect(400);
    expect(badType.body.error.code).toBe("HTTP_400");

    const oversize = await owner
      .post(`/api/v1/members/${id}/documents`)
      .set("x-csrf-token", csrf)
      .attach("file", Buffer.alloc(5 * 1024 * 1024 + 1), {
        filename: "huge.pdf",
        contentType: "application/pdf"
      })
      .expect(400);
    expect(oversize.body.error.message).toMatch(/5 MB/);
  });

  it("deletes a document and its file", async () => {
    const id = await createMember();
    const uploaded = await owner
      .post(`/api/v1/members/${id}/documents`)
      .set("x-csrf-token", csrf)
      .attach("file", Buffer.from("%PDF-1.4 test"), {
        filename: "scan.pdf",
        contentType: "application/pdf"
      })
      .expect(201);
    const file = join(uploadDir, uploaded.body.document.storage_key);

    await owner
      .delete(`/api/v1/members/${id}/documents/${uploaded.body.document.id}`)
      .set("x-csrf-token", csrf)
      .expect(204);

    expect(existsSync(file)).toBe(false);
    const list = await owner.get(`/api/v1/members/${id}/documents`).expect(200);
    expect(list.body.rows).toHaveLength(0);
    await owner
      .get(`/api/v1/members/${id}/documents/${uploaded.body.document.id}/download`)
      .expect(404);
  });

  it("does not let a trainer upload to an unassigned member", async () => {
    const id = await createMember({ assignedTrainerId: trainerA.id });
    const otherTrainer = await createUser(ctx.prisma, {
      branchId,
      role: "trainer",
      email: "trainer-b@example.com",
      name: "Trainer B",
      permissionsJson: { "members:write": true }
    });
    expect(otherTrainer.id).not.toBe(trainerA.id);
    const { agent: trainer, csrfToken } = await loginAgent(app, "trainer-b@example.com");

    await trainer
      .post(`/api/v1/members/${id}/documents`)
      .set("x-csrf-token", csrfToken)
      .attach("file", Buffer.from("%PDF-1.4 test"), {
        filename: "scan.pdf",
        contentType: "application/pdf"
      })
      .expect(404);
  });

  it("lists referred members with the referrer", async () => {
    const referrerId = await createMember({ firstName: "Referrer", phone: "9000000001" });
    await createMember({
      firstName: "Referred",
      phone: "9000000002",
      referralClientId: referrerId,
      referralName: "Walk-in friend"
    });
    await createMember({ firstName: "Unrelated", phone: "9000000003" });

    const res = await owner.get("/api/v1/members/referrals").expect(200);
    const rows = res.body.rows as Array<{ first_name: string; referrer: { code: string } | null }>;
    expect(rows.map((row) => row.first_name)).toEqual(["Referred"]);
    expect(rows[0].referrer?.code).toMatch(/^YDL-\d+$/);

    const filtered = await owner.get("/api/v1/members/referrals?q=Referred").expect(200);
    expect(filtered.body.rows).toHaveLength(1);
  });
});
