import { ArrowLeft, Users } from "lucide-react";
import Link from "next/link";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiGetServer } from "@/lib/api-server";
import type { ReferralsResponse } from "@/lib/types";

export default async function ReferralsPage() {
  const data = await apiGetServer<ReferralsResponse>("/members/referrals");

  return (
    <div className="space-y-6">
      <Link
        href="/members"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Back to members
      </Link>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Referrals</h1>
        <p className="text-sm text-muted-foreground">Members who came in through another member or a referral name.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="size-4" />
            Referred members
          </CardTitle>
          <CardDescription>{data.rows.length} member(s) with a referral on file.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Referrer</TableHead>
                <TableHead>Referral name</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="h-24 text-center text-sm text-muted-foreground">
                    No referrals on file.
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
                  <TableCell>
                    {member.referrer ? (
                      <Link
                        href={`/members/${member.referrer.id}`}
                        className="underline-offset-4 hover:underline"
                      >
                        {member.referrer.name} ({member.referrer.code})
                      </Link>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {member.referral_name || "—"}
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
