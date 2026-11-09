import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { apiGetServer } from "@/lib/api-server";
import { formatDate, formatDateTime } from "@/lib/format";
import type { LeaderboardResponse } from "@/lib/types";

function validDate(value?: string) {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
}

export default async function LeaderboardPage({
  searchParams
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const query = await searchParams;
  const from = validDate(query.from);
  const to = validDate(query.to);
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  const data = await apiGetServer<LeaderboardResponse>(
    `/attendance/leaderboard${params.size ? `?${params.toString()}` : ""}`
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Check-in leaderboard</h1>
        <p className="text-sm text-muted-foreground">
          Most frequent visitors between {formatDate(data.from)} and {formatDate(data.to)}.
        </p>
      </div>

      <Card>
        <CardContent className="space-y-4">
          <form className="flex flex-col gap-3 sm:flex-row sm:items-end" method="get">
            <div className="space-y-1">
              <Label htmlFor="leaderboardFrom" className="text-xs text-muted-foreground">
                From
              </Label>
              <Input id="leaderboardFrom" name="from" type="date" defaultValue={data.from} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="leaderboardTo" className="text-xs text-muted-foreground">
                To
              </Label>
              <Input id="leaderboardTo" name="to" type="date" defaultValue={data.to} />
            </div>
            <Button type="submit" variant="outline">
              Apply
            </Button>
          </form>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead>
                <TableHead>Member</TableHead>
                <TableHead>Visits</TableHead>
                <TableHead>Last visit</TableHead>
                <TableHead>Open visits</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="h-24 text-center text-sm text-muted-foreground">
                    No check-ins in this range.
                  </TableCell>
                </TableRow>
              )}
              {data.rows.map((row, index) => (
                <TableRow key={row.id}>
                  <TableCell className="text-muted-foreground">{index + 1}</TableCell>
                  <TableCell>
                    <p className="font-medium">
                      {[row.first_name, row.last_name].filter(Boolean).join(" ")}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {row.code} · {row.phone}
                    </p>
                  </TableCell>
                  <TableCell className="font-semibold">{row.visits}</TableCell>
                  <TableCell>{formatDateTime(row.last_visit)}</TableCell>
                  <TableCell>
                    {row.open_visits > 0 ? (
                      <span className="font-medium text-primary">{row.open_visits}</span>
                    ) : (
                      <span className="text-muted-foreground">0</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
