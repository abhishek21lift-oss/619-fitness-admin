import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { formatDate, formatINR } from "@/lib/format";
import type { DashboardResponse } from "@/lib/types";

function fullName(first: string, last: string | null) {
  return [first, last].filter(Boolean).join(" ");
}

function EmptyRow({ colSpan }: { colSpan: number }) {
  return (
    <TableRow>
      <TableCell colSpan={colSpan} className="h-16 text-center text-sm text-muted-foreground">
        Nothing here yet.
      </TableCell>
    </TableRow>
  );
}

export function RecentLists({
  expiring,
  followups,
  recentPayments
}: Pick<DashboardResponse, "expiring" | "followups" | "recentPayments">) {
  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <Card>
        <CardHeader>
          <CardTitle>Expiring soon</CardTitle>
          <CardDescription>Memberships ending this week</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead className="text-right">Ends</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {expiring.length === 0 && <EmptyRow colSpan={3} />}
              {expiring.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">{fullName(row.first_name, row.last_name)}</TableCell>
                  <TableCell className="text-muted-foreground">{row.plan_name}</TableCell>
                  <TableCell className="text-right text-muted-foreground">{formatDate(row.end_date)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Open follow-ups</CardTitle>
          <CardDescription>Calls waiting on the front desk</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead className="text-right">Due</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {followups.length === 0 && <EmptyRow colSpan={3} />}
              {followups.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">{fullName(row.first_name, row.last_name)}</TableCell>
                  <TableCell className="text-muted-foreground">{row.phone}</TableCell>
                  <TableCell className="text-right text-muted-foreground">{formatDate(row.due_date)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent payments</CardTitle>
          <CardDescription>Latest collections</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="text-right">Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recentPayments.length === 0 && <EmptyRow colSpan={3} />}
              {recentPayments.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">{fullName(row.first_name, row.last_name)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatINR(row.amount_paise)}</TableCell>
                  <TableCell className="text-right text-muted-foreground">{formatDate(row.paid_at)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
