import { Injectable } from "@nestjs/common";
import type { SessionUser } from "../auth/auth.types.js";
import { resolveBranchId } from "../auth/branch-scope.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import { dateOnly, isoDate } from "../common/dates.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { serializeChallenge, serializeChallengeTeam, serializeCommunityPost } from "./community.serializers.js";
import type {
  ChallengeCreateInput,
  ChallengeTeamCreateInput,
  ChallengeUpdateInput,
  CommunityPostModerateInput,
  CommunityPostQuery
} from "./community.schemas.js";

const postInclude = {
  client: { select: { code: true, firstName: true, lastName: true, phone: true } },
  moderator: { select: { name: true } }
} as const;

const challengeInclude = {
  teams: {
    include: { _count: { select: { members: true } } },
    orderBy: [{ name: "asc" as const }, { id: "asc" as const }]
  }
} satisfies Prisma.ChallengeInclude;

function notFound(): ApiError {
  return new ApiError(404, "NOT_FOUND", "Community post not found.");
}

function challengeNotFound(): ApiError {
  return new ApiError(404, "NOT_FOUND", "Challenge not found.");
}

function nullableText(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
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

  async listChallenges(user: SessionUser) {
    const branchId = resolveBranchId(user);
    const rows = await this.prisma.challenge.findMany({
      where: { branchId },
      include: challengeInclude,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }]
    });
    return { rows: rows.map(serializeChallenge) };
  }

  async createChallenge(user: SessionUser, input: ChallengeCreateInput) {
    const branchId = resolveBranchId(user);
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.challenge.create({
        data: {
          branchId,
          title: input.title,
          description: nullableText(input.description),
          startDate: dateOnly(input.startDate),
          endDate: dateOnly(input.endDate),
          rules: nullableText(input.rules),
          status: input.status ?? "draft"
        },
        include: challengeInclude
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "community.challenge.create",
        entity: "challenge",
        entityId: row.id,
        details: { title: row.title, startDate: input.startDate, endDate: input.endDate }
      });
      return serializeChallenge(row);
    });
  }

  async updateChallenge(user: SessionUser, id: number, input: ChallengeUpdateInput) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.challenge.findFirst({
      where: { id, branchId },
      select: { id: true, startDate: true, endDate: true }
    });
    if (!existing) throw challengeNotFound();

    const startDate = input.startDate ?? (existing.startDate ? isoDate(existing.startDate) : null);
    const endDate = input.endDate ?? (existing.endDate ? isoDate(existing.endDate) : null);
    if (startDate && endDate && endDate < startDate) {
      throw new ApiError(400, "VALIDATION_FAILED", "Validation failed", {
        endDate: "End date cannot be before start date"
      });
    }

    const data: Prisma.ChallengeUncheckedUpdateInput = {};
    if (input.title !== undefined) data.title = input.title;
    if (input.description !== undefined) data.description = nullableText(input.description);
    if (input.startDate !== undefined) data.startDate = dateOnly(input.startDate);
    if (input.endDate !== undefined) data.endDate = dateOnly(input.endDate);
    if (input.rules !== undefined) data.rules = nullableText(input.rules);
    if (input.status !== undefined) data.status = input.status;

    return this.prisma.$transaction(async (tx) => {
      const row = await tx.challenge.update({ where: { id: existing.id }, data, include: challengeInclude });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "community.challenge.update",
        entity: "challenge",
        entityId: row.id,
        details: { title: row.title, status: row.status }
      });
      return serializeChallenge(row);
    });
  }

  async removeChallenge(user: SessionUser, id: number) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.challenge.findFirst({
      where: { id, branchId },
      select: { id: true, title: true }
    });
    if (!existing) throw challengeNotFound();
    await this.prisma.$transaction(async (tx) => {
      await tx.challenge.delete({ where: { id: existing.id } });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "community.challenge.delete",
        entity: "challenge",
        entityId: existing.id,
        details: { title: existing.title }
      });
    });
    return { deleted: true };
  }

  private async challengeOrThrow(user: SessionUser, challengeId: number) {
    const branchId = resolveBranchId(user);
    const challenge = await this.prisma.challenge.findFirst({
      where: { id: challengeId, branchId },
      select: { id: true, branchId: true }
    });
    if (!challenge) throw challengeNotFound();
    return challenge;
  }

  async listTeams(user: SessionUser, challengeId: number) {
    const challenge = await this.challengeOrThrow(user, challengeId);
    const rows = await this.prisma.challengeTeam.findMany({
      where: { challengeId: challenge.id },
      include: { _count: { select: { members: true } } },
      orderBy: [{ name: "asc" }, { id: "asc" }]
    });
    return { rows: rows.map(serializeChallengeTeam) };
  }

  async createTeam(user: SessionUser, challengeId: number, input: ChallengeTeamCreateInput) {
    const challenge = await this.challengeOrThrow(user, challengeId);
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.challengeTeam.create({
        data: { challengeId: challenge.id, name: input.name },
        include: { _count: { select: { members: true } } }
      });
      await writeAudit(tx, {
        branchId: challenge.branchId,
        userId: user.id,
        action: "community.team.create",
        entity: "challenge_team",
        entityId: row.id,
        details: { challengeId: challenge.id, name: row.name }
      });
      return serializeChallengeTeam(row);
    });
  }

  async removeTeam(user: SessionUser, challengeId: number, teamId: number) {
    const branchId = resolveBranchId(user);
    const team = await this.prisma.challengeTeam.findFirst({
      where: { id: teamId, challengeId, challenge: { branchId } },
      select: { id: true, name: true, challenge: { select: { branchId: true } } }
    });
    if (!team) throw new ApiError(404, "NOT_FOUND", "Team not found.");
    await this.prisma.$transaction(async (tx) => {
      await tx.challengeTeam.delete({ where: { id: team.id } });
      await writeAudit(tx, {
        branchId: team.challenge.branchId,
        userId: user.id,
        action: "community.team.delete",
        entity: "challenge_team",
        entityId: team.id,
        details: { challengeId, name: team.name }
      });
    });
    return { deleted: true };
  }
}
