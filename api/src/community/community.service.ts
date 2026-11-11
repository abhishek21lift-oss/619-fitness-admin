import { Injectable } from "@nestjs/common";
import type { SessionUser } from "../auth/auth.types.js";
import { resolveBranchId } from "../auth/branch-scope.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import { PrismaService } from "../db/prisma.service.js";
import { serializeCommunityPost } from "./community.serializers.js";
import type { CommunityPostModerateInput, CommunityPostQuery } from "./community.schemas.js";

const postInclude = {
  client: { select: { code: true, firstName: true, lastName: true, phone: true } },
  moderator: { select: { name: true } }
} as const;

function notFound(): ApiError {
  return new ApiError(404, "NOT_FOUND", "Community post not found.");
}

@Injectable()
export class CommunityService {
  constructor(private readonly prisma: PrismaService) {}

  async listPosts(user: SessionUser, query: CommunityPostQuery) {
    const branchId = resolveBranchId(user);
    const rows = await this.prisma.communityPost.findMany({
      where: {
        branchId,
        ...(query.status === "all" ? {} : { status: query.status })
      },
      include: postInclude,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 200
    });
    return { rows: rows.map(serializeCommunityPost) };
  }

  async moderatePost(user: SessionUser, id: number, input: CommunityPostModerateInput) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.communityPost.findFirst({
      where: { id, branchId },
      include: postInclude
    });
    if (!existing) throw notFound();

    return this.prisma.$transaction(async (tx) => {
      const row = await tx.communityPost.update({
        where: { id: existing.id },
        data: { status: input.status, moderatedBy: user.id },
        include: postInclude
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "community.post.moderate",
        entity: "community_post",
        entityId: row.id,
        details: { status: input.status }
      });
      return serializeCommunityPost(row);
    });
  }
}
