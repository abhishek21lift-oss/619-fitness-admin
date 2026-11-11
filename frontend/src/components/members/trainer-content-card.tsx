"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { apiGet, apiSend } from "@/lib/api";
import { can } from "@/lib/permissions";
import type { MemberTrainerContentResponse } from "@/lib/types";

export function TrainerContentCard({
  memberId,
  initialData
}: {
  memberId: number;
  initialData: MemberTrainerContentResponse;
}) {
  const { user, csrfToken } = useSession();
  const canWrite = can(user, "trainer-content:write");
  const queryClient = useQueryClient();
  const [workoutPlan, setWorkoutPlan] = useState("");
  const [dietPlan, setDietPlan] = useState("");

  const query = useQuery({
    queryKey: ["member-trainer-content", memberId],
    queryFn: () => apiGet<MemberTrainerContentResponse>(`/members/${memberId}/trainer-content`),
    initialData
  });
  const data = query.data ?? initialData;

  function refresh() {
    queryClient.invalidateQueries({ queryKey: ["member-trainer-content", memberId] });
  }

  const assign = useMutation({
    mutationFn: ({ kind, planId }: { kind: "workout" | "diet"; planId: number }) =>
      apiSend(`/members/${memberId}/trainer-content`, {
        csrfToken,
        body: { kind, planId }
      }),
    onSuccess: (_result, { kind }) => {
      toast.success(kind === "workout" ? "Workout plan assigned" : "Diet plan assigned");
      if (kind === "workout") setWorkoutPlan("");
      else setDietPlan("");
      refresh();
    },
    onError: (error) => toast.error(error.message)
  });

  const remove = useMutation({
    mutationFn: ({ kind, assignmentId }: { kind: "workout" | "diet"; assignmentId: number }) =>
      apiSend(`/members/${memberId}/trainer-content/${kind}/${assignmentId}`, {
        method: "DELETE",
        csrfToken
      }),
    onSuccess: () => {
      toast.success("Plan removed");
      refresh();
    },
    onError: (error) => toast.error(error.message)
  });

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Workouts</CardTitle>
          <CardDescription>Workout plans assigned to this member.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {data.workouts.length === 0 ? (
            <p className="text-sm text-muted-foreground">No workout plans assigned yet.</p>
          ) : (
            <ul className="divide-y">
              {data.workouts.map((assignment) => (
                <li key={assignment.id} className="flex items-center justify-between gap-3 py-2">
                  <div>
                    <p className="text-sm font-medium">{assignment.plan_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {assignment.days.join(", ") || "No days set"}
                    </p>
                  </div>
                  {canWrite && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => remove.mutate({ kind: "workout", assignmentId: assignment.id })}
                      disabled={remove.isPending}
                    >
                      Remove
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {data.plans.workouts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No plans yet.{" "}
              <Link href="/trainer-content/workouts" className="underline">
                Create a workout plan
              </Link>
              .
            </p>
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Select value={workoutPlan} onValueChange={setWorkoutPlan} disabled={!canWrite}>
                <SelectTrigger aria-label="Workout plan" className="w-full">
                  <SelectValue placeholder="Choose a workout plan" />
                </SelectTrigger>
                <SelectContent>
                  {data.plans.workouts.map((plan) => (
                    <SelectItem key={plan.id} value={String(plan.id)}>
                      {plan.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                onClick={() => assign.mutate({ kind: "workout", planId: Number(workoutPlan) })}
                disabled={!canWrite || !workoutPlan || assign.isPending}
              >
                Assign
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Diets</CardTitle>
          <CardDescription>Diet plans assigned to this member.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {data.diets.length === 0 ? (
            <p className="text-sm text-muted-foreground">No diet plans assigned yet.</p>
          ) : (
            <ul className="divide-y">
              {data.diets.map((assignment) => (
                <li key={assignment.id} className="flex items-center justify-between gap-3 py-2">
                  <div>
                    <p className="text-sm font-medium">{assignment.plan_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {assignment.meals.join(", ") || "No meals set"}
                    </p>
                  </div>
                  {canWrite && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => remove.mutate({ kind: "diet", assignmentId: assignment.id })}
                      disabled={remove.isPending}
                    >
                      Remove
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {data.plans.diets.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No plans yet.{" "}
              <Link href="/trainer-content/diets" className="underline">
                Create a diet plan
              </Link>
              .
            </p>
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Select value={dietPlan} onValueChange={setDietPlan} disabled={!canWrite}>
                <SelectTrigger aria-label="Diet plan" className="w-full">
                  <SelectValue placeholder="Choose a diet plan" />
                </SelectTrigger>
                <SelectContent>
                  {data.plans.diets.map((plan) => (
                    <SelectItem key={plan.id} value={String(plan.id)}>
                      {plan.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                onClick={() => assign.mutate({ kind: "diet", planId: Number(dietPlan) })}
                disabled={!canWrite || !dietPlan || assign.isPending}
              >
                Assign
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
