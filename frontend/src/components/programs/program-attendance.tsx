"use client";

import { useRouter } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { formatDate } from "@/lib/format";
import type { ProgramAttendanceResponse } from "@/lib/types";

export function ProgramAttendance({ initialData }: { initialData: ProgramAttendanceResponse }) {
  const router = useRouter();
  const program = initialData.program;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Program attendance</h1>
        <p className="text-sm text-muted-foreground">
          Visits for enrolled members inside each program&apos;s dates.
        </p>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-4 pt-6 sm:flex-row sm:items-end">
          <div className="w-full space-y-2 sm:max-w-sm">
            <Label htmlFor="programSelector">Program</Label>
            <Select
              value={program ? String(program.id) : undefined}
              onValueChange={(value) => router.push(`/programs/attendance?programId=${value}`)}
              disabled={initialData.programs.length === 0}
            >
              <SelectTrigger id="programSelector" aria-label="Program">
                <SelectValue placeholder="No programs yet" />
              </SelectTrigger>
              <SelectContent>
                {initialData.programs.map((row) => (
                  <SelectItem key={row.id} value={String(row.id)}>
                    {row.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {program && (
            <div className="text-sm text-muted-foreground">
              Window: {formatDate(initialData.from)} – {formatDate(initialData.to)} ·{" "}
              {program.capacity === 0 ? "Unlimited" : `${program.capacity} seats`}
            </div>
          )}
        </CardContent>
      </Card>

      {!program && (
        <p className="rounded-lg border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          Create a program to see attendance.
        </p>
      )}

      {program && (
        <Card>
          <CardHeader>
            <CardTitle>{program.name}</CardTitle>
            <CardDescription>
              {program.trainer_name ?? "No trainer"} · {program.schedule ?? "No schedule"} ·{" "}
              {program.enrolled} enrolled
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Member</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead>Visits</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {initialData.members.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={4}
                      className="h-24 text-center text-sm text-muted-foreground"
                    >
                      No members enrolled in this program.
                    </TableCell>
                  </TableRow>
                )}
                {initialData.members.map((member) => (
                  <TableRow key={member.id}>
                    <TableCell>
                      <p className="font-medium">
                        {[member.first_name, member.last_name].filter(Boolean).join(" ")}
                      </p>
                      <p className="text-xs text-muted-foreground">{member.code}</p>
                    </TableCell>
                    <TableCell>{member.phone}</TableCell>
                    <TableCell>{formatDate(member.joined_at)}</TableCell>
                    <TableCell>{member.visits}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
