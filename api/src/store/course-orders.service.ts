import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { kolkataDayEnd, kolkataDayStart } from "../common/dates.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import type { CourseOrderQuery } from "./course-orders.schemas.js";

@Injectable()
export class CourseOrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: SessionUser, query: CourseOrderQuery) {
    const branchId = resolveBranchId(user);
    const where: Prisma.ProgramMemberWhereInput = {
      program: { branchId },
      ...(query.from || query.to
        ? {
            joinedAt: {
              ...(query.from ? { gte: kolkataDayStart(query.from) } : {}),
              ...(query.to ? { lte: kolkataDayEnd(query.to) } : {})
            }
          }
        : {}),
      ...(query.q
        ? {
            OR: [
              { client: { is: { firstName: { contains: query.q, mode: "insensitive" as const } } } },
              { client: { is: { lastName: { contains: query.q, mode: "insensitive" as const } } } },
              { client: { is: { phone: { contains: query.q, mode: "insensitive" as const } } } },
              { program: { is: { name: { contains: query.q, mode: "insensitive" as const } } } }
            ]
          }
        : {})
    };
    const rows = await this.prisma.programMember.findMany({
      where,
      include: {
        program: {
          select: { name: true, startDate: true, endDate: true, pricePaise: true }
        },
        client: {
          select: { id: true, code: true, firstName: true, lastName: true, phone: true }
        }
      },
      orderBy: [{ joinedAt: "desc" }, { id: "desc" }],
      take: 1000
    });

    const serialized = rows.map((row) => {
      const clientName = [row.client.firstName, row.client.lastName].filter(Boolean).join(" ").trim();
      return {
        id: row.id,
        joined_at: row.joinedAt.toISOString(),
        program_name: row.program.name,
        start_date: row.program.startDate?.toISOString().slice(0, 10) ?? null,
        end_date: row.program.endDate?.toISOString().slice(0, 10) ?? null,
        price_paise: row.program.pricePaise,
        client_id: row.client.id,
        client_code: row.client.code,
        client_name: clientName || null,
        phone: row.client.phone,
        fee_status: row.program.pricePaise === 0 ? "free" : "not_collected"
      };
    });

    return {
      rows: serialized,
      summary: {
        count: serialized.length,
        value_paise: serialized.reduce((sum, row) => sum + row.price_paise, 0),
        free_count: serialized.filter((row) => row.price_paise === 0).length
      }
    };
  }
}
