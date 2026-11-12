import { Injectable } from "@nestjs/common";
import type { SessionUser } from "../auth/auth.types.js";
import { resolveBranchId } from "../auth/branch-scope.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import { dateOnly, isoDate, kolkataDayEnd, kolkataDayStart } from "../common/dates.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import {
  serializeChallenge,
  serializeChallengeMember,
  serializeChallengeTeam,
  serializeCommunityPost
} from "./community.serializers.js";
import type {
  ChallengeCreateInput,
  ChallengeMemberCreateInput,
  ChallengeTeamCreateInput,
  ChallengeUpdateInput,
  CommunityPostModerateInput,
  CommunityPostQuery
} from "./community.schemas.js";

const postInclude = {
  client: { select: { code: true, firstName: true, lastName: true, phone: true } },
  moderator: { select: { name: true } }
} as const;

const memberInclude = {
  client: { select: { code: true, firstName: true, lastName: true, phone: true } }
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

  async listMembers(user: SessionUser, teamId: number) {
    const branchId = resolveBranchId(user);
    const team = await this.prisma.challengeTeam.findFirst({
      where: { id: teamId, challenge: { branchId } },
      select: { id: true }
    });
    if (!team) throw new ApiError(404, "NOT_FOUND", "Team not found.");
    const rows = await this.prisma.challengeMember.findMany({
      where: { teamId: team.id },
      include: memberInclude,
      orderBy: { id: "asc" }
    });
    return { rows: rows.map(serializeChallengeMember) };
  }

  async addMember(user: SessionUser, teamId: number, input: ChallengeMemberCreateInput) {
    const branchId = resolveBranchId(user);
    const team = await this.prisma.challengeTeam.findFirst({
      where: { id: teamId, challenge: { branchId } },
      select: { id: true, challengeId: true, challenge: { select: { branchId: true } } }
    });
    if (!team) throw new ApiError(404, "NOT_FOUND", "Team not found.");

    const client = await this.prisma.client.findFirst({
      where: { id: input.clientId, branchId },
      select: { id: true }
    });
    if (!client) {
      throw new ApiError(400, "VALIDATION_FAILED", "Validation failed", {
        clientId: "Choose a client in this branch"
      });
    }

    // shortcut: sequential dedupe can still race across teams; add a DB constraint when a migration is allowed.
    const existing = await this.prisma.challengeMember.findFirst({
      where: { clientId: input.clientId, team: { challengeId: team.challengeId } },
      select: { id: true }
    });
    if (existing) {
      throw new ApiError(409, "CLIENT_ALREADY_TEAMED", "This client is already on a team in this challenge.");
    }

    return this.prisma.$transaction(async (tx) => {
      const row = await tx.challengeMember.create({
        data: { teamId: team.id, clientId: input.clientId },
        include: memberInclude
      });
      await writeAudit(tx, {
        branchId: team.challenge.branchId,
        userId: user.id,
        action: "community.team.member.add",
        entity: "challenge_member",
        entityId: row.id,
        details: { teamId: team.id, clientId: input.clientId }
      });
      return serializeChallengeMember(row);
    });
  }

  async removeMember(user: SessionUser, teamId: number, clientId: number) {
    const branchId = resolveBranchId(user);
    const member = await this.prisma.challengeMember.findFirst({
      where: { teamId, clientId, team: { challenge: { branchId } } },
      select: { id: true, team: { select: { challenge: { select: { branchId: true } } } } }
    });
    if (!member) throw new ApiError(404, "NOT_FOUND", "Team member not found.");
    await this.prisma.$transaction(async (tx) => {
      await tx.challengeMember.delete({ where: { id: member.id } });
      await writeAudit(tx, {
        branchId: member.team.challenge.branchId,
        userId: user.id,
        action: "community.team.member.remove",
        entity: "challenge_member",
        entityId: member.id,
        details: { teamId, clientId }
      });
    });
    return { deleted: true };
  }

  async leaderboard(user: SessionUser, challengeId: number) {
    const branchId = resolveBranchId(user);
    const challenge = await this.prisma.challenge.findFirst({
      where: { id: challengeId, branchId },
      select: {
        id: true,
        startDate: true,
        endDate: true,
        teams: {
          select: {
            id: true,
            name: true,
            members: { select: { clientId: true } }
          },
          orderBy: [{ name: "asc" }, { id: "asc" }]
        }
      }
    });
    if (!challenge) throw challengeNotFound();

    const clientIds = challenge.teams.flatMap((team) => team.members.map((member) => member.clientId));
    const checkInsByClient = new Map<number, number>();
    if (clientIds.length > 0 && challenge.startDate && challenge.endDate) {
      const grouped = await this.prisma.attendance.groupBy({
        by: ["clientId"],
        where: {
          clientId: { in: clientIds },
          checkinAt: {
            gte: kolkataDayStart(isoDate(challenge.startDate)),
            lte: kolkataDayEnd(isoDate(challenge.endDate))
          }
        },
        _count: { _all: true }
      });
      for (const row of grouped) checkInsByClient.set(row.clientId, row._count._all);
    }

    const rows = challenge.teams
      .map((team) => ({
        team_id: team.id,
        team_name: team.name,
        member_count: team.members.length,
        check_ins: team.members.reduce(
          (sum, member) => sum + (checkInsByClient.get(member.clientId) ?? 0),
          0
        )
      }))
      .sort(
        (a, b) =>
          b.member_count - a.member_count ||
          b.check_ins - a.check_ins ||
          a.team_name.localeCompare(b.team_name)
      )
      .map((row, index) => ({ rank: index + 1, ...row }));

    return { rows };
  }
}
