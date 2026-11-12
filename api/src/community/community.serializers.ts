import { isoDate } from "../common/dates.js";
import type { Challenge, ChallengeMember, ChallengeTeam, Client, CommunityPost, User } from "../generated/prisma/client.js";

type CommunityPostRow = CommunityPost & {
  client: Pick<Client, "code" | "firstName" | "lastName" | "phone"> | null;
  moderator: Pick<User, "name"> | null;
};

export function clientName(client: Pick<Client, "firstName" | "lastName">) {
  return [client.firstName, client.lastName].filter(Boolean).join(" ");
}

export function serializeCommunityPost(row: CommunityPostRow) {
  return {
    id: row.id,
    branch_id: row.branchId,
    client_id: row.clientId,
    client_name: row.client ? clientName(row.client) : null,
    client_code: row.client?.code ?? null,
    client_phone: row.client?.phone ?? null,
    body: row.body,
    image: row.image,
    status: row.status,
    moderated_by: row.moderatedBy,
    moderated_by_name: row.moderator?.name ?? null,
    created_at: row.createdAt.toISOString()
  };
}

type TeamWithCount = ChallengeTeam & { _count: { members: number } };
type ChallengeWithTeams = Challenge & { teams: TeamWithCount[] };

export function serializeChallengeTeam(row: TeamWithCount) {
  return {
    id: row.id,
    challenge_id: row.challengeId,
    name: row.name,
    member_count: row._count.members
  };
}

export function serializeChallenge(row: ChallengeWithTeams) {
  return {
    id: row.id,
    branch_id: row.branchId,
    title: row.title,
    description: row.description,
    start_date: row.startDate ? isoDate(row.startDate) : null,
    end_date: row.endDate ? isoDate(row.endDate) : null,
    rules: row.rules,
    status: row.status,
    created_at: row.createdAt.toISOString(),
    teams: row.teams.map(serializeChallengeTeam)
  };
}

type ChallengeMemberRow = ChallengeMember & {
  client: Pick<Client, "code" | "firstName" | "lastName" | "phone">;
};

export function serializeChallengeMember(row: ChallengeMemberRow) {
  return {
    id: row.id,
    team_id: row.teamId,
    client_id: row.clientId,
    client_code: row.client.code,
    client_name: clientName(row.client),
    phone: row.client.phone
  };
}
