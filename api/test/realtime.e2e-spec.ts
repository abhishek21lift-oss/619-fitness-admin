import type { AddressInfo } from "node:net";
import request from "supertest";
import { io, type Socket } from "socket.io-client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, dateOnly, todayISO } from "../src/common/dates.js";
import { RealtimeGateway } from "../src/realtime/realtime.gateway.js";
import { createUser } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

function waitFor<T>(socket: Socket, event: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for ${event}`)), 5000);
    socket.once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

describe("realtime", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let branchId: number;
  let clientId: number;
  let noPlanClientId: number;
  let port: number;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    ctx = await createTestApp();
    await ctx.app.listen(0);
    port = (ctx.app.getHttpServer().address() as AddressInfo).port;
  });
  afterAll(async () => ctx.close());
  afterEach(() => {
    for (const socket of sockets) socket.disconnect();
    sockets.length = 0;
    vi.restoreAllMocks();
  });
  beforeEach(async () => {
    await resetDb(ctx.prisma);
    const branch = await ctx.prisma.branch.create({
      data: { name: "Branch A", code: "BRANCH-A" }
    });
    branchId = branch.id;
    const user = await createUser(ctx.prisma, {
      branchId,
      role: "owner",
      email: "owner@example.com"
    });
    const plan = await ctx.prisma.membershipPlan.create({
      data: { branchId, name: "Monthly" }
    });
    const client = await ctx.prisma.client.create({
      data: { branchId, code: "C-1", firstName: "Aarav", phone: "9876543210" }
    });
    clientId = client.id;
    await ctx.prisma.subscription.create({
      data: {
        branchId,
        code: "SUB-1",
        clientId,
        planId: plan.id,
        startDate: dateOnly(addDays(todayISO(), -1)),
        endDate: dateOnly(addDays(todayISO(), 30)),
        status: "active",
        createdBy: user.id
      }
    });
    const noPlan = await ctx.prisma.client.create({
      data: { branchId, code: "C-2", firstName: "Bela", phone: "9876543211" }
    });
    noPlanClientId = noPlan.id;
  });

  async function login() {
    const agent = request.agent(ctx.app.getHttpServer());
    const me = await agent.get("/api/v1/auth/me").expect(200);
    const login = await agent
      .post("/api/v1/auth/login")
      .set("x-csrf-token", me.body.csrfToken)
      .send({ email: "owner@example.com", password: "admin123" })
      .expect(200);
    const setCookie = login.headers["set-cookie"] as unknown as string[] | string;
    const cookies = Array.isArray(setCookie) ? setCookie : [setCookie];
    const cookie = cookies
      .find((row) => row.startsWith("ydl_session="))!
      .split(";")[0];
    return { agent, csrfToken: login.body.csrfToken as string, cookie };
  }

  it("pushes a check-in to the branch room after commit", async () => {
    const { agent, csrfToken, cookie } = await login();
    const socket = io(`http://127.0.0.1:${port}/realtime`, {
      transports: ["websocket"],
      reconnection: false,
      extraHeaders: { cookie }
    });
    sockets.push(socket);
    await expect(waitFor(socket, "ready")).resolves.toEqual({ branches: [branchId] });

    const event = waitFor<{
      type: string;
      branchId: number;
      data: { attendanceId: number; clientId: number };
    }>(socket, "event");
    const res = await agent
      .post("/api/v1/attendance/check-in")
      .set("x-csrf-token", csrfToken)
      .send({ clientId })
      .expect(201);
    await expect(event).resolves.toMatchObject({
      type: "attendance.checkin",
      branchId,
      data: { attendanceId: res.body.attendance.id, clientId }
    });
  });

  it("disconnects a socket without a session cookie", async () => {
    const socket = io(`http://127.0.0.1:${port}/realtime`, {
      transports: ["websocket"],
      reconnection: false
    });
    sockets.push(socket);
    const reason = await new Promise<string>((resolve) => {
      socket.on("disconnect", (value) => resolve(value));
    });
    expect(reason).toBe("io server disconnect");
  });

  it("does not emit when a check-in rolls back", async () => {
    const { agent, csrfToken } = await login();
    const realtime = ctx.app.get(RealtimeGateway);
    const emit = vi.spyOn(realtime, "emitToBranch");
    await agent
      .post("/api/v1/attendance/check-in")
      .set("x-csrf-token", csrfToken)
      .send({ clientId: noPlanClientId })
      .expect(400);
    expect(emit).not.toHaveBeenCalledWith(
      branchId,
      "attendance.checkin",
      expect.anything()
    );
  });
});
