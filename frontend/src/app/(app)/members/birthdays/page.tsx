import Link from "next/link";
import { Button } from "@/components/ui/button";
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
import { apiGetServer } from "@/lib/api-server";
import { formatDate } from "@/lib/format";
import type { Member } from "@/lib/types";

const months = [
  ["01", "January"],
  ["02", "February"],
  ["03", "March"],
  ["04", "April"],
  ["05", "May"],
  ["06", "June"],
  ["07", "July"],
  ["08", "August"],
  ["09", "September"],
  ["10", "October"],
  ["11", "November"],
  ["12", "December"]
];

function currentMonth() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    month: "2-digit"
  }).format(new Date());
}

export default async function BirthdaysPage({
  searchParams
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const requested = (await searchParams).month;
  const month =
    requested && /^(0?[1-9]|1[0-2])$/.test(requested)
      ? requested.padStart(2, "0")
      : currentMonth();
  const data = await apiGetServer<{ month: string; rows: Member[] }>(
    `/members/birthdays?month=${month}`
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Birthdays</h1>
        <p className="text-sm text-muted-foreground">Members celebrating in the selected month.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Choose a month</CardTitle>
          <CardDescription>Birthdays are ordered by day of the month.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form method="get" className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="space-y-2">
              <Label htmlFor="month">Month</Label>
              <Select name="month" defaultValue={month}>
                <SelectTrigger id="month" className="sm:w-52" aria-label="Birthday month">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {months.map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button type="submit">Show birthdays</Button>
          </form>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Date of birth</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={3} className="h-24 text-center text-sm text-muted-foreground">
                    No birthdays in this month.
                  </TableCell>
                </TableRow>
              )}
              {data.rows.map((member) => (
                <TableRow key={member.id}>
                  <TableCell>
                    <Link
                      href={`/members/${member.id}`}
                      className="font-medium underline-offset-4 hover:underline"
                    >
                      {[member.first_name, member.last_name].filter(Boolean).join(" ")}
                    </Link>
                  </TableCell>
                  <TableCell>{member.phone}</TableCell>
                  <TableCell>{formatDate(member.dob)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
