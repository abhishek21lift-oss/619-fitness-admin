import { Logger } from "@nestjs/common";
import {
  OnGatewayConnection,
  OnGatewayInit,
  WebSocketGateway,
  WebSocketServer
} from "@nestjs/websockets";
import type { Server, Socket } from "socket.io";
import { accessibleBranchIds } from "../auth/branch-scope.js";
import { AuthService } from "../auth/auth.service.js";
import { SESSION_COOKIE } from "../auth/auth.types.js";
import { loadEnv } from "../config/env.js";
import { PrismaService } from "../db/prisma.service.js";

export type RealtimeEventType =
  | "attendance.checkin"
  | "attendance.checkout"
  | "class.capacity"
  | "payment.received"
  | "task.created";

function sessionCookie(header: string | undefined): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === SESSION_COOKIE) return rest.join("=");
  }
  return undefined;
}

@WebSocketGateway({
  namespace: "/realtime",
  cors: { origin: loadEnv().REALTIME_ORIGIN, credentials: true }
})
export class RealtimeGateway implements OnGatewayConnection, OnGatewayInit {
  private readonly logger = new Logger(RealtimeGateway.name);
  @WebSocketServer() private server!: Server;

  constructor(
    private readonly auth: AuthService,
    private readonly prisma: PrismaService
  ) {}

  afterInit(server: Server) {
    this.server = server;
  }

  async handleConnection(client: Socket) {
    try {
      const loaded = await this.auth.loadSession(
        sessionCookie(client.handshake.headers.cookie)
      );
      if (!loaded?.user) {
        client.disconnect(true);
        return;
      }
      const user = loaded.user;
      const ids =
        user.role === "owner" || user.role === "admin"
          ? (await this.prisma.branch.findMany({ select: { id: true } })).map(
              (row) => row.id
            )
          : accessibleBranchIds(user);
      await Promise.all(ids.map((id) => client.join(`branch:${id}`)));
      await client.join(`user:${user.id}`);
      client.emit("ready", { branches: ids });
    } catch (error) {
      this.logger.error(
        "Realtime authentication failed",
        error instanceof Error ? error.stack : undefined
      );
      client.disconnect(true);
    }
  }

  emitToBranch(
    branchId: number,
    type: RealtimeEventType,
    data: Record<string, unknown>
  ) {
    if (!this.server) return;
    this.server.to(`branch:${branchId}`).emit("event", {
      type,
      branchId,
      at: new Date().toISOString(),
      data
    });
  }
}
