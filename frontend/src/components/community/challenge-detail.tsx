"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiErrorText, apiGet, apiSend } from "@/lib/api";
import { formatDate } from "@/lib/format";
import type {
  ChallengeJson,
  ChallengeLeaderboardResponse,
  ChallengeTeamJson,
  Member,
  TeamMembersResponse
} from "@/lib/types";

function ChallengeLeaderboard({ challengeId }: { challengeId: number }) {
  const leaderboard = useQuery({
    queryKey: ["community", "challenges", challengeId, "leaderboard"],
    queryFn: () =>
      apiGet<ChallengeLeaderboardResponse>(`/community/challenges/${challengeId}/leaderboard`)
  });
  const rows = leaderboard.data?.rows ?? [];

  if (leaderboard.error) {
    return (
      <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
        {apiErrorText(leaderboard.error)}
      </p>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Rank</TableHead>
          <TableHead>Team</TableHead>
          <TableHead className="text-right">Members</TableHead>
          <TableHead className="text-right">Check-ins</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody className={leaderboard.isFetching ? "opacity-60 transition-opacity" : undefined}>
        {rows.length === 0 ? (
          <TableRow>
            <TableCell colSpan={4} className="h-24 text-center text-sm text-muted-foreground">
              No teams yet.
            </TableCell>
          </TableRow>
        ) : (
          rows.map((row) => (
            <TableRow key={row.team_id}>
              <TableCell className="text-muted-foreground">{row.rank}</TableCell>
              <TableCell className="font-medium">{row.team_name}</TableCell>
              <TableCell className="text-right">{row.member_count}</TableCell>
              <TableCell className="text-right">{row.check_ins}</TableCell>
            </TableRow>
          ))
        )}
      </TableBody>
    </Table>
  );
}

export function ChallengeDetail({
  challenge,
  members,
  canWrite
}: {
  challenge: ChallengeJson;
  members: Member[];
  canWrite: boolean;
}) {
  const { csrfToken } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [teamName, setTeamName] = useState("");
  const [openTeam, setOpenTeam] = useState<ChallengeTeamJson | null>(null);
  const [clientId, setClientId] = useState("");

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ["community", "challenges"] });
    queryClient.invalidateQueries({ queryKey: ["community", "teams"] });
    queryClient.invalidateQueries({
      queryKey: ["community", "challenges", challenge.id, "leaderboard"]
    });
    router.refresh();
  }

  const addTeam = useMutation({
    mutationFn: (name: string) =>
      apiSend<ChallengeTeamJson>(`/community/challenges/${challenge.id}/teams`, {
        csrfToken,
        body: { name }
      }),
    onSuccess: () => {
      toast.success("Team added");
      setTeamName("");
      invalidate();
    }
  });

  const removeTeam = useMutation({
    mutationFn: (teamId: number) =>
      apiSend<{ deleted: boolean }>(`/community/challenges/${challenge.id}/teams/${teamId}`, {
        method: "DELETE",
        csrfToken
      }),
    onSuccess: () => {
      toast.success("Team removed");
      invalidate();
    }
  });

  const teamMembers = useQuery({
    queryKey: ["community", "teams", openTeam?.id ?? 0, "members"],
    queryFn: () =>
      apiGet<TeamMembersResponse>(`/community/teams/${openTeam?.id}/members`),
    enabled: openTeam !== null
  });

  const addMember = useMutation({
    mutationFn: ({ teamId, id }: { teamId: number; id: number }) =>
      apiSend(`/community/teams/${teamId}/members`, { csrfToken, body: { clientId: id } }),
    onSuccess: () => {
      toast.success("Member added to the team");
      setClientId("");
      invalidate();
    }
  });

  const removeMember = useMutation({
    mutationFn: ({ teamId, id }: { teamId: number; id: number }) =>
      apiSend(`/community/teams/${teamId}/members/${id}`, {
        method: "DELETE",
        csrfToken
      }),
    onSuccess: () => {
      toast.success("Member removed from the team");
      invalidate();
    }
  });

  const memberRows = teamMembers.data?.rows ?? [];
  const takenClientIds = new Set(memberRows.map((row) => row.client_id));
  const available = members.filter((member) => !takenClientIds.has(member.id));
  const error = addTeam.error ?? removeTeam.error;
  const panelError = addMember.error ?? removeMember.error ?? teamMembers.error;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="text-xl">{challenge.title}</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              {formatDate(challenge.start_date)} – {formatDate(challenge.end_date)} ·{" "}
              {challenge.teams.length} team{challenge.teams.length === 1 ? "" : "s"}
            </p>
          </div>
          <Badge variant="outline" className="capitalize">
            {challenge.status}
          </Badge>
        </div>
        {challenge.description && (
          <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
            {challenge.description}
          </p>
        )}
        {challenge.rules && (
          <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
            <span className="font-medium text-foreground">Rules:</span> {challenge.rules}
          </p>
        )}
      </CardHeader>

      <CardContent className="space-y-4">
        {error && (
          <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {apiErrorText(error)}
          </p>
        )}

        <Tabs defaultValue="teams">
          <TabsList>
            <TabsTrigger value="teams">Teams</TabsTrigger>
            <TabsTrigger value="leaderboard">Leaderboard</TabsTrigger>
          </TabsList>

          <TabsContent value="teams" className="mt-2 space-y-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Team</TableHead>
                  <TableHead className="text-right">Members</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {challenge.teams.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="h-24 text-center text-sm text-muted-foreground">
                      No teams yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  challenge.teams.map((team) => (
                    <TableRow key={team.id}>
                      <TableCell className="font-medium">{team.name}</TableCell>
                      <TableCell className="text-right">{team.member_count}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setClientId("");
                              setOpenTeam(team);
                            }}
                          >
                            Members
                          </Button>
                          {canWrite && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-destructive hover:bg-destructive/10"
                              aria-label={`Delete team ${team.name}`}
                              onClick={() => {
                                if (
                                  window.confirm(
                                    `Remove the ${team.name} team and its members?`
                                  )
                                ) {
                                  removeTeam.mutate(team.id);
                                }
                              }}
                            >
                              Delete
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>

            {canWrite && (
              <form
                className="flex items-end gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  const name = teamName.trim();
                  if (name) addTeam.mutate(name);
                }}
              >
                <div className="space-y-2">
                  <Label htmlFor="challenge-team-name">Add a team</Label>
                  <Input
                    id="challenge-team-name"
                    value={teamName}
                    onChange={(event) => setTeamName(event.target.value)}
                    placeholder="Team name"
                  />
                </div>
                <Button type="submit" disabled={addTeam.isPending || teamName.trim() === ""}>
                  Add team
                </Button>
              </form>
            )}
          </TabsContent>

          <TabsContent value="leaderboard" className="mt-2">
            <ChallengeLeaderboard challengeId={challenge.id} />
          </TabsContent>
        </Tabs>
      </CardContent>

      <Dialog open={openTeam !== null} onOpenChange={(open) => !open && setOpenTeam(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{openTeam?.name} members</DialogTitle>
            <DialogDescription>
              Members of this team in the challenge. A client can only join one team per challenge.
            </DialogDescription>
          </DialogHeader>

          {panelError && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {apiErrorText(panelError)}
            </p>
          )}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Code</TableHead>
                <TableHead>Phone</TableHead>
                {canWrite && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {teamMembers.isFetching ? (
                <TableRow>
                  <TableCell
                    colSpan={canWrite ? 4 : 3}
                    className="h-20 text-center text-sm text-muted-foreground"
                  >
                    Loading members…
                  </TableCell>
                </TableRow>
              ) : teamMembers.error ? (
                <TableRow>
                  <TableCell
                    colSpan={canWrite ? 4 : 3}
                    className="h-20 text-center text-sm text-destructive"
                  >
                    Could not load the members of this team.
                  </TableCell>
                </TableRow>
              ) : memberRows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={canWrite ? 4 : 3}
                    className="h-20 text-center text-sm text-muted-foreground"
                  >
                    No members in this team yet.
                  </TableCell>
                </TableRow>
              ) : (
                memberRows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-medium">{row.client_name}</TableCell>
                    <TableCell className="text-muted-foreground">{row.client_code}</TableCell>
                    <TableCell>{row.phone}</TableCell>
                    {canWrite && (
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:bg-destructive/10"
                          aria-label={`Remove ${row.client_name} from ${openTeam?.name ?? "team"}`}
                          onClick={() =>
                            removeMember.mutate({ teamId: row.team_id, id: row.client_id })
                          }
                        >
                          Remove
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>

          {canWrite && (
            <form
              className="flex items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (openTeam && clientId) {
                  addMember.mutate({ teamId: openTeam.id, id: Number(clientId) });
                }
              }}
            >
              <div className="flex-1 space-y-2">
                <Label htmlFor="challenge-add-member">Add a member</Label>
                <Select
                  value={clientId}
                  onValueChange={setClientId}
                  disabled={teamMembers.isFetching || teamMembers.isError}
                >
                  <SelectTrigger id="challenge-add-member" aria-label="Add a member" className="w-full">
                    <SelectValue
                      placeholder={
                        teamMembers.isFetching
                          ? "Loading members…"
                          : teamMembers.isError
                            ? "Could not load the members of this team"
                            : available.length === 0
                              ? "No members left to add"
                              : "Choose a member"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {available.length === 0 ? (
                      <SelectItem value="none" disabled>
                        No members left to add
                      </SelectItem>
                    ) : (
                      available.map((member) => (
                        <SelectItem key={member.id} value={String(member.id)}>
                          {[member.first_name, member.last_name].filter(Boolean).join(" ")} ·{" "}
                          {member.code}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="submit"
                disabled={
                  addMember.isPending ||
                  clientId === "" ||
                  teamMembers.isFetching ||
                  teamMembers.isError
                }
              >
                Add member
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
