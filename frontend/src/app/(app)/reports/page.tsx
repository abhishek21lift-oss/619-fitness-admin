import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiGetServer } from "@/lib/api-server";
import type { ReportListItem, ReportsIndexResponse } from "@/lib/types";

function ReportGrid({ items }: { items: ReportListItem[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((item) => (
        <Link
          key={item.slug}
          href={`/reports/${item.slug}`}
          className="rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <Card className="h-full transition-colors hover:bg-muted/40">
            <CardHeader>
              <div className="flex items-start justify-between gap-2">
                <CardTitle>{item.title}</CardTitle>
                {item.searchable && <Badge variant="outline">Searchable</Badge>}
              </div>
              <CardDescription>{item.description}</CardDescription>
            </CardHeader>
          </Card>
        </Link>
      ))}
    </div>
  );
}

export default async function ReportsPage() {
  const { registers, analysis } = await apiGetServer<ReportsIndexResponse>("/reports");

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Reports</h1>
        <p className="text-sm text-muted-foreground">Registers and analysis for this branch.</p>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight">Registers</h2>
        <ReportGrid items={registers} />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight">Analysis</h2>
        <ReportGrid items={analysis} />
      </section>
    </div>
  );
}
